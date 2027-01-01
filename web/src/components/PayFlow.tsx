"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createApi, newIdempotencyKey, type Api } from "@/lib/api";
import { catalog } from "@/lib/catalog";
import { API_URL } from "@/lib/config";
import { brl } from "@/lib/format";
import { breakages, scenesOf, verdict } from "@/lib/journey";
import { settled, stepsOf } from "@/lib/proof";
import { addCall, recordingFetch, type HttpCall } from "@/lib/recorder";
import type { Disaster, Journey, Order, OrderEvidence, PaymentTrace } from "@/lib/types";
import { FlowTrack } from "./FlowTrack";
import { CheckIcon } from "./icons";
import { Proof } from "./Proof";
import { QrCode } from "./QrCode";

const ITEMS = [
  { ...catalog[0]!, quantity: 2 },
  { ...catalog[1]!, quantity: 1 },
];
const CENTS = ITEMS.reduce((sum, item) => sum + item.quantity * item.unitPriceCents, 0);
const POLL_MS = 1_000;
const GIVE_UP_MS = 5 * 60_000;
/** De quanto em quanto tempo a tela pergunta ao servidor o que já aconteceu com o pedido real. */
const PROOF_MS = 700;
const PROOF_GIVE_UP_MS = 60_000;
/** Quanto a tela verde fica no ar. Igual à animação `.paid-flash`. */
const FLASH_MS = 2_200;

type Shop = "naive" | "safe";

interface Run {
  shop: Shop;
  trace: PaymentTrace;
  /** Quantas cenas já começaram. */
  shown: number;
  /** Até qual cena o tempo de exibição já passou. */
  rested: number;
}

