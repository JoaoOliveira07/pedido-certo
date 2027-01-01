package br.com.jopes.pedidocerto.adapter.out.persistence;

import br.com.jopes.pedidocerto.application.port.in.TracePaymentUseCase.Disaster;
import br.com.jopes.pedidocerto.application.port.out.PlannedFaults;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import static br.com.jopes.pedidocerto.adapter.out.persistence.Jdbc.ts;

@Repository
class JdbcPlannedFaults implements PlannedFaults {

    private final JdbcClient jdbc;

    JdbcPlannedFaults(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void plan(UUID orderId, Disaster fault) {
        jdbc.sql("insert into demo_faults (order_id, fault) values (:order, :fault) on conflict (order_id) do nothing")
                .param("order", orderId)
                .param("fault", fault.name())
                .update();
    }

    @Override
    public Optional<Disaster> next(UUID orderId, Instant now) {
        Optional<Disaster> pending = jdbc.sql("""
                        update demo_faults set injected_at = :now
                         where order_id = :order and injected_at is null
                        returning fault
                        """)
                .param("now", ts(now))
                .param("order", orderId)
                .query(String.class)
                .optional()
                .map(Disaster::valueOf);
        if (pending.isPresent()) {
            return pending;
        }
        boolean planned = jdbc.sql("select count(*) from demo_faults where order_id = :order")
                .param("order", orderId)
                .query(Long.class)
                .single() > 0;
        return planned ? Optional.of(Disaster.NONE) : Optional.empty();
    }
}
