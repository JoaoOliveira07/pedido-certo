"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError } from "@/lib/api";
import { api } from "@/lib/config";
import { brl } from "@/lib/format";
import type { Disaster, Order } from "@/lib/types";
import { CheckIcon } from "./icons";

type Screen =
  | { name: "loading" }
  | { name: "missing" }
  | { name: "confirm"; order: Order }
  | { name: "paid"; order: Order; now: boolean };

const faults: readonly string[] = ["NONE", "REPEATED_NOTICE", "LOST_REPLY", "CRASH", "EVERYTHING"] satisfies Disaster[];

/** A falha escolhida no computador vem no QR Code, para acontecer com este mesmo pedido. */
function faultFromUrl(): Disaster | undefined {
  const value = new URLSearchParams(window.location.search).get("f");
  return value && faults.includes(value) ? (value as Disaster) : undefined;
}

/** O "app do banco" que o celular abre pelo QR Code. Não pede nenhum dado e diz o tempo todo que é de mentira. */
export function FakeBank() {
  const [screen, setScreen] = useState<Screen>({ name: "loading" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const id = new URLSearchParams(window.location.search).get("p");
    if (!id) {
      setScreen({ name: "missing" });
      return;
    }
    try {
      const order = await api.getOrder(id);
      setScreen(
        order.status === "AGUARDANDO_PAGAMENTO" ? { name: "confirm", order } : { name: "paid", order, now: false },
      );
      setError(null);
    } catch (e) {
      if (e instanceof ApiError && e.status >= 400 && e.status < 500) setScreen({ name: "missing" });
      else setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  async function pay(order: Order) {
    setBusy(true);
    setError(null);
    try {
      await api.pay(order.id, faultFromUrl());
      setScreen({ name: "paid", order, now: true });
      navigator.vibrate?.(60);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="bank" data-paid={screen.name === "paid" ? "" : undefined}>
      <header>
        <strong>Banco Faz de Conta</strong>
        <span>Simulação: nenhum dinheiro sai da sua conta</span>
      </header>

      {screen.name === "loading" && <p className="bank-note">{error ? "" : "Abrindo a cobrança…"}</p>}

      {screen.name === "missing" && (
        <section>
          <h1>Cobrança não encontrada</h1>
          <p className="bank-note">Ela pode ter expirado. Gere outro PIX na página da demonstração.</p>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a className="cta" href="/">
            Abrir a demonstração
          </a>
        </section>
      )}

      {screen.name === "confirm" && (
        <section>
          <p className="bank-note">Você vai pagar, de mentira</p>
          <h1 className="bank-value">{brl(screen.order.totalCents)}</h1>
          <dl>
            <div>
              <dt>Para</dt>
              <dd>Loja da demonstração</dd>
            </div>
            {screen.order.items.map((item) => (
              <div key={item.sku}>
                <dt>{item.quantity} ×</dt>
                <dd>{item.description}</dd>
              </div>
            ))}
          </dl>
          <button type="button" className="cta" disabled={busy} onClick={() => void pay(screen.order)}>
            {busy ? "Pagando…" : "Pagar de mentira"}
          </button>
        </section>
      )}

      {screen.name === "paid" && (
        <section className="bank-done">
          <span className="bank-check">
            <CheckIcon />
          </span>
          <h1>{screen.now ? "PIX pago" : "Este PIX já foi pago"}</h1>
          <p className="bank-value">{brl(screen.order.totalCents)}</p>
          <p className="bank-note">
            {screen.now ? "Olhe para a tela do computador: o aviso já está a caminho das duas lojas." : "Gere outro na página da demonstração."}
          </p>
        </section>
      )}

      {error && (
        <div>
          <p className="feedback" role="alert" data-tone="fail">
            {error}
          </p>
          {screen.name === "loading" && (
            <button type="button" className="cta" onClick={() => void load()}>
              Tentar de novo
            </button>
          )}
        </div>
      )}
    </main>
  );
}
