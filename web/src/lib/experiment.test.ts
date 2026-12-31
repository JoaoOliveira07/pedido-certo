import { describe, expect, it } from "vitest";
import { fateOf, seedFromQuery, tally } from "./experiment";
import type { OrderRun } from "./types";

function run(naiveCopies: number, cents: number): OrderRun {
  return { number: 1, customer: "Mercado", cents, faults: [], naiveCopies, safeCopies: 1, naiveLog: [], safeLog: [] };
}

describe("experiment", () => {
  it("classifica o pedido pelo número de cópias no ERP", () => {
    expect([0, 1, 2, 3].map(fateOf)).toEqual(["lost", "ok", "duplicated", "duplicated"]);
  });

  it("soma o que se perdeu e cada cópia a mais", () => {
    const runs = [run(0, 1000), run(1, 5000), run(3, 200)];
    expect(tally(runs, "naive")).toEqual({
      correct: 1,
      lost: 1,
      duplicated: 1,
      lostCents: 1000,
      duplicatedCents: 400,
    });
    expect(tally(runs, "safe").correct).toBe(3);
  });

  it("só aceita sementes válidas no link", () => {
    expect(seedFromQuery("?caos=2026")).toBe(2026);
    expect(seedFromQuery("?caos=-1")).toBeNull();
    expect(seedFromQuery("?caos=1e9")).toBeNull();
    expect(seedFromQuery("?caos=1234567890")).toBeNull();
    expect(seedFromQuery("")).toBeNull();
  });
});
