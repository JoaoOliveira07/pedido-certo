package br.com.jopes.pedidocerto.application.experiment;

import br.com.jopes.pedidocerto.application.port.in.TracePaymentUseCase.Step;
import br.com.jopes.pedidocerto.application.port.in.TracePaymentUseCase.StepType;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;

/** Anota o que os dois lados fazem, com o tempo do relógio virtual entre um passo e outro. */
final class StepRecorder implements Consumer<StepType> {

    static final Consumer<StepType> NONE = type -> { };

    private final Clock clock;
    private final List<Step> steps = new ArrayList<>();
    private Instant last;

    StepRecorder(Clock clock) {
        this.clock = clock;
        this.last = clock.instant();
    }

    @Override
    public void accept(StepType type) {
        Instant now = clock.instant();
        steps.add(new Step(type, Duration.between(last, now).toMillis()));
        last = now;
    }

    List<Step> steps() {
        return List.copyOf(steps);
    }
}
