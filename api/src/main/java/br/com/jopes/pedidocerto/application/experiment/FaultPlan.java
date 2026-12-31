package br.com.jopes.pedidocerto.application.experiment;

import java.util.SplittableRandom;

/**
 * O roteiro de falhas de uma rodada. Cada falha é função de (semente, pedido, tentativa), e não da
 * ordem das chamadas: por isso os dois sistemas enfrentam o mesmo caos, mesmo trabalhando em
 * ritmos diferentes.
 */
record FaultPlan(long seed) {

    enum Network { OK, LOST, ACK_LOST, DELIVERED_TWICE }

    private static final double REPEATED_WEBHOOK = 0.25;
    private static final double CRASH = 0.10;
    private static final double LOST = 0.22;
    private static final double ACK_LOST = 0.18;
    private static final double DELIVERED_TWICE = 0.15;

    /** Depois disso a rede volta ao normal, para toda rodada ter fim. */
    private static final int NETWORK_RECOVERS_AFTER = 12;

    private static final int WEBHOOK_CHANNEL = 1;
    private static final int CRASH_CHANNEL = 2;
    private static final int NETWORK_CHANNEL = 1_000;
    private static final int CHANNELS_PER_WEBHOOK = 1_000;

    /** O PSP manda o mesmo webhook duas vezes. */
    boolean webhookRepeated(int order) {
        return roll(order, WEBHOOK_CHANNEL) < REPEATED_WEBHOOK;
    }

    /** O processo cai depois de confirmar o pagamento e antes de falar com o ERP. */
    boolean crashesAfterPayment(int order) {
        return roll(order, CRASH_CHANNEL) < CRASH;
    }

    /**
     * @param webhook qual cópia do webhook originou a chamada (0 é a primeira)
     * @param attempt tentativa, começando em 1
     */
    Network network(int order, int webhook, int attempt) {
        if (attempt > NETWORK_RECOVERS_AFTER) {
            return Network.OK;
        }
        double value = roll(order, NETWORK_CHANNEL + webhook * CHANNELS_PER_WEBHOOK + attempt);
        if (value < LOST) {
            return Network.LOST;
        }
        if (value < LOST + ACK_LOST) {
            return Network.ACK_LOST;
        }
        return value < LOST + ACK_LOST + DELIVERED_TWICE ? Network.DELIVERED_TWICE : Network.OK;
    }

    /** Gerador para dados que não são falha (clientes, produtos, jitter). */
    SplittableRandom random(int stream) {
        return new SplittableRandom(mix(-1L - stream, 0));
    }

    private double roll(int order, int channel) {
        return new SplittableRandom(mix(order, channel)).nextDouble();
    }

    private long mix(long a, long b) {
        long hash = seed * 0x9E3779B97F4A7C15L;
        hash = (hash ^ a) * 0xBF58476D1CE4E5B9L;
        hash = (hash ^ (hash >>> 31) ^ b) * 0x94D049BB133111EBL;
        return hash ^ (hash >>> 29);
    }
}
