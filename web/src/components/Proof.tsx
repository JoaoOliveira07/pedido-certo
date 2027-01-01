"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import type { Api } from "@/lib/api";
import { codeOf, ordinaryShop, thousandDraws, type CodeLink } from "@/lib/code-links";
import { API_URL, REPO_URL } from "@/lib/config";
import { preciseClock, shortId } from "@/lib/format";
import { breakages } from "@/lib/journey";
import { logOf } from "@/lib/proof";
import { curlOf, pretty, type HttpCall } from "@/lib/recorder";
import type { OrderEvidence } from "@/lib/types";

const ATTACKS = 10;

const tabs = [
  { id: "recibo", label: "Recibo" },
  { id: "http", label: "Chamadas HTTP" },
  { id: "log", label: "Log do pedido" },
  { id: "ataque", label: "Tente quebrar" },
] as const;
type Tab = (typeof tabs)[number]["id"];

const source = ({ path, line }: CodeLink) => `${REPO_URL}/blob/main/${path}#L${line}`;

interface Props {
  api: Api;
  evidence: OrderEvidence;
  calls: HttpCall[];
  onRefresh: () => Promise<void>;
}

/** O que dá para conferir sobre o pedido que a pessoa acabou de pagar. Nada aqui é simulado pela página. */
export function Proof({ api, evidence, calls, onRefresh }: Props) {
  const [tab, setTab] = useState<Tab>("recibo");
  const list = useRef<HTMLDivElement>(null);

  function move(event: KeyboardEvent) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const index = (tabs.findIndex((t) => t.id === tab) + step + tabs.length) % tabs.length;
    setTab(tabs[index]!.id);
    list.current?.querySelectorAll<HTMLButtonElement>("button")[index]?.focus();
  }

  return (
    <section className="proof" id="provas" aria-label="Provas do seu pedido">
      <div className="proof-tabs" role="tablist" aria-label="Provas" ref={list} onKeyDown={move}>
        {tabs.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`aba-${id}`}
            aria-selected={tab === id}
            aria-controls="aba-conteudo"
            tabIndex={tab === id ? 0 : -1}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="proof-body" role="tabpanel" id="aba-conteudo" aria-labelledby={`aba-${tab}`}>
        {tab === "recibo" && <Receipt evidence={evidence} />}
        {tab === "http" && <Calls calls={calls} />}
        {tab === "log" && <Log evidence={evidence} />}
        {tab === "ataque" && <Attack api={api} evidence={evidence} onRefresh={onRefresh} />}
      </div>

      <div className="proof-notes">
        <p>
          <strong>E fora desta tela?</strong> A cada mudança no código, um teste sorteia falhas para 1.000 grupos de 40
          pedidos e exige zero perdido e zero repetido. <a href={source(thousandDraws)}>Ver o teste</a> ou{" "}
          <a href={`${REPO_URL}/actions/workflows/ci.yml?query=branch%3Amain`}>as execuções</a>.
        </p>
        <p>
          <strong>Onde isso para de valer?</strong> Se o estoque não reconhecer um pedido repetido, a caixa pode sair
          duas vezes. Aqui o banco e o estoque também são meus, e a loja comum é{" "}
          <a href={source(ordinaryShop)}>uma simulação que você pode ler</a>.
        </p>
      </div>
    </section>
  );
}

function Receipt({ evidence: { order, timeline, proof } }: { evidence: OrderEvidence }) {
  const paid = timeline.find((e) => e.kind === "PAGAMENTO_CONFIRMADO");
  const refused = timeline.filter((e) => e.kind === "WEBHOOK_REPETIDO").length;
  const fault = breakages.find((b) => b.id === proof.fault?.kind);
  return (
    <>
      <dl className="receipt">
        <div>
          <dt>Pedido</dt>
          <dd>{shortId(order.id)}</dd>
        </div>
        {paid && (
          <div>
            <dt>PIX confirmado</dt>
            <dd>{preciseClock(paid.at)}</dd>
          </div>
        )}
        {fault && (
          <div>
            <dt>Falha que você escolheu</dt>
            <dd>{fault.label}</dd>
          </div>
        )}
        <div>
          <dt>Avisos repetidos recusados</dt>
          <dd>{refused}</dd>
        </div>
        <div>
          <dt>Tentativas de entrega</dt>
          <dd>{proof.message?.attempts ?? 0}</dd>
        </div>
        {proof.message?.deliveredAt && (
          <div>
            <dt>Estoque confirmou</dt>
            <dd>{preciseClock(proof.message.deliveredAt)}</dd>
          </div>
        )}
        <div>
          <dt>Número no estoque</dt>
          <dd>{proof.erp.number ?? "sem número"}</dd>
        </div>
      </dl>
      <p className="proof-lead">Quantas caixas o estoque separou? A pergunta feita ao banco e a resposta:</p>
      <pre className="code" tabIndex={0}>
        {proof.erp.sql}
        {"\n"}
        <strong>→ {proof.erp.orders}</strong>
      </pre>
    </>
  );
}

