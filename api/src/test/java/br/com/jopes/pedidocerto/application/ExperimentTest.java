package br.com.jopes.pedidocerto.application;

import br.com.jopes.pedidocerto.application.experiment.ExperimentService;
import br.com.jopes.pedidocerto.application.port.in.RunExperimentUseCase.ExperimentResult;
import br.com.jopes.pedidocerto.application.port.in.RunExperimentUseCase.OrderRun;
import br.com.jopes.pedidocerto.application.service.RelaySettings;
import br.com.jopes.pedidocerto.domain.integration.RetryPolicy;
import org.junit.jupiter.api.Test;

import java.time.Duration;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** A garantia central do projeto, verificada contra mil caos diferentes em vez de um só. */
class ExperimentTest {

    private static final int SEEDS = 1_000;

    private final ExperimentService experiment = new ExperimentService(
            new RetryPolicy(6, Duration.ofSeconds(1), Duration.ofSeconds(20)),
            new RelaySettings(10, Duration.ofSeconds(30)));

    @Test
    void noSeedMakesTheProtectedSideLoseOrDuplicateAnOrder() {
        int reprocessed = 0;
        int discarded = 0;
        for (long seed = 0; seed < SEEDS; seed++) {
            ExperimentResult result = experiment.run(seed, 40);
            assertEquals(40, result.safe().correct(), "semente " + seed);
            assertEquals(0, result.safe().wrongCents(), "semente " + seed);
            reprocessed += result.reprocessed();
            discarded += result.duplicatesDiscarded();
        }
        assertTrue(reprocessed > 0, "o caos precisa ser forte o bastante para chegar à DLQ");
        assertTrue(discarded > 0, "e para o ERP receber mensagens repetidas");
    }

    @Test
    void theSameChaosHurtsTheNaiveSide() {
        int hurt = 0;
        for (long seed = 0; seed < SEEDS; seed++) {
            hurt += experiment.run(seed, 40).naive().wrongCents() > 0 ? 1 : 0;
        }
        assertEquals(SEEDS, hurt);
    }

    @Test
    void theSameSeedGivesTheSameResult() {
        assertEquals(experiment.run(2026, 40), experiment.run(2026, 40));
    }

    @Test
    void anOrderWithoutFaultsAndRetriesArrivesOnceOnBothSides() {
        ExperimentResult result = experiment.run(7, 100);
        for (OrderRun run : result.runs()) {
            if (run.faults().isEmpty()) {
                assertEquals(1, run.naiveCopies(), "sem falha, a integração comum também acerta");
                assertEquals(1, run.safeCopies());
            }
        }
    }

    @Test
    void rejectsParametersOutOfRange() {
        assertThrows(IllegalArgumentException.class, () -> experiment.run(1, 9));
        assertThrows(IllegalArgumentException.class, () -> experiment.run(1, 101));
        assertThrows(IllegalArgumentException.class, () -> experiment.run(-1, 40));
    }
}
