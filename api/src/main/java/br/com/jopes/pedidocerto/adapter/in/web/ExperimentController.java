package br.com.jopes.pedidocerto.adapter.in.web;

import br.com.jopes.pedidocerto.application.port.in.RunExperimentUseCase;
import br.com.jopes.pedidocerto.application.port.in.RunExperimentUseCase.ExperimentResult;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;

/** A comparação lado a lado. É um GET porque não muda nada: mesma semente, mesma resposta. */
@RestController
@RequestMapping("/api/demo/experiment")
@ConditionalOnProperty(name = "app.demo.enabled", havingValue = "true", matchIfMissing = true)
class ExperimentController {

    private final RunExperimentUseCase experiment;

    ExperimentController(RunExperimentUseCase experiment) {
        this.experiment = experiment;
    }

    @GetMapping
    ResponseEntity<ExperimentResult> run(@RequestParam long seed, @RequestParam(defaultValue = "40") int orders) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(Duration.ofMinutes(5)).cachePublic())
                .body(experiment.run(seed, orders));
    }
}
