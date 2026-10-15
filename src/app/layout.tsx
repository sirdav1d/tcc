import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { AppProviders } from "@/providers/app-providers";
import "./globals.css";

const geistSans = Geist({
  subsets: ["latin"],
  variable: "--font-geist-sans",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
});

export const metadata: Metadata = {
  title: "Serious Game SDR | Prepare novos vendedores em menos tempo",
  description:
    "Treine com simulações de vendas, acompanhe o progresso e saiba quem está pronto para começar.",
  openGraph: {
    title: "Serious Game SDR | Prepare novos vendedores em menos tempo",
    description:
      "Treine com simulações de vendas, acompanhe o progresso e saiba quem está pronto para começar.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      lang="pt-BR"
      data-scroll-behavior="smooth"
    >
      <body className="min-h-full flex flex-col">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
