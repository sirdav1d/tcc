import type { Metadata } from "next";
import { Inter, Inter_Tight } from "next/font/google";
import { BRAND_CONTENT } from "@/constants/brand";
import { AppProviders } from "@/providers/app-providers";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const interTight = Inter_Tight({
  subsets: ["latin"],
  variable: "--font-inter-tight",
});

export const metadata: Metadata = {
  title: `${BRAND_CONTENT.name || BRAND_CONTENT.descriptor} | Prepare novos vendedores em menos tempo`,
  description:
    "Treine com simulações de vendas, acompanhe o progresso e saiba quem está pronto para começar.",
  openGraph: {
    title: `${BRAND_CONTENT.name || BRAND_CONTENT.descriptor} | Prepare novos vendedores em menos tempo`,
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
      className={`${inter.variable} ${interTight.variable} h-full antialiased`}
      data-scroll-behavior="smooth"
      lang="pt-BR"
    >
      <body className="min-h-full flex flex-col">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
