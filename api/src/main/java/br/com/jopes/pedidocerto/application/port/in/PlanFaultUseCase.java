package br.com.jopes.pedidocerto.application.port.in;

import br.com.jopes.pedidocerto.application.port.in.TracePaymentUseCase.Disaster;

import java.util.UUID;

/** Deixa quem visita a demo escolher o que vai dar errado com o próprio pedido. */
public interface PlanFaultUseCase {

    void plan(UUID orderId, Disaster fault);
}
