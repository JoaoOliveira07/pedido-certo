package br.com.jopes.pedidocerto.application.port.out;

import br.com.jopes.pedidocerto.application.port.in.TracePaymentUseCase.Disaster;

import java.time.Instant;
import java.util.UUID;

/** Lado de leitura: o que o banco guarda sobre um pedido, para quem quer conferir a garantia. */
public interface OrderProofQuery {

    OrderProof load(UUID orderId);

    /**
     * @param message null enquanto o pedido não foi pago
     * @param fault   null se o pedido segue o caos geral da rede
     */
    record OrderProof(Message message, Fault fault, Erp erp) {
    }

    /** @param lockedUntil fim da reserva de uma mensagem que está sendo entregue agora */
    record Message(UUID id, String status, int attempts, Instant createdAt, Instant nextAttemptAt,
                   Instant lockedUntil, Instant deliveredAt, String lastError) {
    }

    /** @param injectedAt null enquanto a falha ainda não aconteceu */
    record Fault(Disaster kind, Instant injectedAt) {
    }

    /**
     * @param sql    a consulta executada para contar, com o id do pedido no lugar do parâmetro
     * @param orders quantos pedidos existem no ERP para este pedido da loja; o certo é 1
     */
    record Erp(String sql, int orders, Long number, Instant createdAt, int duplicatesDiscarded) {
    }
}
