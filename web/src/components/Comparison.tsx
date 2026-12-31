"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Api } from "@/lib/api";
import { copiesOn, fateOf, randomSeed, seedFromQuery, tally, type Side } from "@/lib/experiment";
import { brl } from "@/lib/format";
import type { Experiment, OrderRun } from "@/lib/types";

const ORDERS = 40;
const REVEAL_MS = 70;
const FIRST_SEED = 2026;

const sides: { id: Side; title: string; subtitle: string }[] = [
  { id: "naive", title: "Loja comum", subtitle: "Confia que nada vai falhar" },
  { id: "safe", title: "Com o meu sistema", subtitle: "Anota antes de agir e reconhece repetições" },
];

/** A API descreve as falhas em termos técnicos; aqui elas viram situações. */
const plainFault: Record<string, string> = {
  "webhook repetido": "o banco avisou duas vezes",
  "processo caiu": "o sistema da loja travou",
  "mensagem perdida": "o pedido não chegou ao estoque",
  "resposta perdida": "a internet caiu depois da entrega",
  "entrega em dobro": "a rede entregou o pedido em dobro",
};

const fateLabel = { ok: "chegou uma vez", lost: "nunca chegou", duplicated: "duplicado" } as const;

interface Props {
  api: Api;
  /** A API já respondeu alguma vez nesta visita. */
  awake: boolean;
}

export function Comparison({ api, awake }: Props) {
  const [result, setResult] = useState<Experiment | null>(null);
  const [shown, setShown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const section = useRef<HTMLElement>(null);
  const autoRan = useRef(false);

  const run = useCallback(
    async (seed: number, shareable: boolean) => {
      setBusy(true);
      setError(null);
      setSelected(null);
      try {
        const next = await api.experiment(seed, ORDERS);
        const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        setResult(next);
        setShown(still ? next.runs.length : 0);
        if (shareable) window.history.replaceState(null, "", `?caos=${next.seed}`);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(false);
      }
    },
    [api],
  );

  // roda sozinha na primeira vez que aparece na tela
  useEffect(() => {
    if (!awake || !section.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting || autoRan.current) return;
        autoRan.current = true;
        void run(seedFromQuery(window.location.search) ?? FIRST_SEED, false);
      },
      { threshold: 0.35 },
    );
    observer.observe(section.current);
    return () => observer.disconnect();
  }, [awake, run]);

  const total = result?.runs.length ?? 0;
  const running = result !== null && shown < total;

  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(() => setShown((n) => n + 1), REVEAL_MS);
    return () => clearTimeout(timer);
  }, [running, shown]);

  function start() {
    autoRan.current = true;
    void run(randomSeed(), true);
  }

  const revealed = result?.runs.slice(0, shown) ?? [];
  const done = result !== null && !running;
  const open = done ? result.runs.find((r) => r.number === selected) : undefined;
  const label = busy ? (awake ? "Rodando…" : "Esperando o servidor acordar…") : result ? "Sortear de novo" : "Sortear problemas";

  return (
    <section className="compare" ref={section} aria-labelledby="compare-title">
      <div className="compare-head">
        <div>
          <h2 id="compare-title">E com {ORDERS} clientes ao mesmo tempo?</h2>
          <p className="muted">
            Cada quadrado é alguém que pagou. Sorteamos os problemas, iguais para os dois lados e exagerados de propósito.
          </p>
        </div>
        <button type="button" className="primary chaos-button" onClick={start} disabled={busy || running}>
          {label}
        </button>
      </div>

      {error && (
        <p className="feedback" role="alert" data-tone="fail">
          {error}
        </p>
      )}

      <div className="versus">
        {sides.map((side) => (
          <SideBoard
            key={side.id}
            {...side}
            runs={result?.runs ?? []}
            revealed={revealed}
            started={result !== null}
            done={done}
            selected={selected}
            onSelect={(n) => setSelected((current) => (current === n ? null : n))}
          />
        ))}
      </div>

      <ul className="legend" aria-label="Legenda">
        <li data-fate="ok">chegou uma vez</li>
        <li data-fate="duplicated">
          <b>2×</b> chegou repetido
        </li>
        <li data-fate="lost">
          <b>–</b> pago e nunca chegou
        </li>
      </ul>

      {done && (
        <div className="verdict" role="status">
          <p>
            De {brl(result.paidCents)} pagos, a loja comum errou{" "}
            <strong data-tone="fail">{brl(result.naive.lostCents + result.naive.duplicatedCents)}</strong>. O meu sistema
            errou{" "}
            <strong data-tone={result.safe.correct === result.orders ? "ok" : "fail"}>
              {brl(result.safe.lostCents + result.safe.duplicatedCents)}
            </strong>
            , descartando {count(result.duplicatesDiscarded, "entrega repetida", "entregas repetidas")}
            {result.reprocessed > 0 &&
              ` e reprocessando ${count(result.reprocessed, "mensagem", "mensagens")} da fila de mortas`}
            .
          </p>
          <p className="muted">
            O preço é tempo: o último pedido levou {result.settledSeconds} s simulados para chegar, por causa das novas
            tentativas.{" "}
            <a href={`?caos=${result.seed}`}>Link que repete este sorteio, o nº {result.seed}</a>.
          </p>
        </div>
      )}

      {done && !open && <p className="muted">Clique em um quadrado para ver o que aconteceu com aquele cliente.</p>}
      {open && <RunDetail run={open} />}
    </section>
  );
}

