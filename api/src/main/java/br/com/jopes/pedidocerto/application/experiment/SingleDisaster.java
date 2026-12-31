package br.com.jopes.pedidocerto.application.experiment;

import br.com.jopes.pedidocerto.application.port.in.TracePaymentUseCase.Disaster;

/** Um azar escolhido a dedo. A falha de rede acontece só na primeira tentativa de cada envio. */
record SingleDisaster(Disaster disaster) implements FaultPlan {

    @Override
    public boolean webhookRepeated(int order) {
        return disaster == Disaster.REPEATED_NOTICE || disaster == Disaster.EVERYTHING;
    }

    @Override
    public boolean crashesAfterPayment(int order) {
        return disaster == Disaster.CRASH;
    }

    @Override
    public Network network(int order, int webhook, int attempt) {
        boolean replyLost = disaster == Disaster.LOST_REPLY || disaster == Disaster.EVERYTHING;
        return replyLost && attempt == 1 ? Network.ACK_LOST : Network.OK;
    }
}
