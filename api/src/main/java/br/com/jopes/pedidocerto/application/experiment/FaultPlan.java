package br.com.jopes.pedidocerto.application.experiment;

/** O que dá errado, e quando. Os dois sistemas consultam o mesmo roteiro. */
interface FaultPlan {

    enum Network { OK, LOST, ACK_LOST, DELIVERED_TWICE }

    /** O PSP manda o mesmo webhook duas vezes. */
    boolean webhookRepeated(int order);

    /** O processo cai depois de confirmar o pagamento e antes de falar com o ERP. */
    boolean crashesAfterPayment(int order);

    /**
     * @param webhook qual cópia do webhook originou a chamada (0 é a primeira)
     * @param attempt tentativa, começando em 1
     */
    Network network(int order, int webhook, int attempt);
}
