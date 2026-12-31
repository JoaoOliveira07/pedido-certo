import type { Disaster, Journey, StepType } from "./types";
import { brl } from "./format";

/** Os lugares por onde o pagamento passa, na ordem. */
export const places = ["Você", "Banco", "Loja", "Estoque", "Sua casa"] as const;
export type Place = 0 | 1 | 2 | 3 | 4;
export type Token = "coin" | "bell" | "box" | "check";
export type Tone = "neutral" | "ok" | "fail";

export interface Scene {
  at: Place;
  /** Presente quando algo viaja de um lugar a outro. */
  from?: Place;
  token?: Token;
  lost?: boolean;
  tone: Tone;
  text: string;
  ms: number;
}

const MOVE = 850;
const STAY = 1100;

type Script = Omit<Scene, "text"> & { say: (seconds: number, cents: number) => string };

export const script: Record<StepType, Script> = {
  PAID: { from: 0, at: 1, token: "coin", tone: "ok", ms: 1000, say: (_, cents) => `Você pagou ${brl(cents)}` },
  NOTICE: { from: 1, at: 2, token: "bell", tone: "neutral", ms: MOVE, say: () => "O banco avisa a loja" },
  NOTICE_AGAIN: { from: 1, at: 2, token: "bell", tone: "fail", ms: MOVE, say: () => "O banco avisa de novo o mesmo pagamento" },
  NOTICE_IGNORED: { at: 2, tone: "ok", ms: STAY, say: () => "A loja percebe que é repetido e ignora" },
  SAVED: { at: 2, tone: "ok", ms: STAY, say: () => "A loja anota o pedido antes de tudo" },
  SENT: { from: 2, at: 3, token: "bell", tone: "neutral", ms: MOVE, say: () => "A loja pede a caixa ao estoque" },
  MESSAGE_LOST: { from: 2, at: 3, token: "bell", lost: true, tone: "fail", ms: STAY, say: () => "O pedido some no caminho" },
  STOCK_CREATED: { at: 3, tone: "neutral", ms: 750, say: () => "O estoque separa uma caixa" },
  STOCK_RECOGNIZED: { at: 3, tone: "ok", ms: STAY, say: () => "O estoque vê que já separou essa e não repete" },
  REPLY: { from: 3, at: 2, token: "check", tone: "neutral", ms: MOVE, say: () => "O estoque avisa que separou" },
  REPLY_LOST: { from: 3, at: 2, token: "check", lost: true, tone: "fail", ms: 1300, say: () => "A internet cai: a loja não fica sabendo" },
  RETRY: {
    at: 2,
    tone: "neutral",
    ms: STAY,
    say: (s) => (s > 0 ? `${s} s depois, sem notícia, a loja pede de novo` : "Sem notícia, a loja pede de novo"),
  },
  CRASH: { at: 2, tone: "fail", ms: 1500, say: () => "O sistema da loja trava" },
  RECOVERED: { at: 2, tone: "ok", ms: 1500, say: (s) => `${s} s depois, o sistema volta e lê a anotação` },
  FORGOTTEN: { at: 2, tone: "fail", ms: 1400, say: () => "O sistema volta, mas esqueceu o seu pedido" },
  GAVE_UP: { at: 2, tone: "fail", ms: STAY, say: () => "A loja desiste" },
};

/** Passos vindos da API, mais a entrega na porta, que é só a contagem de caixas do estoque. */
export function scenesOf(journey: Journey, cents: number): Scene[] {
  const scenes = journey.steps.map(({ type, waitMillis }): Scene => {
    const { say, ...rest } = script[type];
    return { ...rest, text: say(Math.round(waitMillis / 1000), cents) };
  });
  if (journey.copies > 0) {
    scenes.push({
      from: 3,
      at: 4,
      token: "box",
      tone: journey.copies === 1 ? "ok" : "fail",
      ms: 1000,
      text: journey.copies === 1 ? "A caixa chega na sua casa" : `Chegam ${journey.copies} caixas na sua casa`,
    });
  }
  return scenes;
}

export function verdict(copies: number, cents: number): { tone: "ok" | "fail"; title: string; detail: string } {
  if (copies === 0) return { tone: "fail", title: "Você pagou e não recebeu nada", detail: `Prejuízo seu: ${brl(cents)}` };
  if (copies === 1) return { tone: "ok", title: "A sua caixa chegou", detail: "Prejuízo: R$ 0,00" };
  return {
    tone: "fail",
    title: `Você pagou uma e recebeu ${copies}`,
    detail: `Prejuízo da loja: ${brl((copies - 1) * cents)}`,
  };
}

export interface Breakage {
  id: Disaster;
  label: string;
  /** Lugar que quebra, ou o trecho que começa nele. */
  place?: Place;
  leg?: Place;
  badge: string;
}

export const breakages: Breakage[] = [
  { id: "CRASH", label: "Travar a loja", place: 2, badge: "trava aqui" },
  { id: "REPEATED_NOTICE", label: "Banco avisar 2 vezes", leg: 1, badge: "2×" },
  { id: "LOST_REPLY", label: "Cortar a internet", leg: 2, badge: "sem internet" },
];
