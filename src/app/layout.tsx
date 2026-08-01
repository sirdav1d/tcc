import type { Metadata } from "next";
import { AppProviders } from "@/providers/app-providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "Serious Game SDR",
  description:
    "Transforme seu método de vendas em performance comercial com simulações avaliadas, CRM simulado, barra de paciência e analytics gerencial.",
  openGraph: {
    title: "Serious Game SDR",
    description:
      "Treine SDRs em simulações avaliadas, identifique gaps de competência e acompanhe se o time está pronto para conversas reais.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className="dark h-full antialiased">
      <body className="min-h-full flex flex-col">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