export function PayFlow({ api, awake }: { api: Api; awake: boolean }) {
  const [disaster, setDisaster] = useState<Disaster>("CRASH");
  const [run, setRun] = useState<Run | null>(null);
  const [qr, setQr] = useState<Order | null>(null);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState(false);
  /** O pedido de verdade e o que o servidor gravou sobre ele. */
  const [realId, setRealId] = useState<string | null>(null);
  const [evidence, setEvidence] = useState<OrderEvidence | null>(null);
  const [calls, setCalls] = useState<HttpCall[]>([]);
  const [proving, setProving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const traces = useRef(new Map<Disaster, PaymentTrace>());
  const log = useRef<HTMLOListElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // só as chamadas do pedido da pessoa são anotadas; as do resto da página não interessam aqui
  const recorded = useMemo(
    () => createApi(API_URL, recordingFetch((call) => setCalls((all) => addCall(all, call)))),
    [],
  );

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

  // a loja comum é simulada; o meu sistema é o pedido real, contado pelo que o servidor gravou
  const ended = run?.shop === "naive" || settled(evidence);
  const journey: Journey | null = !run
    ? null
    : run.shop === "naive"
      ? run.trace.naive
      : { copies: ended ? (evidence?.proof.erp.orders ?? 0) : 0, steps: stepsOf(evidence) };
  const scenes = journey ? scenesOf(journey, CENTS) : [];
  const running = run !== null && (run.shown <= scenes.length || !ended);
  const done = run !== null && !running;
  const waiting = run?.shop === "safe" && running && run.rested >= run.shown && run.shown === scenes.length;

  // conta o tempo da cena que está na tela
  const shown = run?.shown ?? 0;
  const sceneMs = scenes[shown - 1]?.ms ?? 0;
  useEffect(() => {
    if (shown === 0 || !running) return;
    // Toca passo a passo mesmo com "reduzir movimento": o caminho andando é o conteúdo, e só começa
    // porque a pessoa pagou. Nesse modo o CSS tira o que é enfeite (tremor, giro, tela cheia abrindo).
    const timer = setTimeout(() => setRun((r) => r && { ...r, rested: shown }), sceneMs);
    return () => clearTimeout(timer);
  }, [run?.shop, shown, sceneMs, running]);

  // passa para a próxima quando ela existe; no pedido real, pode ser preciso esperar o servidor
  const canAdvance = run !== null && running && run.rested >= run.shown && (run.shown < scenes.length || ended);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a cena avança quando o servidor responde
    if (canAdvance) setRun((r) => r && { ...r, shown: r.shown + 1 });
  }, [canAdvance, shown]);

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [run?.shown, waiting]);

  const start = useCallback(
    async (shop: Shop) => {
      setError(null);
      try {
        const trace = await load(disaster);
        setRun({ shop, trace, shown: 1, rested: 0 });
        card.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    },
    [disaster, load],
  );

  const place = useCallback(
    () => recorded.placeOrder({ customerName: "Visitante da demonstração", items: ITEMS }, newIdempotencyKey()).then((p) => p.order),
    [recorded],
  );

  const forget = useCallback(() => {
    setRealId(null);
    setEvidence(null);
    setCalls([]);
    setProving(false);
  }, []);

  function payHere() {
    forget();
    void start("naive");
  }

  /** O mesmo pagamento, com a mesma falha, na API de verdade. */
  async function payForReal() {
    void start("safe");
    if (realId) return; // pagou pelo celular: o pedido real já existe
    try {
      const order = await place();
      await recorded.pay(order.id, disaster);
      setRealId(order.id);
    } catch (e) {
      setRun(null);
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  const refresh = useCallback(async () => {
    if (realId) setEvidence(await recorded.proof(realId));
  }, [realId, recorded]);

  // acompanha o pedido real até o fim
  const following = realId !== null && !settled(evidence) ? realId : null;
  useEffect(() => {
    if (!following) return;
    const started = Date.now();
    let timer: ReturnType<typeof setTimeout>;
    let live = true;
    const ask = async () => {
      const next = await recorded.proof(following).catch(() => null);
      if (!live) return;
      if (next) setEvidence(next);
      if (next && settled(next)) return;
      if (Date.now() - started > PROOF_GIVE_UP_MS) {
        forget();
        setRun(null);
        setError("O servidor demorou demais para entregar este pedido. Tente pagar de novo.");
        return;
      }
      timer = setTimeout(ask, PROOF_MS);
    };
    void ask();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [following, forget, recorded]);

  async function payWithPhone() {
    setBusy(true);
    setError(null);
    setRun(null);
    forget();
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
          setRealId(next.id);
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

  function toggle(kind: Disaster) {
    setDisaster((current) => (current === kind ? "NONE" : kind));
    setRun(null);
    forget();
  }

  const past = scenes.slice(0, run?.shown ?? 0);
  const breakage = breakages.find((b) => b.id === disaster) ?? null;
  const copies = journey?.copies ?? 0;
  const result = done ? verdict(copies, CENTS) : null;
  const next = done && run.shop === "naive";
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
          {run?.shop === "safe" ? "Meu sistema, de verdade" : "Loja comum, simulada"}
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
            {waiting && <li className="waiting">{shown > 1 ? "Aqui é de verdade: esperando o servidor…" : "Falando com o servidor…"}</li>}
          </ol>
        )}

        <div className="actions">
          {next ? (
            <button type="button" className="cta" onClick={() => void payForReal()}>
              Repetir no meu sistema
            </button>
          ) : finished ? (
            <>
              <button
                type="button"
                className="cta"
                aria-expanded={proving}
                aria-controls="provas"
                onClick={() => setProving((open) => !open)}
              >
                {proving ? "Fechar as provas" : "Como sei que isso é verdade?"}
              </button>
              <button type="button" className="cta quiet" onClick={payHere}>
                Pagar de novo
              </button>
            </>
          ) : (
            <>
              <button type="button" className="cta" onClick={payHere} disabled={!awake || running || flash}>
                {running ? "Acompanhe o caminho" : `Pagar ${brl(CENTS)}`}
              </button>
              <button
                type="button"
                className="cta quiet other-device"
                onClick={() => void payWithPhone()}
                disabled={!awake || busy || running || flash}
              >
                {busy ? "Gerando…" : "Pagar com o celular"}
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <p className="feedback" role="alert" data-tone="fail">
          {error}
        </p>
      )}

      {proving && finished && evidence && (
        <Proof api={recorded} evidence={evidence} calls={calls} onRefresh={refresh} />
      )}

      <p className="fineprint">
        PIX de mentira, sem dinheiro de verdade. A loja comum é simulada.{" "}
        {evidence?.proof.erp.number
          ? `O meu sistema entregou o seu pedido real no estoque com o nº ${evidence.proof.erp.number}.`
          : "No meu sistema, o pedido passa pela API e pelo banco de dados."}
      </p>

      <dialog ref={dialog} className="qr-dialog" aria-label="Pagar com o celular" onClose={() => setQr(null)}>
        {qr && (
          <>
            <QrCode value={`${window.location.origin}/pagar?p=${qr.id}&f=${disaster}`} label="QR Code que abre o banco de faz de conta" />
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
