package br.com.jopes.pedidocerto.application.experiment;

import br.com.jopes.pedidocerto.application.experiment.FaultPlan.Network;
import br.com.jopes.pedidocerto.application.port.in.RunExperimentUseCase;
import br.com.jopes.pedidocerto.application.port.out.OrderEventsPublisher;
import br.com.jopes.pedidocerto.application.service.ConfirmPaymentService;
import br.com.jopes.pedidocerto.application.service.DeliveryOutcomes;
import br.com.jopes.pedidocerto.application.service.OutboxRelay;
import br.com.jopes.pedidocerto.application.service.RelaySettings;
import br.com.jopes.pedidocerto.application.service.RetryIntegrationService;
import br.com.jopes.pedidocerto.domain.integration.RetryPolicy;
import br.com.jopes.pedidocerto.domain.order.Order;
import br.com.jopes.pedidocerto.domain.order.OrderItem;
import br.com.jopes.pedidocerto.domain.order.TimelineEntry;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.SplittableRandom;
import java.util.UUID;

/**
 * Simulação determinística: o lado protegido usa as mesmas classes que atendem a API
 * ({@link ConfirmPaymentService}, {@link OutboxRelay}, {@link DeliveryOutcomes},
 * {@link RetryIntegrationService}), só que com portas em memória, falhas roteirizadas e um relógio
 * virtual. Ver ADR 0009.
 */
@Service
public class ExperimentService implements RunExperimentUseCase {

    private static final Duration TICK = Duration.ofMillis(500);
    private static final int MAX_TICKS = 20_000;
    private static final OrderEventsPublisher NOBODY_LISTENING = (orderId, status) -> { };

    private static final List<String> CUSTOMERS = List.of("Mercado São Cristóvão", "Supermercado Vale do Itajaí",
            "Empório da Esquina", "Atacadão Litoral", "Mercearia Dona Lurdes", "Rede Bom Preço");
    private static final List<OrderItem> CATALOG = List.of(
            new OrderItem("LIN-TOS-5", "Linguiça toscana, caixa 5 kg", 1, 8_990),
            new OrderItem("SAL-HOT-3", "Salsicha hot dog, pacote 3 kg", 1, 4_550),
            new OrderItem("PRE-FAT-1", "Presunto fatiado, 1 kg", 1, 3_290),
            new OrderItem("BAC-MAN-2", "Bacon em manta, 2 kg", 1, 9_480),
            new OrderItem("MOR-DEF-4", "Mortadela defumada, peça 4 kg", 1, 6_120));

    private final RetryPolicy retryPolicy;
    private final RelaySettings relaySettings;

    public ExperimentService(RetryPolicy retryPolicy, RelaySettings relaySettings) {
        this.retryPolicy = retryPolicy;
        this.relaySettings = relaySettings;
    }

    @Override
    public ExperimentResult run(long seed, int orderCount) {
        if (orderCount < MIN_ORDERS || orderCount > MAX_ORDERS) {
            throw new IllegalArgumentException("orders deve estar entre " + MIN_ORDERS + " e " + MAX_ORDERS);
        }
        if (seed < 0 || seed > MAX_SEED) {
            throw new IllegalArgumentException("seed deve estar entre 0 e " + MAX_SEED);
        }
        SeededFaults faults = new SeededFaults(seed);
        SafeRun safe = runSafe(faults, orderCount);
        NaiveIntegration naive = new NaiveIntegration(faults, StepRecorder.NONE);

        Tally naiveTally = new Tally();
        Tally safeTally = new Tally();
        List<OrderRun> runs = new ArrayList<>(orderCount);
        long paidCents = 0;
        for (int number = 1; number <= orderCount; number++) {
            Order order = safe.orders().get(number - 1);
            NaiveIntegration.Outcome naiveOutcome = naive.pay(number);
            int safeCopies = safe.erp().copiesOf(order.id());

            paidCents += order.totalCents();
            naiveTally.add(naiveOutcome.copies(), order.totalCents());
            safeTally.add(safeCopies, order.totalCents());
            runs.add(new OrderRun(number, order.customerName(), order.totalCents(), describe(faults, number),
                    naiveOutcome.copies(), safeCopies, naiveOutcome.log(),
                    safe.shop().timeline.findByOrder(order.id()).stream().map(TimelineEntry::detail).toList()));
        }
        return new ExperimentResult(seed, orderCount, paidCents, count(faults, orderCount), naiveTally.result(),
                safeTally.result(), safe.erp().duplicatesDiscarded(), safe.reprocessed(),
                safe.elapsed().toSeconds(), runs);
    }

