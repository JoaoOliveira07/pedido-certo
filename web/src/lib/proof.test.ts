import { describe, expect, it } from "vitest";
import { logOf, settled, stepsOf } from "./proof";
import type { Disaster, OrderEvidence, TimelineEntry, TimelineKind } from "./types";

const at = (second: number) => new Date(Date.UTC(2026, 11, 31, 12, 0, second)).toISOString();
const entry = (second: number, kind: TimelineKind, detail = ""): TimelineEntry => ({ at: at(second), kind, detail });

function evidence(timeline: TimelineEntry[], fault: Disaster = "NONE", injectedSecond?: number): OrderEvidence {
  return {
    timeline,
    proof: { fault: { kind: fault, injectedAt: injectedSecond === undefined ? null : at(injectedSecond) } },
  } as OrderEvidence;
}

const types = (e: OrderEvidence | null) => stepsOf(e).map((s) => s.type);
const paid = [entry(0, "PEDIDO_CRIADO"), entry(1, "PAGAMENTO_CONFIRMADO")];

describe("passos do pedido real", () => {
  it("antes de o servidor responder, só o pagamento", () => {
    expect(types(null)).toEqual(["PAID"]);
  });

  it("trava, espera a reserva e retoma", () => {
    const before = evidence(paid, "CRASH", 2);
    expect(types(before)).toEqual(["PAID", "NOTICE", "SAVED", "CRASH"]);
    expect(settled(before)).toBe(false);

    const after = evidence([...paid, entry(11, "INTEGRADO")], "CRASH", 2);
    expect(types(after)).toEqual(["PAID", "NOTICE", "SAVED", "CRASH", "RECOVERED", "SENT", "STOCK_CREATED", "REPLY"]);
    expect(stepsOf(after)[4]?.waitMillis).toBe(9_000);
    expect(settled(after)).toBe(true);
  });

  it("resposta perdida vira nova tentativa reconhecida pelo estoque", () => {
    const failed = [...paid, entry(2, "TENTATIVA_FALHOU", "Tentativa 1 falhou (ack perdido: …)")];
    const all = [...failed, entry(4, "DUPLICATA_DESCARTADA"), entry(4, "INTEGRADO")];
    expect(types(evidence(all, "LOST_REPLY", 2))).toEqual([
      "PAID", "NOTICE", "SAVED", "SENT", "STOCK_CREATED", "REPLY_LOST", "RETRY", "SENT", "STOCK_RECOGNIZED", "REPLY",
    ]);
  });

  it("a lista só cresce, e o que chega depois do fim não mexe no desenho", () => {
    const all = [...paid, entry(1, "WEBHOOK_REPETIDO"), entry(3, "INTEGRADO"), entry(9, "WEBHOOK_REPETIDO")];
    const final = types(evidence(all));
    for (let n = 0; n <= all.length; n++) {
      const partial = types(evidence(all.slice(0, n)));
      expect(final.slice(0, partial.length)).toEqual(partial);
    }
    expect(final.filter((t) => t === "NOTICE_AGAIN")).toHaveLength(1);
  });

  it("põe a trava no lugar certo do log", () => {
    const log = logOf(evidence([...paid, entry(11, "INTEGRADO")], "CRASH", 2));
    expect(log.map((l) => l.kind)).toEqual(["PEDIDO_CRIADO", "PAGAMENTO_CONFIRMADO", "FALHA_INJETADA", "INTEGRADO"]);
  });
});
