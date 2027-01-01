import type { LogLine } from "./proof";

export interface CodeLink {
  path: string;
  line: number;
  /** Trecho que precisa estar nessa linha; `code-links.test.ts` confere, para o link não envelhecer. */
  snippet: string;
}

const main = "api/src/main/java/br/com/jopes/pedidocerto";

export const codeOf: Partial<Record<LogLine["kind"], CodeLink>> = {
  PEDIDO_CRIADO: { path: `${main}/application/service/PlaceOrderService.java`, line: 44, snippet: "if (!keys.tryReserve(" },
  PAGAMENTO_CONFIRMADO: { path: `${main}/application/service/ConfirmPaymentService.java`, line: 69, snippet: "outbox.enqueue(" },
  WEBHOOK_REPETIDO: { path: `${main}/application/service/ConfirmPaymentService.java`, line: 61, snippet: "if (!changed) {" },
  FALHA_INJETADA: { path: `${main}/adapter/out/persistence/JdbcOutboxStore.java`, line: 56, snippet: "locked_until < :now" },
  TENTATIVA_FALHOU: { path: `${main}/application/service/DeliveryOutcomes.java`, line: 97, snippet: "outbox.scheduleRetry(" },
  DUPLICATA_DESCARTADA: { path: `${main}/adapter/out/erp/SimulatedErp.java`, line: 34, snippet: "if (known.isPresent()) {" },
  INTEGRADO: { path: `${main}/application/service/DeliveryOutcomes.java`, line: 72, snippet: "if (order.markIntegrated(" },
};

export const ordinaryShop: CodeLink = {
  path: `${main}/application/experiment/NaiveIntegration.java`,
  line: 16,
  snippet: "class NaiveIntegration",
};

export const thousandDraws: CodeLink = {
  path: "api/src/test/java/br/com/jopes/pedidocerto/application/ExperimentTest.java",
  line: 19,
  snippet: "SEEDS = 1_000",
};
