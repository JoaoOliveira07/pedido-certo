package br.com.jopes.pedidocerto.application.experiment;

import br.com.jopes.pedidocerto.application.port.out.OrderRepository;
import br.com.jopes.pedidocerto.application.port.out.OutboxStore;
import br.com.jopes.pedidocerto.application.port.out.TimelineRepository;
import br.com.jopes.pedidocerto.domain.integration.OrderPaidEvent;
import br.com.jopes.pedidocerto.domain.order.Order;
import br.com.jopes.pedidocerto.domain.order.TimelineEntry;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * O banco da loja durante uma rodada: as portas de saída em memória, descartadas no fim. Cada
 * rodada tem a sua e usa uma thread só, então não há concorrência aqui. Transações e
 * {@code SKIP LOCKED} são assunto dos testes de integração, com Postgres de verdade.
 */
final class InMemoryShop {

    final Orders orders = new Orders();
    final Outbox outbox = new Outbox();
    final Timeline timeline = new Timeline();

    static final class Orders implements OrderRepository {

        private final Map<UUID, Order> byId = new LinkedHashMap<>();
        private final Map<String, UUID> byTxid = new LinkedHashMap<>();

        @Override
        public void add(Order order) {
            byId.put(order.id(), copy(order, order.version()));
            byTxid.put(order.pixTxid(), order.id());
        }

        @Override
        public void update(Order order) {
            Order stored = byId.get(order.id());
            if (stored == null || stored.version() != order.version()) {
                throw new IllegalStateException("conflito de versão no pedido " + order.id());
            }
            byId.put(order.id(), copy(order, order.version() + 1));
        }

        @Override
        public Optional<Order> findById(UUID id) {
            return Optional.ofNullable(byId.get(id)).map(order -> copy(order, order.version()));
        }

        @Override
        public Optional<Order> findByPixTxid(String txid) {
            return Optional.ofNullable(byTxid.get(txid)).flatMap(this::findById);
        }

        @Override
        public List<Order> findRecent(int limit) {
            return byId.values().stream().limit(limit).map(order -> copy(order, order.version())).toList();
        }

        private static Order copy(Order o, int version) {
            return Order.restore(o.id(), o.customerName(), o.items(), o.pixTxid(), o.status(), o.erpNumber(),
                    o.createdAt(), o.updatedAt(), version);
        }
    }

    static final class Outbox implements OutboxStore {

        private enum Status { PENDING, IN_FLIGHT, DELIVERED, DEAD }

        private static final class Message {
            private final UUID id;
            private final OrderPaidEvent event;
            private Status status = Status.PENDING;
            private int attempts;
            private Instant availableAt;

            private Message(UUID id, OrderPaidEvent event, Instant now) {
                this.id = id;
                this.event = event;
                this.availableAt = now;
            }
        }

        private final Map<UUID, Message> messages = new LinkedHashMap<>();

        @Override
        public void enqueue(UUID messageId, OrderPaidEvent event, Instant now) {
            messages.put(messageId, new Message(messageId, event, now));
        }

        /** Para uma mensagem em voo, {@code availableAt} é o fim da reserva: vencida, ela volta. */
        @Override
        public List<OutboxEntry> claimDue(int limit, Instant now, Duration lease) {
            List<OutboxEntry> claimed = new ArrayList<>();
            for (Message message : messages.values()) {
                if (claimed.size() == limit) {
                    break;
                }
                boolean due = switch (message.status) {
                    case PENDING -> !message.availableAt.isAfter(now);
                    case IN_FLIGHT -> message.availableAt.isBefore(now);
                    case DELIVERED, DEAD -> false;
                };
                if (due) {
                    message.status = Status.IN_FLIGHT;
                    message.availableAt = now.plus(lease);
                    message.attempts++;
                    claimed.add(new OutboxEntry(message.id, message.event, message.attempts));
                }
            }
            return claimed;
        }

        @Override
        public void markDelivered(UUID messageId, Instant now) {
            messages.get(messageId).status = Status.DELIVERED;
        }

        @Override
        public void scheduleRetry(UUID messageId, Instant nextAttemptAt, String error) {
            Message message = messages.get(messageId);
            message.status = Status.PENDING;
            message.availableAt = nextAttemptAt;
        }

        @Override
        public void markDead(UUID messageId, String error) {
            messages.get(messageId).status = Status.DEAD;
        }

        @Override
        public int requeueDead(UUID orderId, Instant now) {
            int requeued = 0;
            for (Message message : messages.values()) {
                if (message.status == Status.DEAD && message.event.orderId().equals(orderId)) {
                    message.status = Status.PENDING;
                    message.attempts = 0;
                    message.availableAt = now;
                    requeued++;
                }
            }
            return requeued;
        }

        boolean settled() {
            return messages.values().stream().allMatch(message -> message.status == Status.DELIVERED);
        }

        List<UUID> deadOrders() {
            return messages.values().stream()
                    .filter(message -> message.status == Status.DEAD)
                    .map(message -> message.event.orderId())
                    .toList();
        }
    }

    static final class Timeline implements TimelineRepository {

        private final Map<UUID, List<TimelineEntry>> byOrder = new LinkedHashMap<>();

        @Override
        public void append(TimelineEntry entry) {
            byOrder.computeIfAbsent(entry.orderId(), ignored -> new ArrayList<>()).add(entry);
        }

        @Override
        public List<TimelineEntry> findByOrder(UUID orderId) {
            return List.copyOf(byOrder.getOrDefault(orderId, List.of()));
        }
    }
}
