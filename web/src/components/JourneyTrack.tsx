"use client";

import { useEffect, useState } from "react";
import { describeStep, stepView, verdict, type Token } from "@/lib/journey";
import { brl } from "@/lib/format";
import type { Journey } from "@/lib/types";
import { BankIcon, BellIcon, BoxIcon, CheckIcon, ShopIcon, StockIcon } from "./icons";

const tokenIcon: Record<Token, () => React.ReactElement> = { bell: BellIcon, box: BoxIcon, check: CheckIcon };

interface Props {
  title: string;
  /** De quem é este pagamento: do visitante ou do exemplo. */
  note: string;
  journey: Journey | null;
  cents: number;
}

/** Toca uma jornada passo a passo. Para recomeçar, monte de novo com outra `key`. */
export function JourneyTrack({ title, note, journey, cents }: Props) {
  const [index, setIndex] = useState(-1);
  const total = journey?.steps.length ?? 0;
  const done = journey !== null && index >= total;

  useEffect(() => {
    if (!journey || index >= total) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const wait = index < 0 ? 350 : stepView[journey.steps[index]!.type].ms;
    const timer = setTimeout(() => setIndex(still ? total : index + 1), still ? 0 : wait);
    return () => clearTimeout(timer);
  }, [journey, index, total]);

  const past = journey?.steps.slice(0, Math.max(0, index + 1)) ?? [];
  const step = journey && index >= 0 && index < total ? journey.steps[index]! : null;
  const view = step ? stepView[step.type] : null;
  const has = (type: string) => past.some((s) => s.type === type);
  const boxes = past.filter((s) => s.type === "STOCK_CREATED").length;
  const saved = has("SAVED");
  const down = step?.type === "CRASH";
  const TokenIcon = view?.token ? tokenIcon[view.token] : null;
  const result = done ? verdict(journey.copies, cents) : null;

  const stations = [
    { name: "Banco", Icon: BankIcon },
    { name: "Loja", Icon: ShopIcon },
    { name: "Estoque", Icon: StockIcon },
  ];

  return (
    <article className="journey" data-result={result?.tone} aria-label={title}>
      <h2>
        {title}
        {note && <small>{note}</small>}
      </h2>
      <div className="route">
        <span className="route-line" aria-hidden="true" />
        {stations.map(({ name, Icon }, i) => (
          <div
            key={name}
            className="stop"
            data-active={view && view.at === i && view.from === undefined ? view.tone : undefined}
            data-down={i === 1 && down ? "" : undefined}
          >
            <span className="stop-icon">
              <Icon />
            </span>
            <span className="stop-name">{name}</span>
            {i === 0 && step?.type === "PAID" && <span className="stop-money">{brl(cents)}</span>}
            {i === 1 && saved && <span className="stop-note">anotado</span>}
          </div>
        ))}
        {view?.token && TokenIcon && (
          <span
            key={index}
            className="token"
            data-tone={view.tone}
            data-lost={view.lost ? "" : undefined}
            aria-hidden="true"
            style={{ "--from": view.from, "--to": view.at, "--ms": `${view.ms}ms` } as React.CSSProperties}
          >
            <TokenIcon />
          </span>
        )}
        <div className="pile" role="img" aria-label={`${boxes} ${boxes === 1 ? "caixa separada" : "caixas separadas"}`}>
          {Array.from({ length: boxes }, (_, i) => (
            <span key={i} data-extra={i > 0 ? "" : undefined}>
              <BoxIcon />
            </span>
          ))}
          {done && journey.copies === 0 && <em>vazio</em>}
        </div>
      </div>
      {result ? (
        <p className="journey-result" data-tone={result.tone}>
          <strong>{result.title}</strong>
          <span>{result.detail}</span>
        </p>
      ) : (
        <p className="journey-caption" data-tone={view?.tone}>
          {step ? describeStep(step, cents) : "Esperando um pagamento."}
        </p>
      )}
      {done && (
        <details className="journey-log">
          <summary>Ver os {total} passos</summary>
          <ol>
            {journey.steps.map((s, i) => (
              <li key={i} data-tone={stepView[s.type].tone}>
                {describeStep(s, cents)}
              </li>
            ))}
          </ol>
        </details>
      )}
    </article>
  );
}