interface BoardProps {
  id: Side;
  title: string;
  subtitle: string;
  runs: OrderRun[];
  revealed: OrderRun[];
  started: boolean;
  done: boolean;
  selected: number | null;
  onSelect: (order: number) => void;
}

function SideBoard({ id, title, subtitle, runs, revealed, started, done, selected, onSelect }: BoardProps) {
  const score = tally(revealed, id);
  const wrong = score.lostCents + score.duplicatedCents;
  const cells = started ? runs : Array.from({ length: ORDERS }, () => null);

  return (
    <article className="side" data-side={id} aria-label={title}>
      <h3>{title}</h3>
      <p className="muted">{subtitle}</p>
      <p className="side-money" data-tone={!started ? "neutral" : wrong > 0 ? "fail" : "ok"}>
        {brl(wrong)}
      </p>
      <p className="side-caption">em pedidos perdidos ou duplicados</p>
      <div className="cells">
        {cells.map((run, index) => {
          if (run === null || index >= revealed.length) {
            return <span key={index} className="cell" aria-hidden="true" />;
          }
          const copies = copiesOn(id, run);
          const fate = fateOf(copies);
          return (
            <button
              key={index}
              type="button"
              className="cell"
              data-fate={fate}
              aria-pressed={selected === run.number}
              aria-label={`Pedido ${run.number}: ${fateLabel[fate]}${fate === "duplicated" ? `, ${copies} vezes no ERP` : ""}`}
              disabled={!done}
              onClick={() => onSelect(run.number)}
            >
              {fate === "duplicated" ? `${copies}×` : fate === "lost" ? "–" : ""}
            </button>
          );
        })}
      </div>
      <dl className="side-score">
        <div>
          <dt>Certos</dt>
          <dd>{score.correct}</dd>
        </div>
        <div>
          <dt>Perdidos</dt>
          <dd data-tone={score.lost > 0 ? "fail" : undefined}>{score.lost}</dd>
        </div>
        <div>
          <dt>Duplicados</dt>
          <dd data-tone={score.duplicated > 0 ? "warn" : undefined}>{score.duplicated}</dd>
        </div>
      </dl>
    </article>
  );
}

function RunDetail({ run }: { run: OrderRun }) {
  return (
    <div className="run-detail">
      <p>
        <strong>
          Pedido {run.number}, {run.customer}, {brl(run.cents)}
        </strong>
        <span className="muted">{run.faults.length > 0 ? `O que deu errado: ${run.faults.map((f) => plainFault[f] ?? f).join(" e ")}` : "Nada deu errado de início"}</span>
      </p>
      <div className="versus">
        {sides.map((side) => (
          <div key={side.id}>
            <h4>{side.title}</h4>
            <ol>
              {(side.id === "naive" ? run.naiveLog : run.safeLog).map((line, index) => (
                <li key={index}>{line}</li>
              ))}
            </ol>
          </div>
        ))}
      </div>
    </div>
  );
}

function count(n: number, singular: string, plural: string): string {
  return `${n} ${n === 1 ? singular : plural}`;
}
