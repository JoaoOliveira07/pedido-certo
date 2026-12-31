"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Api } from "./api";
import type { Order, OrderStatus, Stats } from "./types";

export type Connection = "connecting" | "live" | "offline";

export interface Pulse {
  id: number;
  status: OrderStatus;
}

const LIST_SIZE = 12;
const REFRESH_DEBOUNCE_MS = 150;
const FALLBACK_POLL_MS = 15_000;
const WAKE_POLL_MS = 5_000;
/** Com pedido a caminho: o aviso por SSE pode sair de outra instância e não chegar aqui. */
const IN_TRANSIT_POLL_MS = 2_000;
const RECONNECT_MS = 5_000;

/**
 * Mantém pedidos e números atualizados. O servidor só avisa "o pedido X mudou" por SSE; o painel
 * agrupa os avisos de um instante e busca o estado de novo. Assim a fonte da verdade continua
 * sendo a API, e um aviso perdido não deixa a tela errada para sempre (há também um polling lento).
 */
export function useLiveDashboard(api: Api) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [connection, setConnection] = useState<Connection>("connecting");
  const [error, setError] = useState<string | null>(null);
  const [pulses, setPulses] = useState<Pulse[]>([]);
  const [revision, setRevision] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pulseId = useRef(0);
  const loading = useRef(false);
  const again = useRef(false);
  const warm = useRef(false);

  const refresh = useCallback(async () => {
    // uma busca por vez; um pedido que chega no meio dispara mais uma no fim
    if (loading.current) {
      again.current = true;
      return;
    }
    loading.current = true;
    try {
      do {
        again.current = false;
        // Com o servidor dormindo, chamadas simultâneas ligariam um contêiner para cada uma.
        if (!warm.current) await api.stats();
        warm.current = true;
        const [nextOrders, nextStats] = await Promise.all([api.listOrders(LIST_SIZE), api.stats()]);
        setOrders(nextOrders);
        setStats(nextStats);
        setRevision((r) => r + 1);
        setError(null);
      } while (again.current);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      loading.current = false;
    }
  }, [api]);

  const scheduleRefresh = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void refresh(), REFRESH_DEBOUNCE_MS);
  }, [refresh]);

  const awake = stats !== null;
  const inTransit = orders.some((order) => order.status === "PAGO");

  // Enquanto a API não responde (o servidor gratuito dorme), insiste rápido; depois, polling lento.
  // Com a aba escondida nada roda, para não manter o servidor ligado à toa.
  useEffect(() => {
    // primeira carga assim que o painel monta
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
    const poll = setInterval(
      () => {
        if (!document.hidden) void refresh();
      },
      !awake ? WAKE_POLL_MS : inTransit ? IN_TRANSIT_POLL_MS : FALLBACK_POLL_MS,
    );
    return () => clearInterval(poll);
  }, [refresh, awake, inTransit]);

  useEffect(() => {
    // um EventSource que recebe erro 5xx desiste de vez, então só conecta com a API acordada
    if (!awake) return;
    let source: EventSource | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;

    function connect() {
      source = new EventSource(api.streamUrl);
      source.addEventListener("ready", () => {
        setConnection("live");
        scheduleRefresh();
      });
      source.addEventListener("order", (event) => {
        const { status } = JSON.parse((event as MessageEvent<string>).data) as { status: OrderStatus };
        const id = ++pulseId.current;
        setPulses((current) => [...current.slice(-11), { id, status }]);
        scheduleRefresh();
      });
      source.onerror = () => {
        if (source?.readyState !== EventSource.CLOSED) {
          setConnection("connecting"); // o navegador reconecta sozinho
          return;
        }
        setConnection("offline");
        retry = setTimeout(connect, RECONNECT_MS);
      };
    }

    function disconnect() {
      source?.close();
      if (retry) clearTimeout(retry);
    }

    function onVisibility() {
      disconnect();
      if (!document.hidden) connect();
    }

    if (!document.hidden) connect();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      disconnect();
      if (timer.current) clearTimeout(timer.current);
    };
  }, [api, awake, scheduleRefresh]);

  const dropPulse = useCallback((id: number) => {
    setPulses((current) => current.filter((p) => p.id !== id));
  }, []);

  return { orders, stats, awake, connection, error, pulses, dropPulse, refresh, revision };
}
