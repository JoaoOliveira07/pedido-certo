import { describe, expect, it } from "vitest";
import { scenesOf, script, verdict } from "./journey";
import type { JourneyStep, StepType } from "./types";

const step = (type: StepType, waitMillis = 0): JourneyStep => ({ type, waitMillis });

describe("journey", () => {
  it("tem fala para todos os passos", () => {
    for (const type of Object.keys(script) as StepType[]) {
      expect(scenesOf({ copies: 0, steps: [step(type)] }, 1000)[0]?.text).toBeTruthy();
    }
  });

  it("só entrega em casa o que o estoque separou", () => {
    const steps = [step("PAID"), step("STOCK_CREATED")];
    expect(scenesOf({ copies: 0, steps: [step("PAID")] }, 1000).some((s) => s.at === 4)).toBe(false);
    expect(scenesOf({ copies: 1, steps }, 1000).at(-1)).toMatchObject({ at: 4, tone: "ok" });
    expect(scenesOf({ copies: 2, steps }, 1000).at(-1)).toMatchObject({ at: 4, tone: "fail" });
  });

  it("mostra a espera simulada na recuperação", () => {
    expect(scenesOf({ copies: 1, steps: [step("RECOVERED", 30_500)] }, 1000)[0]?.text).toContain("31 s depois");
  });

  it("calcula o prejuízo pelas caixas a mais", () => {
    expect(verdict(0, 5000).tone).toBe("fail");
    expect(verdict(1, 5000).tone).toBe("ok");
    expect(verdict(4, 5000).detail.replace(/\s/g, " ")).toContain("R$ 150,00");
  });
});
