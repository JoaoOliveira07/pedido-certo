import type { Disaster, JourneyStep, StepType } from "./types";
import { brl } from "./format";

/** 0 = banco, 1 = loja, 2 = estoque. */
export type Station = 0 | 1 | 2;
export type Token = "bell" | "box" | "check";

export interface StepView {
  at: Station;
  /** Presente quando algo viaja entre duas estações. */
  from?: Station;
  token?: Token;
  lost?: boolean;
  tone: "neutral" | "ok" | "fail";
  ms: number;
}

const MOVE = 950;
const STAY = 1150;

export const stepView: Record<StepType, StepView> = {
  PAID: { at: 0, tone: "ok", ms: STAY },
  NOTICE: { from: 0, at: 1, token: "bell", tone: "neutral", ms: MOVE },
  NOTICE_AGAIN: { from: 0, at: 1, token: "bell", tone: "fail", ms: MOVE },
  NOTICE_IGNORED: { at: 1, tone: "ok", ms: STAY },
  SAVED: { at: 1, tone: "ok", ms: STAY },
  SENT: { from: 1, at: 2, token: "box", tone: "neutral", ms: MOVE },
  MESSAGE_LOST: { from: 1, at: 2, token: "box", lost: true, tone: "fail", ms: STAY },
  STOCK_CREATED: { at: 2, tone: "neutral", ms: 800 },
  STOCK_RECOGNIZED: { at: 2, tone: "ok", ms: STAY },
  REPLY: { from: 2, at: 1, token: "check", tone: "neutral", ms: MOVE },
  REPLY_LOST: { from: 2, at: 1, token: "check", lost: true, tone: "fail", ms: 1300 },
  RETRY: { at: 1, tone: "neutral", ms: STAY },
  CRASH: { at: 1, tone: "fail", ms: 1500 },
  RECOVERED: { at: 1, tone: "ok", ms: 1500 },
  FORGOTTEN: { at: 1, tone: "fail", ms: 1500 },
  GAVE_UP: { at: 1, tone: "fail", ms: STAY },
};

export function describeStep(step: JourneyStep, cents: number): string {
  const seconds = Math.round(step.waitMillis / 1000);
  switch (step.type) {
    case "PAID":
      return `O cliente paga ${brl(cents)}.`;
    case "NOTICE":
      return "O banco avisa a loja.";
    case "NOTICE_AGAIN":
      return "O banco manda o mesmo aviso outra vez.";
    case "NOTICE_IGNORED":
      return "A loja reconhece o aviso repetido e ignora.";
    case "SAVED":
      return "A loja anota o pagamento e o envio juntos, antes de qualquer coisa.";
    case "SENT":
      return "A loja pede a entrega ao estoque.";
    case "MESSAGE_LOST":
      return "O pedido se perde no caminho.";
    case "STOCK_CREATED":
      return "O estoque separa uma caixa.";
    case "STOCK_RECOGNIZED":
      return "O estoque vê que já separou este pedido e não repete.";
    case "REPLY":
      return "O estoque confirma.";
    case "REPLY_LOST":
      return "A confirmação se perde. A loja não sabe que deu certo.";
    case "RETRY":
      return seconds > 0 ? `${seconds} s depois, sem resposta, a loja tenta de novo.` : "Sem resposta, a loja tenta de novo.";
    case "CRASH":
      return "O servidor da loja cai.";
    case "RECOVERED":
      return `${seconds} s depois, o servidor lê a anotação e continua de onde parou.`;
    case "FORGOTTEN":
      return "O servidor volta, mas o envio estava só na memória. Ninguém percebe.";
    case "GAVE_UP":
      return "A loja desiste.";
  }
}

export function verdict(copies: number, cents: number): { tone: "ok" | "fail"; title: string; detail: string } {
  if (copies === 0) return { tone: "fail", title: "Pagou e não recebeu", detail: `O cliente perdeu ${brl(cents)}.` };
  if (copies === 1) return { tone: "ok", title: "Uma caixa, como deve ser", detail: "Prejuízo de R$ 0,00." };
  return {
    tone: "fail",
    title: `Saíram ${copies} caixas por um pagamento`,
    detail: `A loja perdeu ${brl((copies - 1) * cents)}.`,
  };
}

export const disasters: { id: Disaster; title: string; detail: string }[] = [
  { id: "CRASH", title: "O servidor cai", detail: "Logo depois do pagamento" },
  { id: "REPEATED_NOTICE", title: "O banco avisa duas vezes", detail: "Bancos fazem isso de verdade" },
  { id: "LOST_REPLY", title: "A resposta se perde", detail: "Deu certo, mas ninguém soube" },
  { id: "EVERYTHING", title: "Azar completo", detail: "Tudo junto" },
  { id: "NONE", title: "Nada dá errado", detail: "O caminho feliz" },
];
