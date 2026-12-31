import { describe, expect, it } from "vitest";
import { describeStep, stepView, verdict } from "./journey";
import type { StepType } from "./types";

describe("journey", () => {
  it("tem texto e posição para todos os passos", () => {
    for (const type of Object.keys(stepView) as StepType[]) {
      expect(describeStep({ type, waitMillis: 0 }, 1000)).not.toBe("");
    }
  });

  it("mostra a espera simulada na recuperação", () => {
    expect(describeStep({ type: "RECOVERED", waitMillis: 30_500 }, 1000)).toContain("31 s depois");
  });

  it("calcula o prejuízo pelas caixas a mais", () => {
    expect(verdict(0, 5000)).toMatchObject({ tone: "fail" });
    expect(verdict(1, 5000)).toMatchObject({ tone: "ok" });
    expect(verdict(4, 5000).detail.replace(/\s/g, " ")).toContain("R$ 150,00");
  });
});
