package br.com.jopes.pedidocerto.application.port.out;

import br.com.jopes.pedidocerto.application.port.in.TracePaymentUseCase.Disaster;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

/** Falhas combinadas para um pedido específico, no lugar do sorteio da rede. */
public interface PlannedFaults {

    /** Combina a falha de um pedido. A primeira combinação vale; repetir não muda nada. */
    void plan(UUID orderId, Disaster fault);

    /**
     * O que deve acontecer nesta entrega. Uma falha acontece uma vez só: as entregas seguintes do
     * mesmo pedido recebem {@link Disaster#NONE}.
     *
     * @return vazio se nada foi combinado para o pedido, que então segue o caos geral da rede
     */
    Optional<Disaster> next(UUID orderId, Instant now);
}
