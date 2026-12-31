import type { Metadata, Viewport } from "next";
import "@fontsource-variable/archivo/wdth.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Pedido Certo",
  description:
    "Pague um PIX de mentira com o celular e veja se a sua caixa chega quando algo quebra no caminho. Feito em Java e Spring Boot.",
  metadataBase: new URL("https://pedidos.jopes.com.br"),
  openGraph: {
    title: "Você paga o PIX. E depois?",
    description: "Quebre alguma coisa, pague de mentira e veja se a sua caixa chega.",
    locale: "pt_BR",
    type: "website",
    images: [{ url: "/og.jpg", width: 1200, height: 630 }],
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#edf0f3" },
    { media: "(prefers-color-scheme: dark)", color: "#0e1726" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
