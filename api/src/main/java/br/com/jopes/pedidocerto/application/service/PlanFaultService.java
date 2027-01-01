package br.com.jopes.pedidocerto.application.service;

import br.com.jopes.pedidocerto.application.port.in.PlanFaultUseCase;
import br.com.jopes.pedidocerto.application.port.in.TracePaymentUseCase.Disaster;
import br.com.jopes.pedidocerto.application.port.out.PlannedFaults;
import org.springframework.stereotype.Service;

import java.util.UUID;

@Service
public class PlanFaultService implements PlanFaultUseCase {

    private final PlannedFaults faults;

    public PlanFaultService(PlannedFaults faults) {
        this.faults = faults;
    }

    @Override
    public void plan(UUID orderId, Disaster fault) {
        faults.plan(orderId, fault);
    }
}
