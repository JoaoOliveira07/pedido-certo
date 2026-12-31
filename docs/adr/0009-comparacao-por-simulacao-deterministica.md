# 0009. Comparação lado a lado por simulação determinística

- Status: aceito
- Data: 2026-12-31

## Contexto

"Zero duplicados" não impressiona quem não viu o que aconteceria sem as defesas. A demo precisava mostrar uma integração comum sofrendo o mesmo caos, em segundos e sem depender de sorte. No fluxo ao vivo isso não é possível: o backoff real leva até minutos e a rede é compartilhada entre os visitantes.

## Decisão

- Uma rodada é função de uma **semente**. Cada falha depende de (semente, pedido, tentativa), não da ordem das chamadas, então os dois lados enfrentam as mesmas falhas.
- O lado protegido usa **as mesmas classes da API** (`ConfirmPaymentService`, `OutboxRelay`, `DeliveryOutcomes`, `RetryIntegrationService`), com portas em memória e **relógio virtual**. A arquitetura hexagonal permite isso sem mudar os casos de uso; só o jitter passou a ser injetado.
- O lado comum é uma implementação curta e plausível: marca como pago, responde ao webhook e chama o ERP em segundo plano, com três tentativas.
- O ERP da simulação deduplica só pelo id da mensagem, sem o `unique(order_id)`. Assim, uma mensagem gravada em dobro no outbox apareceria no placar em vez de ser escondida pela segunda defesa.

## Consequências

- O mesmo código vira teste: `ExperimentTest` roda 1.000 sementes de 40 pedidos e exige zero perdas e zero duplicatas em todas.
- Qualquer resultado pode ser repetido pelo link (`?caos=2026`).
- A simulação usa uma thread e não tem transações. Atomicidade, `SKIP LOCKED` e concorrência continuam cobertos por `OrderFlowIT`, com Postgres.
- As taxas de falha são exageradas de propósito, e a página diz isso. Os valores em reais ilustram o mecanismo; não são estimativa de prejuízo real.
