import type { Metadata } from "next";
import { LandingPage } from "@/components/landing/landing-page";

export const metadata: Metadata = {
  title: "cernify | Treinamento comercial com IA",
  description: "Simulações de vendas com IA para praticar perguntas, enfrentar objeções e conduzir a conversa até o próximo passo.",
  openGraph: {
    title: "cernify | Treinamento comercial com IA",
    description: "Simulações de vendas com IA para praticar perguntas, enfrentar objeções e conduzir a conversa até o próximo passo.",
    type: "website",
  },
};

export default function Home() {
  return <LandingPage />;
}