    private SafeRun runSafe(SeededFaults faults, int orderCount) {
        VirtualClock clock = new VirtualClock();
        InMemoryShop shop = new InMemoryShop();
        Map<UUID, Integer> numbers = new HashMap<>();
        ScriptedErpGateway erp = new ScriptedErpGateway(faults, numbers, StepRecorder.NONE);
        SplittableRandom jitter = faults.random(1);

        ConfirmPaymentService confirmPayment =
                new ConfirmPaymentService(shop.orders, shop.outbox, shop.timeline, NOBODY_LISTENING, clock);
        RetryIntegrationService retry =
                new RetryIntegrationService(shop.orders, shop.outbox, shop.timeline, NOBODY_LISTENING, clock);
        OutboxRelay relay = new OutboxRelay(shop.outbox, erp,
                new DeliveryOutcomes(shop.outbox, shop.orders, shop.timeline, NOBODY_LISTENING, retryPolicy, clock,
                        jitter::nextDouble),
                relaySettings, clock);

        List<Order> orders = new ArrayList<>(orderCount);
        SplittableRandom data = faults.random(0);
        for (int number = 1; number <= orderCount; number++) {
            Order order = Order.place(CUSTOMERS.get(data.nextInt(CUSTOMERS.size())), items(data), clock.instant());
            shop.orders.add(order);
            numbers.put(order.id(), number);
            orders.add(order);

            confirmPayment.confirm(order.pixTxid(), order.totalCents());
            if (faults.webhookRepeated(number)) {
                confirmPayment.confirm(order.pixTxid(), order.totalCents());
            }
        }

        int reprocessed = 0;
        for (int tick = 0; !shop.outbox.settled(); tick++) {
            if (tick == MAX_TICKS) {
                throw new IllegalStateException("a simulação não terminou; semente " + faults.seed());
            }
            relay.deliverDue();
            // faz o papel de quem abre o painel e clica em "Reprocessar"
            for (UUID orderId : shop.outbox.deadOrders()) {
                retry.retry(orderId);
                reprocessed++;
            }
            clock.advance(TICK);
        }
        return new SafeRun(shop, erp, orders, reprocessed, clock.elapsed());
    }

    private static List<OrderItem> items(SplittableRandom random) {
        int first = random.nextInt(CATALOG.size());
        int count = random.nextInt(1, 4);
        List<OrderItem> items = new ArrayList<>(count);
        for (int i = 0; i < count; i++) {
            OrderItem product = CATALOG.get((first + i) % CATALOG.size());
            items.add(new OrderItem(product.sku(), product.description(), random.nextInt(1, 7),
                    product.unitPriceCents()));
        }
        return items;
    }

    private static List<String> describe(FaultPlan faults, int order) {
        List<String> found = new ArrayList<>();
        if (faults.webhookRepeated(order)) {
            found.add("webhook repetido");
        }
        if (faults.crashesAfterPayment(order)) {
            found.add("processo caiu");
        }
        switch (faults.network(order, 0, 1)) {
            case LOST -> found.add("mensagem perdida");
            case ACK_LOST -> found.add("resposta perdida");
            case DELIVERED_TWICE -> found.add("entrega em dobro");
            case OK -> { }
        }
        return found;
    }

    private static Faults count(FaultPlan faults, int orderCount) {
        int webhooks = 0;
        int crashes = 0;
        Map<Network, Integer> network = new HashMap<>();
        for (int order = 1; order <= orderCount; order++) {
            webhooks += faults.webhookRepeated(order) ? 1 : 0;
            crashes += faults.crashesAfterPayment(order) ? 1 : 0;
            network.merge(faults.network(order, 0, 1), 1, Integer::sum);
        }
        return new Faults(webhooks, crashes, network.getOrDefault(Network.LOST, 0),
                network.getOrDefault(Network.ACK_LOST, 0), network.getOrDefault(Network.DELIVERED_TWICE, 0));
    }

    private record SafeRun(InMemoryShop shop, ScriptedErpGateway erp, List<Order> orders, int reprocessed,
                           Duration elapsed) {
    }

    private static final class Tally {
        private int correct;
        private int lost;
        private int duplicated;
        private long lostCents;
        private long duplicatedCents;

        void add(int copies, long cents) {
            if (copies == 1) {
                correct++;
            } else if (copies == 0) {
                lost++;
                lostCents += cents;
            } else {
                duplicated++;
                duplicatedCents += (copies - 1) * cents;
            }
        }

        SideResult result() {
            return new SideResult(correct, lost, duplicated, lostCents, duplicatedCents);
        }
    }
}
