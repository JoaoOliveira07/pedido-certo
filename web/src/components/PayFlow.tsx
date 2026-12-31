"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { newIdempotencyKey, type Api } from "@/lib/api";
import { catalog } from "@/lib/catalog";
import { brl } from "@/lib/format";
import { breakages, scenesOf, verdict } from "@/lib/journey";
import type { Disaster, Order, PaymentTrace } from "@/lib/types";
import { FlowTrack } from "./FlowTrack";
import { CheckIcon } from "./icons";
import { QrCode } from "./QrCode";

const ITEMS = [
  { ...catalog[0]!, quantity: 2 },
  { ...catalog[1]!, quantity: 1 },
];
const CENTS = ITEMS.reduce((sum, item) => sum + item.quantity * item.unitPriceCents, 0);
const POLL_MS = 1_000;
const GIVE_UP_MS = 5 * 60_000;
/** Quanto a tela verde fica no ar. Igual à animação `.paid-flash`. */
const FLASH_MS = 2_200;

type Shop = "naive" | "safe";

interface Run {
  shop: Shop;
  trace: PaymentTrace;
  /** Quantas cenas já começaram. */
  shown: number;
}

export function PayFlow({ api, awake }: { api: Api; awake: boolean }) {
  const [disaster, setDisaster] = useState<Disaster>("CRASH");
  const [run, setRun] = useState<Run | null>(null);
  const [qr, setQr] = useState<Order | null>(null);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState(false);
  const [real, setReal] = useState<Order | null>(null);
  const [error, setError] = useState<string | null>(null);
  const traces = useRef(new Map<Disaster, PaymentTrace>());
  const log = useRef<HTMLOListElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(
    async (kind: Disaster) => {
      const known = traces.current.get(kind);
      if (known) return known;
      const trace = await api.paymentTrace(kind);
      traces.current.set(kind, trace);
      return trace;
    },
    [api],
  );

  // busca todos os caminhos assim que o servidor acorda: qualquer clique em "Pagar" anda na hora
  useEffect(() => {
    if (!awake) return;
    for (const kind of ["NONE", ...breakages.map((b) => b.id)] as Disaster[]) load(kind).catch(() => undefined);
  }, [awake, load]);

  const scenes = run ? scenesOf(run.trace[run.shop], CENTS) : [];
  const running = run !== null && run.shown <= scenes.length;
  const done = run !== null && !running;

  useEffect(() => {
    if (!run || !running) return;
    // Toca passo a passo mesmo com "reduzir movimento": o caminho andando é o conteúdo, e só começa
    // porque a pessoa pagou. Nesse modo o CSS tira o que é enfeite (tremor, giro, tela cheia abrindo).
    const timer = setTimeout(
      () => setRun((r) => r && { ...r, shown: r.shown + 1 }),
      scenes[run.shown - 1]?.ms ?? 0,
    );
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `scenes` é derivado de `run`
  }, [run, running]);

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [run?.shown]);

  const start = useCallback(
    async (shop: Shop) => {
      setError(null);
      try {
        const trace = await load(disaster);
        setRun({ shop, trace, shown: 1 });
        card.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    },
    [disaster, load],
  );

  const place = useCallback(
    () => api.placeOrder({ customerName: "Visitante da demonstração", items: ITEMS }, newIdempotencyKey()).then((p) => p.order),
    [api],
  );

  function payHere() {
    setReal(null);
    void start("naive");
    // o mesmo pagamento segue pela API de verdade, sem segurar a tela
    void place()
      .then(async (order) => {
        await api.pay(order.id);
        setReal(order);
      })
      .catch(() => undefined);
  }

  async function payWithPhone() {
    setBusy(true);
    setError(null);
    setReal(null);
    try {
      setQr(await place());
      dialog.current?.showModal();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  // espera o celular pagar
  useEffect(() => {
    if (!qr) return;
    const started = Date.now();
    const timer = setInterval(async () => {
      if (document.hidden) return;
      try {
        const next = await api.getOrder(qr.id);
        if (next.status !== "AGUARDANDO_PAGAMENTO") {
          clearInterval(timer);
          dialog.current?.close();
          setReal(next);
          setRun(null);
          setFlash(true);
          flashTimer.current = setTimeout(() => {
            setFlash(false);
            void start("naive");
          }, FLASH_MS);
        } else if (Date.now() - started > GIVE_UP_MS) {
          dialog.current?.close();
          setQr(null);
        }
      } catch {
        // falha passageira: a próxima volta tenta de novo
      }
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [api, qr, start]);

  useEffect(
    () => () => {
      if (flashTimer.current) clearTimeout(flashTimer.current);
    },
    [],
  );

  // acompanha o pedido real até o ERP numerar
  const realId = real?.erpNumber === null ? real.id : null;
  useEffect(() => {
    if (!realId) return;
    let left = 30;
    const timer = setInterval(async () => {
      if (--left < 0) return clearInterval(timer);
      const next = await api.getOrder(realId).catch(() => null);
      if (next?.erpNumber) setReal(next);
    }, 2_000);
    return () => clearInterval(timer);
  }, [api, realId]);

  function toggle(kind: Disaster) {
    setDisaster((current) => (current === kind ? "NONE" : kind));
    setRun(null);
  }

  const past = scenes.slice(0, run?.shown ?? 0);
  const breakage = breakages.find((b) => b.id === disaster) ?? null;
  const copies = run ? run.trace[run.shop].copies : 0;
  const result = done ? verdict(copies, CENTS) : null;
  const next = done && run.shop === "naive" && disaster !== "NONE";
  const finished = done && run.shop === "safe";

  return (
    <div className="payflow" ref={card} data-result={result?.tone}>
      {flash && (
        <div className="paid-flash" role="status">
          <span className="paid-check">
            <CheckIcon />
          </span>
          <strong>PIX pago</strong>
          <span className="paid-value">{brl(CENTS)}</span>
        </div>
      )}

      <div className="payflow-top">
        <fieldset className="switches" disabled={running || flash}>
          <legend>Quebre algo</legend>
          {breakages.map((b) => (
            <button key={b.id} type="button" role="switch" aria-checked={disaster === b.id} onClick={() => toggle(b.id)}>
              <span className="knob" aria-hidden="true" />
              {b.label}
            </button>
          ))}
        </fieldset>
        <p className="shop-tag" data-shop={run?.shop ?? "naive"}>
          {run?.shop === "safe" ? "Com o meu sistema" : "Loja comum"}
        </p>
      </div>

      <FlowTrack
        key={run?.shop ?? "idle"}
        past={past}
        running={running}
        breakage={breakage}
        delivered={done ? copies : null}
      />

      <div className="payflow-bottom">
        {result ? (
          <div className="outcome" role="status" data-tone={result.tone}>
            <strong>{result.title}</strong>
            <span>{result.detail}</span>
            {finished && run.trace.naive.copies !== 1 && (
              <small>
                Na loja comum, a mesma falha custou {brl(Math.abs(run.trace.naive.copies - 1) * CENTS)}.
              </small>
            )}
          </div>
        ) : (
          <ol className="log" ref={log} aria-live="polite">
            {past.length === 0 ? (
              <li>{awake ? "Tudo parado. Falta você pagar." : "Esperando o servidor acordar…"}</li>
            ) : (
              past.map((scene, i) => (
                <li key={i} data-tone={scene.tone}>
                  {scene.text}
                </li>
              ))
            )}
          </ol>
        )}

        <div className="actions">
          {next ? (
            <button type="button" className="cta" onClick={() => void start("safe")}>
              Repetir no meu sistema
            </button>
          ) : (
            <button type="button" className="cta" onClick={payHere} disabled={!awake || running || flash}>
              {running ? "Acompanhe o caminho" : done ? "Pagar de novo" : `Pagar ${brl(CENTS)}`}
            </button>
          )}
          <button
            type="button"
            className="cta quiet other-device"
            onClick={() => void payWithPhone()}
            disabled={!awake || busy || running || flash}
          >
            {busy ? "Gerando…" : "Pagar com o celular"}
          </button>
        </div>
      </div>

      {error && (
        <p className="feedback" role="alert" data-tone="fail">
          {error}
        </p>
      )}

      <p className="fineprint">
        PIX de mentira, sem dinheiro de verdade. O caminho é simulado pelo código em Java.
        {real?.erpNumber && ` O seu pedido também passou pela API real: nº ${real.erpNumber}.`}
      </p>

      <dialog ref={dialog} className="qr-dialog" aria-label="Pagar com o celular" onClose={() => setQr(null)}>
        {qr && (
          <>
            <QrCode value={`${window.location.origin}/pagar?p=${qr.id}`} label="QR Code que abre o banco de faz de conta" />
            <p className="qr-value">{brl(qr.totalCents)}</p>
            <p>
              Aponte a <strong>câmera</strong> do celular, não o app do banco.
            </p>
            <button type="button" className="cta quiet" onClick={() => dialog.current?.close()}>
              Cancelar
            </button>
          </>
        )}
      </dialog>
    </div>
  );
}
