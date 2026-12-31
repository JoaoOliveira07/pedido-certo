package br.com.jopes.pedidocerto.application.experiment;

import br.com.jopes.pedidocerto.application.port.in.TracePaymentUseCase.StepType;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;

/**
 * A integração que se escreve quando só o caminho feliz é testado: o webhook marca o pedido como
 * pago, responde 200 e chama o ERP em segundo plano, com três tentativas. Faltam as três defesas:
 * não reconhece webhook repetido, guarda o envio só em memória e não identifica a mensagem.
 *
 * <p>Não é um espantalho: cada linha aqui é razoável isoladamente. O prejuízo aparece na soma.
 */
final class NaiveIntegration {

    static final int MAX_ATTEMPTS = 3;

    private final FaultPlan faults;
    private final Consumer<StepType> steps;

    NaiveIntegration(FaultPlan faults, Consumer<StepType> steps) {
        this.faults = faults;
        this.steps = steps;
    }

    Outcome pay(int order) {
        List<String> log = new ArrayList<>();
        int webhooks = faults.webhookRepeated(order) ? 2 : 1;
        int copies = 0;

        steps.accept(StepType.PAID);
        steps.accept(StepType.NOTICE);
        log.add("PIX confirmado. Pedido marcado como pago.");
        if (faults.crashesAfterPayment(order)) {
            steps.accept(StepType.CRASH);
            steps.accept(StepType.FORGOTTEN);
            log.add("O processo caiu. O envio ao ERP estava só na memória e sumiu.");
            return new Outcome(0, log);
        }
        for (int webhook = 0; webhook < webhooks; webhook++) {
            if (webhook > 0) {
                steps.accept(StepType.NOTICE_AGAIN);
                log.add("O mesmo webhook chegou de novo e disparou outro envio ao ERP.");
            }
            copies += send(order, webhook, log);
        }
        return new Outcome(copies, log);
    }

    private int send(int order, int webhook, List<String> log) {
        int created = 0;
        for (int attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
            if (attempt > 1) {
                steps.accept(StepType.RETRY);
            }
            steps.accept(StepType.SENT);
            switch (faults.network(order, webhook, attempt)) {
                case OK -> {
                    steps.accept(StepType.STOCK_CREATED);
                    steps.accept(StepType.REPLY);
                    log.add("Tentativa " + attempt + ": o ERP criou o pedido.");
                    return created + 1;
                }
                case DELIVERED_TWICE -> {
                    steps.accept(StepType.STOCK_CREATED);
                    steps.accept(StepType.STOCK_CREATED);
                    steps.accept(StepType.REPLY);
                    log.add("Tentativa " + attempt + ": a rede entregou duas vezes e o ERP criou dois pedidos.");
                    return created + 2;
                }
                case ACK_LOST -> {
                    created++;
                    steps.accept(StepType.STOCK_CREATED);
                    steps.accept(StepType.REPLY_LOST);
                    log.add("Tentativa " + attempt + ": o ERP criou o pedido, mas a resposta se perdeu.");
                }
                case LOST -> {
                    steps.accept(StepType.MESSAGE_LOST);
                    log.add("Tentativa " + attempt + ": a mensagem não chegou.");
                }
            }
        }
        steps.accept(StepType.GAVE_UP);
        log.add("Depois de " + MAX_ATTEMPTS + " tentativas, o erro foi para o log e ninguém viu.");
        return created;
    }

    record Outcome(int copies, List<String> log) {
    }
}
