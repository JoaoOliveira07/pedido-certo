"use client";

import { useEffect, useState } from "react";

/** Só aparece se a API demorar: quem chega com o servidor acordado nem vê. */
const SHOW_AFTER_S = 2;

export function WakeNotice() {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 500);
    return () => clearInterval(timer);
  }, []);

  if (seconds < SHOW_AFTER_S) return null;
  return (
    <div className="wake">
      <p role="status">
        <strong>O servidor está acordando.</strong> A API é feita em Java com Spring Boot e fica em uma hospedagem
        gratuita, que desliga quando ninguém está usando. A primeira visita espera a inicialização; depois disso, tudo
        responde na hora.
      </p>
      <span className="wake-time" aria-hidden="true">
        {seconds} s
      </span>
    </div>
  );
}
