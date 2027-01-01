package br.com.jopes.pedidocerto.adapter.in.web;

import br.com.jopes.pedidocerto.application.port.in.ChaosControlUseCase;
import br.com.jopes.pedidocerto.application.port.in.ConfirmPaymentUseCase.PaymentOutcome;
import br.com.jopes.pedidocerto.application.port.in.PlanFaultUseCase;
import br.com.jopes.pedidocerto.application.port.in.QueryOrdersUseCase;
import br.com.jopes.pedidocerto.application.port.in.TracePaymentUseCase.Disaster;
import br.com.jopes.pedidocerto.domain.integration.ChaosSettings;
import br.com.jopes.pedidocerto.domain.order.Order;
import br.com.jopes.pedidocerto.domain.order.OrderStatus;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

/**
 * Endpoints que só existem para a demonstração: o "PSP" que paga o PIX e o controle do caos.
 * Desligados com {@code app.demo.enabled=false}.
 */
@RestController
@RequestMapping("/api/demo")
@ConditionalOnProperty(name = "app.demo.enabled", havingValue = "true", matchIfMissing = true)
class DemoController {

    private final QueryOrdersUseCase queries;
    private final PixWebhookHandler webhook;
    private final ChaosControlUseCase chaos;
    private final PlanFaultUseCase faults;
    private final ObjectMapper json;

    DemoController(QueryOrdersUseCase queries, PixWebhookHandler webhook, ChaosControlUseCase chaos,
                   PlanFaultUseCase faults, ObjectMapper json) {
        this.queries = queries;
        this.webhook = webhook;
        this.chaos = chaos;
        this.faults = faults;
        this.json = json;
    }

    /**
     * Simula o PSP pagando o PIX: monta o webhook, assina e entrega pelo mesmo caminho de um
     * webhook real.
     *
     * @param fault falha que vai acontecer com este pedido. Sem ela, vale o sorteio do caos geral,
     *              em que o "PSP" às vezes reenvia o mesmo webhook, como acontece de verdade
     */
    @PostMapping("/orders/{id}/pay")
    PaymentSimulation pay(@PathVariable UUID id, @RequestParam(required = false) Disaster fault) {
        Order order = queries.get(id);
        if (fault != null && order.status() == OrderStatus.AGUARDANDO_PAGAMENTO) {
            faults.plan(id, fault);
        }
        String body = write(new PixWebhookHandler.PixWebhookPayload(order.pixTxid(), order.totalCents()));
        String signature = webhook.sign(body);

        List<PaymentOutcome> outcomes = new ArrayList<>();
        outcomes.add(webhook.handle(body, signature));
        if (sendsTwice(fault)) {
            outcomes.add(webhook.handle(body, signature));
        }
        return new PaymentSimulation(outcomes.size(), outcomes);
    }

    private boolean sendsTwice(Disaster fault) {
        if (fault != null) {
            return fault == Disaster.REPEATED_NOTICE || fault == Disaster.EVERYTHING;
        }
        double duplicateRate = chaos.current().duplicateRate();
        return duplicateRate > 0 && ThreadLocalRandom.current().nextDouble() < duplicateRate;
    }

    @GetMapping("/chaos")
    ChaosSettings currentChaos() {
        return chaos.current();
    }

    @PutMapping("/chaos")
    ChaosSettings updateChaos(@Valid @RequestBody ChaosRequest request) {
        return chaos.update(request.toDomain());
    }

    private String write(Object value) {
        try {
            return json.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }

    public record PaymentSimulation(int webhooksSent, List<PaymentOutcome> outcomes) {
    }

    public record ChaosRequest(
            @DecimalMin("0") @DecimalMax("1") double failureRate,
            @DecimalMin("0") @DecimalMax("1") double ackLossRate,
            @DecimalMin("0") @DecimalMax("1") double duplicateRate,
            @Min(0) @Max(ChaosSettings.MAX_LATENCY_MS) int latencyMs) {

        ChaosSettings toDomain() {
            return new ChaosSettings(failureRate, ackLossRate, duplicateRate, latencyMs);
        }
    }
}
