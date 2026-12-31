package br.com.jopes.pedidocerto.application.port.in;

import java.util.List;

/**
 * Coloca dois sistemas lado a lado, com os mesmos pedidos e as mesmas falhas: uma integração
 * comum e a deste projeto. O resultado depende só da semente, então qualquer rodada pode ser repetida.
 */
public interface RunExperimentUseCase {

    int MIN_ORDERS = 10;
    int MAX_ORDERS = 100;
    long MAX_SEED = 999_999_999L;

    ExperimentResult run(long seed, int orders);

    /**
     * @param paidCents      soma dos pedidos pagos, igual para os dois lados
     * @param settledSeconds tempo simulado até o último pedido chegar ao ERP no lado protegido
     */
    record ExperimentResult(long seed, int orders, long paidCents, Faults faults, SideResult naive,
                            SideResult safe, int duplicatesDiscarded, int reprocessed, long settledSeconds,
                            List<OrderRun> runs) {
    }

    /** Falhas previstas para o primeiro contato de cada pedido com a rede. */
    record Faults(int repeatedWebhooks, int crashes, int lostMessages, int lostAcks, int repeatedMessages) {
        public int total() {
            return repeatedWebhooks + crashes + lostMessages + lostAcks + repeatedMessages;
        }
    }

    /**
     * @param lostCents       pedidos pagos que nunca chegaram ao ERP
     * @param duplicatedCents pedidos criados a mais no ERP
     */
    record SideResult(int correct, int lost, int duplicated, long lostCents, long duplicatedCents) {
        public long wrongCents() {
            return lostCents + duplicatedCents;
        }
    }

    /** @param naiveCopies quantas vezes o pedido existe no ERP; o certo é 1 */
    record OrderRun(int number, String customer, long cents, List<String> faults, int naiveCopies,
                    int safeCopies, List<String> naiveLog, List<String> safeLog) {
    }
}
