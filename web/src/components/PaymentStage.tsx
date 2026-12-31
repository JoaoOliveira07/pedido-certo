"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { newIdempotencyKey, type Api } from "@/lib/api";
import { catalog, randomCustomer } from "@/lib/catalog";
import { brl } from "@/lib/format";
import { disasters } from "@/lib/journey";
import type { Disaster, Order, PaymentTrace } from "@/lib/types";
import { CheckIcon } from "./icons";
import { JourneyTrack } from "./JourneyTrack";
import { QrCode } from "./QrCode";

const EXAMPLE_CENTS = 22_530;
const POLL_MS = 1_000;
/** Quanto a tela de "PIX pago" fica no ar antes de as lojas começarem. Igual à animação `.paid-flash`. */
const FLASH_MS = 2_600;
const GIVE_UP_MS = 5 * 60_000;

type Charge =
  | { state: "none" }
  | { state: "creating" }
  | { state: "waiting" | "expired" | "paid"; order: Order };

interface Flash {
  cents: number;
  here: boolean;
  x: number;
  y: number;
}

interface Playback {
  key: number;
  /** O visitante pagou, ou é só o exemplo? */
  mine: boolean;
  trace: PaymentTrace;
}

export function PaymentStage({ api, awake }: { api: Api; awake: boolean }) {
  const [disaster, setDisaster] = useState<Disaster>("CRASH");
  const [charge, setCharge] = useState<Charge>({ state: "none" });
  const [playback, setPlayback] = useState<Playback | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const [flash, setFlash] = useState<Flash | null>(null);
  const card = useRef<HTMLElement>(null);
  const tracks = useRef<HTMLDivElement>(null);
  const paidHere = useRef(false);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chosen = useRef<Disaster>("CRASH");
  const request = useRef(0);

  const play = useCallback(
    async (kind: Disaster, own: boolean) => {
      const mine = ++request.current;
      try {
        const trace = await api.paymentTrace(kind);
        if (mine !== request.current) return;
        setPlayback({ key: mine, mine: own, trace });
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    },
    [api],
  );

  // com o servidor acordado, a página já abre mostrando um exemplo
  useEffect(() => {
     
    if (awake) void play(chosen.current, false);
  }, [awake, play]);

  // primeiro a pessoa vê que pagou; as lojas só começam quando a tela verde sai
  const celebrate = useCallback(
    (cents: number) => {
      const box = card.current?.getBoundingClientRect();
      setFlash({
        cents,
        here: paidHere.current,
        x: box ? box.left + box.width / 2 : 0,
        y: box ? box.top + box.height / 2 : 0,
      });
      request.current++; // descarta um exemplo que ainda esteja carregando
      setPlayback(null);
      flashTimer.current = setTimeout(() => {
        setFlash(null);
        tracks.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
        void play(chosen.current, true);
      }, FLASH_MS);
    },
    [play],
  );

  useEffect(
    () => () => {
      if (flashTimer.current) clearTimeout(flashTimer.current);
    },
    [],
  );

  const order = "order" in charge ? charge.order : null;
  const orderId = order?.id;
  const delivered = order?.status === "INTEGRADO";
  const watching = charge.state === "waiting" || (charge.state === "paid" && !delivered);

  // o pagamento pode vir do celular, então a tela pergunta à API até o pedido mudar
  useEffect(() => {
    if (!watching || !orderId) return;
    const started = Date.now();
    const timer = setInterval(async () => {
      if (document.hidden) return;
      try {
        const next = await api.getOrder(orderId);
        if (next.status !== "AGUARDANDO_PAGAMENTO") {
          if (charge.state === "waiting") celebrate(next.totalCents);
          setCharge({ state: "paid", order: next });
        } else if (Date.now() - started > GIVE_UP_MS) {
          setCharge({ state: "expired", order: next });
        }
      } catch {
        // falha passageira: a próxima volta tenta de novo
      }
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [api, celebrate, charge.state, orderId, watching]);

  function choose(kind: Disaster) {
    chosen.current = kind;
    setDisaster(kind);
    void play(kind, charge.state === "paid");
  }

  async function generate() {
    paidHere.current = false;
    setCharge({ state: "creating" });
    setError(null);
    const first = Math.floor(Math.random() * catalog.length);
    const items = [0, 1].map((i) => ({ ...catalog[(first + i) % catalog.length]!, quantity: 1 + ((first + i) % 3) }));
    try {
      const placed = await api.placeOrder({ customerName: randomCustomer(), items }, newIdempotencyKey());
      setCharge({ state: "waiting", order: placed.order });
    } catch (e) {
      setCharge({ state: "none" });
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  async function payHere() {
    if (!orderId) return;
    setPaying(true);
    paidHere.current = true;
    try {
      await api.pay(orderId);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setPaying(false);
    }
  }

  const cents = order?.totalCents ?? EXAMPLE_CENTS;
  const note = !playback ? "" : playback.mine ? `seu pagamento de ${brl(cents)}` : "exemplo";
  const payUrl = orderId ? `${window.location.origin}/pagar?p=${orderId}` : null;

  return (
    <div className="stage-grid">
      {flash && (
        <div className="paid-flash" role="status" style={{ "--x": `${flash.x}px`, "--y": `${flash.y}px` } as React.CSSProperties}>
          <span className="paid-check">
            <CheckIcon />
          </span>
          <strong>PIX pago</strong>
          <span className="paid-value">{brl(flash.cents)}</span>
          <span className="paid-next">{flash.here ? "Agora veja" : "Chegou do seu celular. Agora veja"} o que cada loja faz com ele</span>
        </div>
      )}
      <fieldset className="fates">
        <legend>Escolha o que vai dar errado</legend>
        <div>
          {disasters.map((d) => (
            <button key={d.id} type="button" aria-pressed={disaster === d.id} onClick={() => choose(d.id)} disabled={!awake}>
              <strong>{d.title}</strong>
              <small>{d.detail}</small>
            </button>
          ))}
        </div>
      </fieldset>

      <section className="charge" ref={card} aria-label="Cobrança PIX de mentira" data-state={charge.state}>
        {!order && (
          <>
            <div className="charge-blank" aria-hidden="true" />
            <h2>Agora pague você</h2>
            <p className="other-device">Gere um PIX de mentira, aponte a câmera do celular e veja as duas lojas reagirem.</p>
            <p className="same-device">Gere um PIX de mentira, pague e veja as duas lojas reagirem.</p>
            <button type="button" className="cta" onClick={generate} disabled={!awake || charge.state === "creating"}>
              {!awake ? "Esperando o servidor…" : charge.state === "creating" ? "Gerando…" : "Gerar meu PIX"}
            </button>
          </>
        )}
        {order && payUrl && charge.state === "waiting" && (
          <>
            <div className="qr-frame other-device">
              <QrCode value={payUrl} label="QR Code que abre o banco de faz de conta" />
            </div>
            <p className="charge-value">{brl(order.totalCents)}</p>
            <p className="charge-help other-device">
              Aponte a <strong>câmera</strong> do celular, não o app do banco. Não existe dinheiro de verdade aqui.
            </p>
            <p className="charge-help same-device">PIX de mentira: não existe dinheiro de verdade aqui.</p>
            <p className="charge-wait" role="status">
              Esperando o pagamento
            </p>
            <button type="button" className="cta quiet" onClick={payHere} disabled={paying}>
              {paying ? "Pagando…" : "Pagar por aqui mesmo"}
            </button>
          </>
        )}
        {order && charge.state === "paid" && (
          <>
            <span className="charge-stamp">
              <CheckIcon />
            </span>
            <p className="charge-paid">PIX pago</p>
            <p className="charge-value">{brl(order.totalCents)}</p>
            <p className="charge-help">
              {delivered
                ? `Este pedido passou pela API de verdade, com Postgres, e chegou ao ERP como nº ${order.erpNumber}.`
                : "O seu pedido também está passando pela API de verdade…"}
            </p>
            <button type="button" className="cta" onClick={generate}>
              Gerar outro PIX
            </button>
          </>
        )}
        {order && charge.state === "expired" && (
          <>
            <h2>Este PIX expirou</h2>
            <p>Ninguém pagou em cinco minutos.</p>
            <button type="button" className="cta" onClick={generate}>
              Gerar outro PIX
            </button>
          </>
        )}
        {error && (
          <p className="feedback" role="alert" data-tone="fail">
            {error}
          </p>
        )}
      </section>

      <div className="journeys" ref={tracks}>
        <JourneyTrack key={`n${playback?.key ?? 0}`} title="Loja comum" note={note} journey={playback?.trace.naive ?? null} cents={cents} />
        <JourneyTrack key={`s${playback?.key ?? 0}`} title="Pedido Certo" note={note} journey={playback?.trace.safe ?? null} cents={cents} />
        <p className="journeys-foot">
          <button type="button" onClick={() => void play(chosen.current, playback?.mine ?? false)} disabled={!playback}>
            Ver de novo
          </button>
          <span>
            Cada passo vem do código em Java, em uma simulação com relógio acelerado. Não é um desenho pronto.
          </span>
        </p>
      </div>
    </div>
  );
}
