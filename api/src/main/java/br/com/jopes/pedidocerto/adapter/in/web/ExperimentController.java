package br.com.jopes.pedidocerto.adapter.in.web;

import br.com.jopes.pedidocerto.application.port.in.RunExperimentUseCase;
import br.com.jopes.pedidocerto.application.port.in.RunExperimentUseCase.ExperimentResult;
import br.com.jopes.pedidocerto.application.port.in.TracePaymentUseCase;
import br.com.jopes.pedidocerto.application.port.in.TracePaymentUseCase.Disaster;
import br.com.jopes.pedidocerto.application.port.in.TracePaymentUseCase.PaymentTrace;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;

/** As comparações lado a lado. São GETs porque não mudam nada: mesma entrada, mesma resposta. */
@RestController
@RequestMapping("/api/demo")
@ConditionalOnProperty(name = "app.demo.enabled", havingValue = "true", matchIfMissing = true)
class ExperimentController {

    private final RunExperimentUseCase experiment;
    private final TracePaymentUseCase payment;

    ExperimentController(RunExperimentUseCase experiment, TracePaymentUseCase payment) {
        this.experiment = experiment;
        this.payment = payment;
    }

    @GetMapping("/experiment")
    ResponseEntity<ExperimentResult> run(@RequestParam long seed, @RequestParam(defaultValue = "40") int orders) {
        return cached(experiment.run(seed, orders));
    }

    @GetMapping("/payment-trace")
    ResponseEntity<PaymentTrace> trace(@RequestParam Disaster disaster) {
        return cached(payment.trace(disaster));
    }

    private static <T> ResponseEntity<T> cached(T body) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(Duration.ofMinutes(5)).cachePublic())
                .body(body);
    }
}
