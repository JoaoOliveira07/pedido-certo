import type { JourneyStep, OrderEvidence, StepType, TimelineKind } from "./types";

const millis = (from: string, to: string) => Math.max(0, Date.parse(to) - Date.parse(from));

const settledKinds: TimelineKind[] = ["INTEGRADO", "ENVIADO_PARA_DLQ"];

/** O pedido real terminou, bem ou mal? */
export function settled(evidence: OrderEvidence | null): boolean {
  return evidence?.timeline.some((entry) => settledKinds.includes(entry.kind)) ?? false;
}

/**
 * Traduz o que o servidor gravou sobre um pedido real em passos do desenho. Só entra passo com
 * registro no banco, e a lista só cresce: cada consulta repete o que já foi mostrado e acrescenta
 * o que aconteceu depois.
 */
export function stepsOf(evidence: OrderEvidence | null): JourneyStep[] {
  const steps: JourneyStep[] = [];
  const add = (type: StepType, waitMillis = 0) => steps.push({ type, waitMillis });
  add("PAID");
  if (!evidence) return steps;

  const { timeline, proof } = evidence;
  const crashedAt = proof.fault?.kind === "CRASH" ? proof.fault.injectedAt : null;
  let failedAt: string | null = null;
  let recognized = false;
  let crashShown = false;
  const crash = () => {
    if (!crashedAt || crashShown) return;
    crashShown = true;
    add("CRASH");
  };
  const resend = (now: string) => {
    if (crashedAt) {
      crash();
      add("RECOVERED", millis(crashedAt, now));
    } else if (failedAt) {
      add("RETRY", millis(failedAt, now));
    }
    add("SENT");
  };

  for (const entry of timeline) {
    if (entry.kind === "PAGAMENTO_CONFIRMADO") {
      add("NOTICE");
      add("SAVED");
    } else if (entry.kind === "WEBHOOK_REPETIDO") {
      add("NOTICE_AGAIN");
      add("NOTICE_IGNORED");
    } else if (entry.kind === "TENTATIVA_FALHOU") {
      if (failedAt) add("RETRY", millis(failedAt, entry.at));
      add("SENT");
      if (entry.detail.includes("ack perdido")) {
        add(failedAt ? "STOCK_RECOGNIZED" : "STOCK_CREATED");
        add("REPLY_LOST");
      } else {
        add("MESSAGE_LOST");
      }
      failedAt = entry.at;
    } else if (entry.kind === "DUPLICATA_DESCARTADA") {
      recognized = true;
    } else if (entry.kind === "INTEGRADO") {
      resend(entry.at);
      add(recognized ? "STOCK_RECOGNIZED" : "STOCK_CREATED");
      add("REPLY");
      break;
    } else if (entry.kind === "ENVIADO_PARA_DLQ") {
      add("GAVE_UP");
      break;
    }
  }
  crash();
  return steps;
}

export interface LogLine {
  at: string;
  kind: TimelineKind | "FALHA_INJETADA";
  detail: string;
}

/** O histórico do pedido, com a trava no lugar dela: quem trava não consegue gravar que travou. */
export function logOf({ timeline, proof }: OrderEvidence): LogLine[] {
  const lines: LogLine[] = [...timeline];
  if (proof.fault?.kind === "CRASH" && proof.fault.injectedAt) {
    lines.push({
      at: proof.fault.injectedAt,
      kind: "FALHA_INJETADA",
      detail: "Envio interrompido no meio. A mensagem ficou reservada no banco até a reserva vencer.",
    });
  }
  return lines.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}
