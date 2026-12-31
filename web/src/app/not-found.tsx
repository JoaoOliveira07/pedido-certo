import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Página não encontrada · Pedido Certo" };

export default function NotFound() {
  return (
    <main className="lost-page">
      <h1>Esta página se perdeu no caminho</h1>
      <p>Acontece com mensagens também. A diferença é que os pedidos aqui sempre chegam.</p>
      <Link className="cta" href="/">
        Voltar para a demonstração
      </Link>
    </main>
  );
}
