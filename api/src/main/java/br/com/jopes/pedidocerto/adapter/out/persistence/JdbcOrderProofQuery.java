package br.com.jopes.pedidocerto.adapter.out.persistence;

import br.com.jopes.pedidocerto.application.port.in.TracePaymentUseCase.Disaster;
import br.com.jopes.pedidocerto.application.port.out.OrderProofQuery;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.UUID;

import static br.com.jopes.pedidocerto.adapter.out.persistence.Jdbc.instant;

@Repository
class JdbcOrderProofQuery implements OrderProofQuery {

    private static final String COUNT_ERP_ORDERS = "select count(*) from erp.orders where order_id = :order";

    private final JdbcClient jdbc;

    JdbcOrderProofQuery(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public OrderProof load(UUID orderId) {
        return new OrderProof(message(orderId), fault(orderId), erp(orderId));
    }

    private Message message(UUID orderId) {
        return jdbc.sql("""
                        select id, status, attempts, created_at, next_attempt_at, locked_until, delivered_at, last_error
                          from outbox
                         where aggregate_id = :order
                         order by created_at
                         limit 1
                        """)
                .param("order", orderId)
                .query((rs, rowNum) -> new Message(
                        rs.getObject("id", UUID.class),
                        rs.getString("status"),
                        rs.getInt("attempts"),
                        instant(rs, "created_at"),
                        instant(rs, "next_attempt_at"),
                        instant(rs, "locked_until"),
                        instant(rs, "delivered_at"),
                        rs.getString("last_error")))
                .optional()
                .orElse(null);
    }

    private Fault fault(UUID orderId) {
        return jdbc.sql("select fault, injected_at from demo_faults where order_id = :order")
                .param("order", orderId)
                .query((rs, rowNum) -> new Fault(Disaster.valueOf(rs.getString("fault")), instant(rs, "injected_at")))
                .optional()
                .orElse(null);
    }

    private Erp erp(UUID orderId) {
        // a contagem é separada de propósito: é ela que a página mostra, com o SQL que rodou
        int orders = jdbc.sql(COUNT_ERP_ORDERS).param("order", orderId).query(Integer.class).single();
        record Created(Long number, Instant at, int duplicates) {
        }
        Created created = jdbc.sql("""
                        select o.erp_number, o.created_at, coalesce(sum(i.duplicates), 0) as duplicates
                          from erp.orders o
                          left join erp.inbox i on i.erp_number = o.erp_number
                         where o.order_id = :order
                         group by o.erp_number, o.created_at
                         order by o.erp_number
                         limit 1
                        """)
                .param("order", orderId)
                .query((rs, rowNum) -> new Created(
                        rs.getLong("erp_number"), instant(rs, "created_at"), rs.getInt("duplicates")))
                .optional()
                .orElse(new Created(null, null, 0));
        return new Erp(COUNT_ERP_ORDERS.replace(":order", "'" + orderId + "'"), orders, created.number(),
                created.at(), created.duplicates());
    }
}
