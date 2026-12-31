package br.com.jopes.pedidocerto.application.port.out;

/** Lado de leitura: números agregados para o painel, calculados direto no banco. */
public interface StatsQuery {

    IntegrationStats load();

    /**
     * @param ordersPaid          pedidos que já foram pagos (inclui os integrados)
     * @param ordersIntegrated    pedidos confirmados pelo ERP
     * @param erpOrders           pedidos que existem no ERP
     * @param erpDuplicates       pedidos criados a mais no ERP; se a garantia vale, é sempre zero
     * @param duplicatesDiscarded entregas repetidas que o ERP descartou
     * @param deliveryAttempts    tentativas de entrega feitas pelo outbox
     * @param deadLetters         mensagens que esgotaram as tentativas
     */
    record IntegrationStats(long ordersTotal, long ordersPaid, long ordersIntegrated, long erpOrders, long erpDuplicates,
                            long duplicatesDiscarded, long deliveryAttempts, long deadLetters) {
    }
}
