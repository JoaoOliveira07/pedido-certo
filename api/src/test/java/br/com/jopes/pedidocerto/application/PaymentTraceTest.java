package br.com.jopes.pedidocerto.application;

import br.com.jopes.pedidocerto.application.experiment.PaymentTraceService;
import br.com.jopes.pedidocerto.application.port.in.TracePaymentUseCase.Disaster;
import br.com.jopes.pedidocerto.application.port.in.TracePaymentUseCase.Journey;
import br.com.jopes.pedidocerto.application.port.in.TracePaymentUseCase.PaymentTrace;
import br.com.jopes.pedidocerto.application.port.in.TracePaymentUseCase.Step;
import br.com.jopes.pedidocerto.application.port.in.TracePaymentUseCase.StepType;
import br.com.jopes.pedidocerto.application.service.RelaySettings;
import br.com.jopes.pedidocerto.domain.integration.RetryPolicy;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.EnumSource;

import java.time.Duration;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PaymentTraceTest {

    private final PaymentTraceService payment = new PaymentTraceService(
            new RetryPolicy(6, Duration.ofSeconds(1), Duration.ofSeconds(20)),
            new RelaySettings(10, Duration.ofSeconds(30)));

    @ParameterizedTest
    @EnumSource(Disaster.class)
    void theProtectedSideAlwaysEndsWithOneOrder(Disaster disaster) {
        assertEquals(1, payment.trace(disaster).safe().copies());
    }

    @ParameterizedTest
    @CsvSource({"NONE,1", "REPEATED_NOTICE,2", "LOST_REPLY,2", "CRASH,0", "EVERYTHING,4"})
    void theNaiveSideEndsWith(Disaster disaster, int copies) {
        assertEquals(copies, payment.trace(disaster).naive().copies());
    }

    @ParameterizedTest
    @EnumSource(Disaster.class)
    void theStepsMatchTheResult(Disaster disaster) {
        PaymentTrace trace = payment.trace(disaster);
        for (Journey journey : List.of(trace.naive(), trace.safe())) {
            long created = types(journey).stream().filter(StepType.STOCK_CREATED::equals).count();
            assertEquals(journey.copies(), created, "o desenho mostra as mesmas caixas que o ERP tem");
        }
    }

    @Test
    void afterACrashTheProtectedSideWaitsForTheLeaseAndResumes() {
        Journey safe = payment.trace(Disaster.CRASH).safe();
        assertEquals(List.of(StepType.PAID, StepType.NOTICE, StepType.SAVED, StepType.CRASH, StepType.RECOVERED,
                StepType.SENT, StepType.STOCK_CREATED, StepType.REPLY), types(safe));
        long waited = safe.steps().stream().filter(s -> s.type() == StepType.RECOVERED).findFirst().orElseThrow()
                .waitMillis();
        assertTrue(waited >= 30_000, "a reserva de 30 s precisa vencer");
    }

    private static List<StepType> types(Journey journey) {
        return journey.steps().stream().map(Step::type).toList();
    }
}
