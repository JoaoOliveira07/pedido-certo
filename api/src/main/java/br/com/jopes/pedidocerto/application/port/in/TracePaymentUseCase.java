package br.com.jopes.pedidocerto.application.port.in;

import java.util.List;

/** Acompanha um único pagamento, passo a passo, nas duas integrações e com o azar escolhido. */
public interface TracePaymentUseCase {

    PaymentTrace trace(Disaster disaster);

    enum Disaster {
        /** Nada dá errado: as duas integrações acertam. */
        NONE,
        /** O PSP manda o mesmo webhook duas vezes. */
        REPEATED_NOTICE,
        /** O ERP cria o pedido, mas a resposta não volta. */
        LOST_REPLY,
        /** O processo da loja cai depois de confirmar o pagamento. */
        CRASH,
        /** Aviso repetido e resposta perdida no mesmo pagamento. */
        EVERYTHING
    }

    enum StepType {
        PAID, NOTICE, NOTICE_AGAIN, NOTICE_IGNORED, SAVED, SENT, MESSAGE_LOST, STOCK_CREATED, STOCK_RECOGNIZED,
        REPLY, REPLY_LOST, RETRY, CRASH, RECOVERED, FORGOTTEN, GAVE_UP
    }

    /** @param waitMillis tempo simulado desde o passo anterior */
    record Step(StepType type, long waitMillis) {
    }

    /** @param copies quantas vezes o pedido existe no ERP no fim; o certo é 1 */
    record Journey(int copies, List<Step> steps) {
    }

    record PaymentTrace(Disaster disaster, Journey naive, Journey safe) {
    }
}
