export type OrderStatus = "AGUARDANDO_PAGAMENTO" | "PAGO" | "INTEGRADO" | "FALHA_INTEGRACAO";

export type TimelineKind =
  | "PEDIDO_CRIADO"
  | "REQUISICAO_REPETIDA"
  | "PAGAMENTO_CONFIRMADO"
  | "WEBHOOK_REPETIDO"
  | "PAGAMENTO_RECUSADO"
  | "TENTATIVA_FALHOU"
  | "DUPLICATA_DESCARTADA"
  | "INTEGRADO"
  | "ENVIADO_PARA_DLQ"
  | "REPROCESSADO";

export interface OrderItem {
  sku: string;
  description: string;
  quantity: number;
  unitPriceCents: number;
}

export interface Order {
  id: string;
  customerName: string;
  status: OrderStatus;
  totalCents: number;
  pixTxid: string;
  erpNumber: number | null;
  createdAt: string;
  updatedAt: string;
  items: OrderItem[];
}

export interface TimelineEntry {
  at: string;
  kind: TimelineKind;
  detail: string;
}

export interface Stats {
  ordersTotal: number;
  ordersPaid: number;
  ordersIntegrated: number;
  erpOrders: number;
  erpDuplicates: number;
  duplicatesDiscarded: number;
  deliveryAttempts: number;
  deadLetters: number;
}

export interface Chaos {
  failureRate: number;
  ackLossRate: number;
  duplicateRate: number;
  latencyMs: number;
}

export interface NewOrder {
  customerName: string;
  items: OrderItem[];
}

/** Corpo de erro RFC 9457 devolvido pela API. */
export interface Problem {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
}

export interface SideResult {
  correct: number;
  lost: number;
  duplicated: number;
  lostCents: number;
  duplicatedCents: number;
}

export interface OrderRun {
  number: number;
  customer: string;
  cents: number;
  /** Falhas que este pedido enfrentou, iguais nos dois sistemas. */
  faults: string[];
  /** Quantas vezes o pedido existe no ERP; o certo é 1. */
  naiveCopies: number;
  safeCopies: number;
  naiveLog: string[];
  safeLog: string[];
}

export interface Experiment {
  seed: number;
  orders: number;
  paidCents: number;
  faults: {
    repeatedWebhooks: number;
    crashes: number;
    lostMessages: number;
    lostAcks: number;
    repeatedMessages: number;
  };
  naive: SideResult;
  safe: SideResult;
  duplicatesDiscarded: number;
  reprocessed: number;
  settledSeconds: number;
  runs: OrderRun[];
}

export type Disaster = "NONE" | "REPEATED_NOTICE" | "LOST_REPLY" | "CRASH" | "EVERYTHING";

export type StepType =
  | "PAID"
  | "NOTICE"
  | "NOTICE_AGAIN"
  | "NOTICE_IGNORED"
  | "SAVED"
  | "SENT"
  | "MESSAGE_LOST"
  | "STOCK_CREATED"
  | "STOCK_RECOGNIZED"
  | "REPLY"
  | "REPLY_LOST"
  | "RETRY"
  | "CRASH"
  | "RECOVERED"
  | "FORGOTTEN"
  | "GAVE_UP";

export interface JourneyStep {
  type: StepType;
  /** Tempo simulado desde o passo anterior. */
  waitMillis: number;
}

export interface Journey {
  copies: number;
  steps: JourneyStep[];
}

export interface PaymentTrace {
  disaster: Disaster;
  naive: Journey;
  safe: Journey;
}

/** Resposta de `/api/orders/{id}/proof`: o que o banco guarda sobre um pedido real. */
export interface OrderEvidence {
  order: Order;
  timeline: TimelineEntry[];
  proof: {
    message: {
      id: string;
      status: "PENDING" | "IN_FLIGHT" | "DELIVERED" | "DEAD";
      attempts: number;
      createdAt: string;
      nextAttemptAt: string;
      lockedUntil: string | null;
      deliveredAt: string | null;
      lastError: string | null;
    } | null;
    fault: { kind: Disaster; injectedAt: string | null } | null;
    erp: { sql: string; orders: number; number: number | null; createdAt: string | null; duplicatesDiscarded: number };
  };
}
