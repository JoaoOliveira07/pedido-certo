import type { OrderRun, SideResult } from "./types";

export const MAX_SEED = 999_999_999;

export type Side = "naive" | "safe";
export type Fate = "ok" | "lost" | "duplicated";

export function fateOf(copies: number): Fate {
  if (copies === 0) return "lost";
  return copies === 1 ? "ok" : "duplicated";
}

export function copiesOn(side: Side, run: OrderRun): number {
  return side === "naive" ? run.naiveCopies : run.safeCopies;
}

/** Soma o resultado só dos pedidos já revelados, para o placar acompanhar a animação. */
export function tally(runs: OrderRun[], side: Side): SideResult {
  const total: SideResult = { correct: 0, lost: 0, duplicated: 0, lostCents: 0, duplicatedCents: 0 };
  for (const run of runs) {
    const copies = copiesOn(side, run);
    if (copies === 0) {
      total.lost++;
      total.lostCents += run.cents;
    } else if (copies === 1) {
      total.correct++;
    } else {
      total.duplicated++;
      total.duplicatedCents += (copies - 1) * run.cents;
    }
  }
  return total;
}

export function randomSeed(): number {
  return Math.floor(Math.random() * 1_000_000);
}

/** Lê a semente de um link compartilhado (`?caos=123`). */
export function seedFromQuery(search: string): number | null {
  const raw = new URLSearchParams(search).get("caos");
  if (raw === null || !/^\d{1,9}$/.test(raw)) return null;
  return Number(raw);
}
