package br.com.jopes.pedidocerto.application.experiment;

import br.com.jopes.pedidocerto.application.experiment.FaultPlan.Network;
import br.com.jopes.pedidocerto.application.port.in.TracePaymentUseCase.StepType;
import br.com.jopes.pedidocerto.application.port.out.ErpGateway;
import br.com.jopes.pedidocerto.domain.integration.OrderPaidEvent;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.function.Consumer;

/**
 * O ERP idempotente do outro lado de uma rede que segue o {@link FaultPlan}. Repete em memória o
 * contrato do ERP simulado da demo: mensagem conhecida devolve o número que já existe.
 *
 * <p>De propósito, só o id da mensagem deduplica aqui. O ERP da demo tem ainda um
 * {@code unique(order_id)}; sem ele, qualquer mensagem gravada em dobro no outbox apareceria
 * no resultado em vez de ficar escondida pela segunda defesa.
 */
final class ScriptedErpGateway implements ErpGateway {

    private final FaultPlan faults;
    private final Map<UUID, Integer> orderNumbers;
    private final Map<UUID, Long> inbox = new HashMap<>();
    private final Map<UUID, Integer> copies = new HashMap<>();
    private final Map<UUID, Integer> networkAttempts = new HashMap<>();
    private final Map<UUID, Boolean> crashed = new HashMap<>();
    private final Map<UUID, Boolean> contacted = new HashMap<>();
    private final Consumer<StepType> steps;
    private long nextNumber = 1001;
    private int duplicatesDiscarded;

    /** @param orderNumbers número de cada pedido na rodada, para achar as falhas dele no roteiro */
    ScriptedErpGateway(FaultPlan faults, Map<UUID, Integer> orderNumbers, Consumer<StepType> steps) {
        this.faults = faults;
        this.orderNumbers = orderNumbers;
        this.steps = steps;
    }

    @Override
    public ErpReceipt deliver(UUID messageId, OrderPaidEvent event) {
        int order = orderNumbers.get(event.orderId());
        if (faults.crashesAfterPayment(order) && crashed.putIfAbsent(event.orderId(), true) == null) {
            steps.accept(StepType.CRASH);
            throw new ProcessCrashed();
        }
        if (contacted.putIfAbsent(event.orderId(), true) != null) {
            steps.accept(StepType.RETRY);
        } else if (crashed.containsKey(event.orderId())) {
            steps.accept(StepType.RECOVERED);
        }
        steps.accept(StepType.SENT);
        Network network = faults.network(order, 0, networkAttempts.merge(event.orderId(), 1, Integer::sum));
        if (network == Network.LOST) {
            steps.accept(StepType.MESSAGE_LOST);
            throw new ErpUnavailableException("timeout: a mensagem não chegou ao ERP");
        }
        int duplicates = receive(messageId, event.orderId());
        if (network == Network.DELIVERED_TWICE) {
            duplicates += receive(messageId, event.orderId());
        }
        if (network == Network.ACK_LOST) {
            steps.accept(StepType.REPLY_LOST);
            throw new ErpUnavailableException("ack perdido: o ERP processou, mas a resposta não voltou");
        }
        steps.accept(StepType.REPLY);
        return new ErpReceipt(inbox.get(messageId), duplicates);
    }

    int copiesOf(UUID orderId) {
        return copies.getOrDefault(orderId, 0);
    }

    int duplicatesDiscarded() {
        return duplicatesDiscarded;
    }

    private int receive(UUID messageId, UUID orderId) {
        if (inbox.containsKey(messageId)) {
            duplicatesDiscarded++;
            steps.accept(StepType.STOCK_RECOGNIZED);
            return 1;
        }
        inbox.put(messageId, nextNumber++);
        copies.merge(orderId, 1, Integer::sum);
        steps.accept(StepType.STOCK_CREATED);
        return 0;
    }

    /** O processo morreu com a mensagem reservada: nada é registrado e a reserva precisa vencer. */
    static final class ProcessCrashed extends RuntimeException {
        ProcessCrashed() {
            super("processo caiu com a mensagem reservada (simulado)", null, false, false);
        }
    }
}
