# Pedido Certo

[![CI](https://github.com/JoaoOliveira07/pedido-certo/actions/workflows/ci.yml/badge.svg)](https://github.com/JoaoOliveira07/pedido-certo/actions/workflows/ci.yml)

**Cada pedido chega ao ERP uma vez só, mesmo quando a rede perde, repete ou atrasa mensagens.**

Demonstração ao vivo: **[pedidos.jopes.com.br](https://pedidos.jopes.com.br)** (o servidor dorme sem visitas; a primeira resposta leva alguns segundos)

Uma loja B2B recebe pedidos, confirma o pagamento por PIX e entrega cada pedido pago a um ERP do outro lado de uma rede instável. No painel você controla essa rede (mensagens que não chegam, respostas que se perdem, entregas em dobro) e acompanha cada pedido até o ERP. O número que importa fica sempre em zero: pedidos duplicados no ERP.

É a versão aberta e reduzida de um problema que eu resolvo no trabalho, integrando um ERP on-premise a uma plataforma na nuvem. Nenhum código daquele projeto está aqui.

![Com a internet cortada, o cliente da loja comum paga uma caixa e recebe duas](web/public/og.jpg)

## Pague e veja

Trave a loja, faça o banco avisar duas vezes ou corte a internet. Depois pague, na tela ou **com o celular**, e acompanhe o dinheiro ir de você até a sua casa. Primeiro na loja comum, depois no meu sistema, com a mesma falha. Cada passo sai do código em Java, não de uma animação pronta ([ADR 0010](docs/adr/0010-pix-de-mentira-pago-pelo-celular.md)).

No meu sistema, a falha acontece com o pedido real, na API e no Postgres. No fim, o botão **Como sei que isso é verdade?** mostra o recibo, as chamadas HTTP, o log com link para o código e um botão para mandar o mesmo pagamento 10 vezes ([ADR 0011](docs/adr/0011-falha-no-pedido-real.md)).

## Lado a lado

O painel roda 40 pedidos pagos em dois sistemas que sofrem **exatamente as mesmas falhas**: uma integração comum e esta. No caos nº 2026, a comum erra R$ 12.166,20 de R$ 18.961,80, entre pedidos perdidos e duplicados. Esta erra R$ 0,00.

Não é animação: o lado protegido executa as mesmas classes da API, com portas em memória e relógio virtual. A rodada depende só da semente, então o link repete o resultado, e um teste exige zero erros em 1.000 sementes diferentes ([ADR 0009](docs/adr/0009-comparacao-por-simulacao-deterministica.md)). As falhas são exageradas de propósito.

## O problema

Integrar dois sistemas por rede tem três falhas clássicas, e cada uma pede uma defesa:

| O que dá errado | O que aconteceria sem cuidado | A defesa neste projeto |
|---|---|---|
| O cliente reenvia a criação do pedido (clique duplo, timeout, retry automático) | Dois pedidos iguais | `Idempotency-Key` obrigatória em `POST /api/orders` ([ADR 0004](docs/adr/0004-idempotency-key.md)) |
| O processo cai entre "marcar como pago" e "avisar o ERP" | Pedido pago que nunca chega ao ERP | Outbox transacional: status e mensagem gravados na mesma transação ([ADR 0002](docs/adr/0002-outbox-e-consumidor-idempotente.md)) |
| O ERP processa, mas a resposta se perde, e a loja reenvia | Pedido duplicado no ERP | Consumidor idempotente: o ERP guarda o id de cada mensagem e descarta repetições |

Entrega "exatamente uma vez" não existe na rede. O que existe é **entrega pelo menos uma vez + processamento idempotente**, que produz o mesmo efeito. O projeto inteiro é a demonstração disso.

## Arquitetura

```mermaid
flowchart LR
    subgraph Vercel
        web[Painel Next.js]
        subgraph api["API Spring Boot (contêiner)"]
            direction TB
            http[Adapter web<br/>REST + SSE + webhook]
            app[Casos de uso]
            lab[Comparação<br/>simulação determinística]
            relay[Relay do outbox]
            erp[ERP simulado<br/>+ rede com caos]
        end
    end
    subgraph Neon
        pg[(Postgres<br/>schemas public e erp)]
    end
    web -- HTTPS + SSE --> http --> app
    http --> lab
    lab -. mesmas classes .-> app
    app -- transação: pedido + outbox --> pg
    relay -- SKIP LOCKED --> pg
    relay -- entrega com retry --> erp -- inbox --> pg
```

O backend segue **arquitetura hexagonal** ([ADR 0001](docs/adr/0001-arquitetura-hexagonal.md)), e as regras são verificadas no build com ArchUnit:

```
api/src/main/java/br/com/jopes/pedidocerto
├── domain/          Java puro: Pedido, transições de status, política de retry
├── application/
│   ├── port/in/     casos de uso (o que a aplicação oferece)
│   ├── port/out/    o que ela precisa do mundo (repositório, outbox, ERP...)
│   └── service/     implementação dos casos de uso
├── adapter/
│   ├── in/web/      REST, webhook do PIX com HMAC, SSE, Problem Details
│   ├── in/scheduling/  dispara o relay do outbox
│   ├── out/persistence/  JDBC + SQL explícito (outbox com SKIP LOCKED)
│   ├── out/erp/     ERP simulado (consumidor idempotente) e a rede com caos
│   └── out/chaos/   configuração de caos em memória
└── config/          montagem dos beans e propriedades
```

Mais detalhes, com o diagrama de sequência de um pedido: [docs/architecture.md](docs/architecture.md).

## Decisões registradas

| ADR | Decisão |
|---|---|
| [0001](docs/adr/0001-arquitetura-hexagonal.md) | Arquitetura hexagonal, verificada com ArchUnit |
| [0002](docs/adr/0002-outbox-e-consumidor-idempotente.md) | Outbox transacional + consumidor idempotente em vez de "exactly once" |
| [0003](docs/adr/0003-fila-no-postgres.md) | Fila no próprio Postgres (`FOR UPDATE SKIP LOCKED`) em vez de SQS ou Kafka |
| [0004](docs/adr/0004-idempotency-key.md) | `Idempotency-Key` obrigatória, com hash do corpo |
| [0005](docs/adr/0005-erp-simulado-no-mesmo-processo.md) | ERP simulado no mesmo processo, em outro schema |
| [0006](docs/adr/0006-jdbc-em-vez-de-jpa.md) | Spring JDBC (`JdbcClient`) com SQL explícito em vez de JPA |
| [0007](docs/adr/0007-hospedagem-vps-e-vercel.md) | API em VPS com Docker e Caddy; painel na Vercel (substituído pelo 0008) |
| [0008](docs/adr/0008-vercel-e-neon-com-servidor-que-dorme.md) | API em contêiner na Vercel e Postgres no Neon, com servidor que dorme |
| [0009](docs/adr/0009-comparacao-por-simulacao-deterministica.md) | Comparação lado a lado por simulação determinística |
| [0010](docs/adr/0010-pix-de-mentira-pago-pelo-celular.md) | PIX de mentira pago pelo celular, com o caminho anotado pelo código |
| [0011](docs/adr/0011-falha-no-pedido-real.md) | A falha escolhida acontece no pedido real, e a página mostra as provas |

## Rodando localmente

Precisa só de Docker.

```bash
docker compose up --build
```

- Painel: http://localhost:3000
- API: http://localhost:8080/api/orders
- Saúde: http://localhost:8080/actuator/health

Testando na mão:

```bash
# cria um pedido (rode duas vezes: a segunda devolve o mesmo pedido, com Idempotent-Replayed: true)
curl -i localhost:8080/api/orders \
  -H 'Content-Type: application/json' -H 'Idempotency-Key: teste-0001' \
  -d '{"customerName":"Mercado Teste","items":[{"sku":"LIN-5KG","description":"Linguiça 5 kg","quantity":2,"unitPriceCents":8990}]}'

# simula o PSP pagando o PIX (troque pelo id devolvido acima)
curl -X POST localhost:8080/api/demo/orders/<id>/pay

# piora a rede
curl -X PUT localhost:8080/api/demo/chaos -H 'Content-Type: application/json' \
  -d '{"failureRate":0.5,"ackLossRate":0.4,"duplicateRate":0.6,"latencyMs":300}'
```

## Testes

| Camada | O que cobre | Como roda |
|---|---|---|
| Domínio | Transições do pedido, idempotência das operações, backoff | `OrderTest`, `RetryPolicyTest`, sem Spring |
| Aplicação | O fluxo inteiro com a rede falhando de propósito: ack perdido, timeout, DLQ, lease expirado | `OrderFlowTest`, com adapters em memória, em milissegundos |
| Simulação | 1.000 caos diferentes, com zero pedidos perdidos ou duplicados em todos | `ExperimentTest`, com relógio virtual |
| Arquitetura | Domínio sem framework, casos de uso sem detalhes técnicos, adapters independentes | `ArchitectureTest` (ArchUnit) |
| Integração | HTTP, transações, SQL, restrições do banco e 8 requisições simultâneas com a mesma chave | `OrderFlowIT`, com Postgres real via Testcontainers |
| Painel | Cliente da API (Idempotency-Key, Problem Details) e formatação | Vitest |

```bash
cd api && mvn verify          # unitários + integração (precisa de Docker)
cd web && npm ci && npm test  # painel
```

## Stack

**API:** Java 21, Spring Boot 3.5, Spring JDBC, Flyway, PostgreSQL 17, Micrometer/Prometheus, JUnit 5, ArchUnit, Testcontainers.
**Painel:** Next.js 16 (exportação estática), React 19, TypeScript estrito, CSS sem framework, Vitest.
**Infra:** Docker, GitHub Actions, Vercel (painel e API em contêiner), Neon. Alternativa em VPS com Caddy em `infra/vps`.

## Deploy

A Vercel publica dois projetos deste repositório: o painel (`web/`) e a API (`api/`, com `Dockerfile.vercel`). O Postgres fica no Neon. O servidor dorme sem visitas, e o painel avisa enquanto o Spring inicia ([ADR 0008](docs/adr/0008-vercel-e-neon-com-servidor-que-dorme.md)). Passo a passo: [docs/deploy.md](docs/deploy.md).

## O que ficou de fora, de propósito

- **Várias instâncias da API.** O relay já suporta (é para isso que serve o `SKIP LOCKED`), mas o SSE e o caos vivem em memória. O caminho está descrito no [ADR 0005](docs/adr/0005-erp-simulado-no-mesmo-processo.md).
- **Autenticação.** A demo é pública por definição. Num sistema real, a criação de pedidos exigiria um token do cliente B2B.
- **Um ERP de verdade.** O adapter `ErpGateway` é o ponto de troca: um cliente HTTP ou de fila implementa a mesma porta.

## Licença

[MIT](LICENSE). Feito por [João Paulo Oliveira](https://www.jopes.com.br).