function Calls({ calls }: { calls: HttpCall[] }) {
  return (
    <>
      <p className="proof-lead">O que o seu navegador enviou e recebeu. Confira na aba Rede do navegador (F12).</p>
      <ul className="calls">
        {calls.map((call) => (
          <li key={call.id}>
            <details>
              <summary>
                <b>{call.method}</b>
                <span className="call-path">{call.url.replace(API_URL, "")}</span>
                {call.times > 1 && <span className="call-times">{call.times} vezes</span>}
                <span data-tone={call.status >= 200 && call.status < 300 ? "ok" : "fail"}>{call.status || "sem resposta"}</span>
                <span className="call-ms">{call.ms} ms</span>
              </summary>
              <pre className="code" tabIndex={0}>
                {curlOf(call)}
              </pre>
              <pre className="code" tabIndex={0}>
                {Object.entries(call.responseHeaders).map(([name, value]) => `${name}: ${value}\n`)}
                {"\n"}
                {pretty(call.responseBody)}
              </pre>
            </details>
          </li>
        ))}
      </ul>
    </>
  );
}

function Log({ evidence }: { evidence: OrderEvidence }) {
  return (
    <>
      <p className="proof-lead">O que o servidor gravou no banco, na ordem. Cada linha abre o trecho de código responsável.</p>
      <ol className="server-log" tabIndex={0}>
        {logOf(evidence).map((line, i) => {
          const code = codeOf[line.kind];
          return (
            <li key={i}>
              <time dateTime={line.at}>{preciseClock(line.at)}</time>
              <b>{line.kind}</b>
              <span>
                {line.detail}{" "}
                {code && (
                  <a href={source(code)} aria-label={`Ver o código de ${line.kind}`}>
                    ver código
                  </a>
                )}
              </span>
            </li>
          );
        })}
      </ol>
    </>
  );
}

function Attack({ api, evidence, onRefresh }: Omit<Props, "calls">) {
  const [state, setState] = useState<"idle" | "sending" | "done" | "failed">("idle");
  const [outcomes, setOutcomes] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const { order, proof } = evidence;
  const command = [
    `for i in $(seq ${ATTACKS}); do`,
    `  curl -s -X POST '${API_URL}/api/demo/orders/${order.id}/pay?fault=NONE'; echo`,
    "done",
    `curl -s '${API_URL}/api/orders/${order.id}/proof'`,
  ].join("\n");

  async function attack() {
    setState("sending");
    try {
      const replies = await Promise.all(Array.from({ length: ATTACKS }, () => api.pay(order.id, "NONE")));
      await onRefresh();
      setOutcomes(replies.flatMap((reply) => reply.outcomes));
      setState("done");
    } catch {
      setState("failed");
    }
  }

  const ignored = outcomes.filter((outcome) => outcome === "DUPLICATE_IGNORED").length;
  return (
    <>
      <p className="proof-lead">Cobre este mesmo PIX mais {ATTACKS} vezes, tudo ao mesmo tempo, e veja se sai outra caixa.</p>
      <button type="button" className="cta quiet attack" disabled={state === "sending"} onClick={() => void attack()}>
        {state === "sending" ? "Enviando…" : `Enviar o mesmo pagamento ${ATTACKS} vezes`}
      </button>
      <div role="status">
        {state === "done" && (
          <p className="attack-result" data-tone={proof.erp.orders === 1 ? "ok" : "fail"}>
            {ignored} de {outcomes.length} recusados por serem repetidos. Caixas no estoque: {proof.erp.orders}.
          </p>
        )}
        {state === "failed" && (
          <p className="attack-result" data-tone="fail">
            O servidor não respondeu a todos. Tente de novo.
          </p>
        )}
      </div>
      <p className="proof-lead">Ou ataque pelo seu terminal, sem passar por esta página:</p>
      <pre className="code" tabIndex={0}>
        {command}
      </pre>
      <button
        type="button"
        className="copy"
        onClick={() =>
          void navigator.clipboard
            .writeText(command)
            .then(() => setCopied(true))
            .catch(() => undefined)
        }
      >
        {copied ? "Copiado" : "Copiar o comando"}
      </button>
    </>
  );
}
