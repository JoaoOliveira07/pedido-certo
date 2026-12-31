package br.com.jopes.pedidocerto.application.experiment;

import br.com.jopes.pedidocerto.application.port.in.ConfirmPaymentUseCase.PaymentOutcome;
import br.com.jopes.pedidocerto.application.port.in.TracePaymentUseCase;
import br.com.jopes.pedidocerto.application.port.out.OrderEventsPublisher;
import br.com.jopes.pedidocerto.application.service.ConfirmPaymentService;
import br.com.jopes.pedidocerto.application.service.DeliveryOutcomes;
import br.com.jopes.pedidocerto.application.service.OutboxRelay;
import br.com.jopes.pedidocerto.application.service.RelaySettings;
import br.com.jopes.pedidocerto.domain.integration.RetryPolicy;
import br.com.jopes.pedidocerto.domain.order.Order;
import br.com.jopes.pedidocerto.domain.order.OrderItem;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.List;
import java.util.Map;

/**
 * A mesma simulação do {@link ExperimentService}, com um pedido só e cada passo anotado. O painel
 * desenha o caminho do dinheiro a partir daqui: se o código mudar de comportamento, o desenho muda.
 */
@Service
public class PaymentTraceService implements TracePaymentUseCase {

    private static final int ORDER = 1;
    private static final int MAX_TICKS = 1_000;
    private static final Duration TICK = Duration.ofMillis(500);
    private static final double FIXED_JITTER = 0.5;
    private static final OrderEventsPublisher NOBODY_LISTENING = (orderId, status) -> { };

    private final RetryPolicy retryPolicy;
    private final RelaySettings relaySettings;

    public PaymentTraceService(RetryPolicy retryPolicy, RelaySettings relaySettings) {
        this.retryPolicy = retryPolicy;
        this.relaySettings = relaySettings;
    }

    @Override
    public PaymentTrace trace(Disaster disaster) {
        FaultPlan faults = new SingleDisaster(disaster);
        return new PaymentTrace(disaster, naive(faults), safe(faults));
    }

    private static Journey naive(FaultPlan faults) {
        StepRecorder recorder = new StepRecorder(new VirtualClock());
        int copies = new NaiveIntegration(faults, recorder).pay(ORDER).copies();
        return new Journey(copies, recorder.steps());
    }

    private Journey safe(FaultPlan faults) {
        VirtualClock clock = new VirtualClock();
        StepRecorder recorder = new StepRecorder(clock);
        InMemoryShop shop = new InMemoryShop();
        Order order = Order.place("Você", List.of(new OrderItem("DEMO", "Pedido de demonstração", 1, 1)),
                clock.instant());
        shop.orders.add(order);

        ConfirmPaymentService confirmPayment =
                new ConfirmPaymentService(shop.orders, shop.outbox, shop.timeline, NOBODY_LISTENING, clock);
        ScriptedErpGateway erp = new ScriptedErpGateway(faults, Map.of(order.id(), ORDER), recorder);
        OutboxRelay relay = new OutboxRelay(shop.outbox, erp,
                new DeliveryOutcomes(shop.outbox, shop.orders, shop.timeline, NOBODY_LISTENING, retryPolicy, clock,
                        () -> FIXED_JITTER),
                relaySettings, clock);

        recorder.accept(StepType.PAID);
        recorder.accept(StepType.NOTICE);
        receiveNotice(confirmPayment, order, recorder);
        if (faults.webhookRepeated(ORDER)) {
            recorder.accept(StepType.NOTICE_AGAIN);
            receiveNotice(confirmPayment, order, recorder);
        }
        for (int tick = 0; !shop.outbox.settled(); tick++) {
            if (tick == MAX_TICKS) {
                throw new IllegalStateException("o pagamento não terminou: " + faults);
            }
            relay.deliverDue();
            clock.advance(TICK);
        }
        return new Journey(erp.copiesOf(order.id()), recorder.steps());
    }

    private static void receiveNotice(ConfirmPaymentService confirmPayment, Order order, StepRecorder recorder) {
        PaymentOutcome outcome = confirmPayment.confirm(order.pixTxid(), order.totalCents());
        recorder.accept(outcome == PaymentOutcome.CONFIRMED ? StepType.SAVED : StepType.NOTICE_IGNORED);
    }
}
