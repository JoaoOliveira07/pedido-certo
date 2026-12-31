import type { Metadata } from "next";
import { FakeBank } from "@/components/FakeBank";

export const metadata: Metadata = {
  title: "Banco Faz de Conta",
  description: "Pagamento de mentira da demonstração Pedido Certo.",
  robots: { index: false },
};

export default function PayPage() {
  return <FakeBank />;
}
