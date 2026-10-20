import type { DemoMessage } from "@/types/landing";

export const LANDING_SIGNUP_HREF = "/auth?mode=signup";
export const PAIN_REVEAL_SCROLL_DISTANCE = "100svh";
export const PAIN_REVEAL_COMPLETE_PROGRESS = 0.6;

export const LANDING_NAV_ITEMS = [
  {
    "href": "/#beneficios",
    "label": "Benefícios"
  },
  {
    "href": "/#como-funciona",
    "label": "Como funciona"
  },
  {
    "href": "/#duvidas",
    "label": "FAQ"
  }
] as const;

export const LANDING_PHOTOS = {
  "hero": {
    "src": "/landing/hero.webp",
    "width": 1275,
    "height": 1233,
    "sizes": "(max-width: 767px) calc(100vw - 32px), (max-width: 1200px) 50vw, 640px",
    "alt": "Vendedor praticando uma conversa no computador, em um escritório com vista para a cidade."
  },
  "pain": {
    "src": "/landing/pain.webp",
    "width": 1054,
    "height": 1492,
    "sizes": "(max-width: 511px) calc(100vw - 32px), 480px",
    "alt": "Vendedor e gestora revendo uma conversa no computador."
  },
  "configuration": {
    "src": "/landing/configuration.webp",
    "width": 1222,
    "height": 1287,
    "sizes": "(max-width: 767px) calc(100vw - 32px), 600px",
    "alt": "Gestor configurando o contexto da empresa no computador."
  },
  "practice": {
    "src": "/landing/practice.webp",
    "width": 1184,
    "height": 1328,
    "sizes": "(max-width: 767px) calc(100vw - 32px), 600px",
    "alt": "Vendedor lendo o retorno de uma prática no computador."
  },
  "monitoring": {
    "src": "/landing/monitoring-portrait.webp",
    "width": 1184,
    "height": 1328,
    "sizes": "(max-width: 767px) calc(100vw - 32px), 600px",
    "alt": "Três profissionais em uma reunião para acompanhar os resultados do time."
  }
} as const;

export const LANDING_PAINS = [
  {
    "title": "Perguntas importantes ficam de fora.",
    "description": "A conversa avança sem esclarecer o que o cliente precisa, qual é a prioridade e quem participa da decisão."
  },
  {
    "title": "Uma objeção encerra a conversa.",
    "description": "Um “já temos fornecedor” encerra a abordagem antes de o vendedor entender o cenário e investigar o motivo da resistência."
  },
  {
    "title": "O próximo passo fica indefinido.",
    "description": "A conversa termina sem uma ação combinada, um responsável ou uma data, deixando a continuidade da oportunidade em aberto."
  },
  {
    "title": "O gestor fica sem clareza.",
    "description": "O resultado sinaliza uma dificuldade, mas não revela onde a conversa travou nem o que cada vendedor precisa praticar."
  }
] as const;

export const LANDING_SOLUTIONS = [
  {
    "id": "qualification",
    "title": "Qualificar com mais clareza.",
    "description": "Pratique perguntas que esclarecem\na necessidade, a prioridade e quem\nparticipa da decisão, para reconhecer\nquando vale a pena avançar."
  },
  {
    "id": "objections",
    "title": "Lidar melhor com objeções.",
    "description": "Investigue o motivo da resistência\ne teste respostas alinhadas ao contexto\ndo cliente, mantendo espaço\npara a conversa continuar."
  },
  {
    "id": "handoff",
    "title": "Conduzir até o próximo passo.",
    "description": "Treine como combinar uma ação, um\nresponsável e uma data, para que\na conversa termine com uma\ncontinuidade definida."
  },
  {
    "id": "feedback",
    "title": "Dar feedback mais preciso.",
    "description": "Veja onde cada vendedor acertou ou\ntravou e use esses pontos para dar\norientações específicas para\na próxima prática."
  }
] as const;

export const LANDING_DEMOS = {
  "qualification": {
    "messages": [
      {
        "speaker": "Cliente",
        "text": "Bom dia! Pode me passar uma cotação de 500 caixas de 30 × 20 × 15 cm?"
      },
      {
        "speaker": "Vendedor",
        "text": "Bom dia! Claro. Para quando você precisa?"
      },
      {
        "speaker": "Cliente",
        "text": "Pra semana que vem. Nosso fornecedor atrasou de novo e estamos ficando sem caixa."
      },
      {
        "speaker": "Vendedor",
        "text": "Vocês costumam comprar essa quantidade?"
      },
      {
        "speaker": "Cliente",
        "text": "A gente usa umas 3 mil por mês.\nEssas 500 são pra segurar até chegar o restante.",
        "highlight": "3 mil por mês."
      }
    ],
    "callout": {
      "title": "Uma pergunta revelou uma compra recorrente.",
      "detail": "O pedido é de 500 caixas. O consumo é de 3 mil por mês.",
      "afterMessage": 4
    }
  },
  "objections": {
    "messages": [
      {
        "speaker": "Cliente",
        "text": "Vi a cotação das 500 caixas. O total ficou mais alto do que eu esperava."
      },
      {
        "speaker": "Vendedor",
        "text": "O que pesou mais: o preço das caixas ou o frete?"
      },
      {
        "speaker": "Cliente",
        "text": "O frete. As caixas estão num preço bom,\nmas a entrega pesa pra esse lote.",
        "highlight": "O frete."
      },
      {
        "speaker": "Vendedor",
        "text": "Nosso caminhão já passa na sua região na terça. Juntando as entregas, o frete fica 30% menor. Podemos agendar para terça?"
      },
      {
        "speaker": "Cliente",
        "text": "Combinado. Terça funciona e esse frete fica bom pra gente."
      }
    ],
    "callout": {
      "title": "A objeção estava no frete.",
      "detail": "A pergunta abriu espaço para rever a entrega.",
      "afterMessage": 2
    }
  }
} as const satisfies Record<string, { messages: readonly DemoMessage[]; callout: { title: string; detail: string; afterMessage: number } }>;

export const LANDING_LEVELS = [
  "Fundamentos",
  "Orçamento",
  "Autoridade",
  "Necessidade",
  "Prazo",
  "Próximo passo"
] as const;

export const LANDING_FAQ_ITEMS = [
  {
    "id": 1,
    "question": "Os treinos se adaptam ao meu negócio?",
    "answer": "Sim. Você informa o que vende, quem compra e o que dificulta a venda. Esse contexto orienta os clientes simulados e as situações de prática."
  },
  {
    "id": 2,
    "question": "Funciona para vendedores iniciantes?",
    "answer": "Sim. O nível 0 apresenta os fundamentos e inclui exercícios guiados antes das conversas com IA."
  },
  {
    "id": 3,
    "question": "As conversas são com clientes reais?",
    "answer": "Não. O vendedor conversa por texto com clientes simulados por IA. Assim, pode praticar perguntas e objeções antes de conduzir uma venda real."
  },
  {
    "id": 4,
    "question": "Preciso conectar o CRM da empresa?",
    "answer": "Não. A plataforma tem um CRM de treino para praticar o registro de informações. Você pode começar sem integrar o sistema da empresa."
  },
  {
    "id": 5,
    "question": "O que o gestor consegue acompanhar?",
    "answer": "O gestor acompanha o progresso por nível e os pontos que precisam de reforço. No painel, pode filtrar os resultados por período."
  },
  {
    "id": 6,
    "question": "E depois dos cinco níveis?",
    "answer": "Os resultados ficam disponíveis no painel. Eles ajudam o gestor a definir o que reforçar e orientar a continuidade dos treinos."
  }
] as const;

export const LANDING_FOOTER_GROUPS = [
  {
    "label": "Prática",
    "links": [
      {
        "href": "/#como-funciona",
        "label": "Como funciona"
      },
      {
        "href": "/#beneficios",
        "label": "Benefícios"
      },
      {
        "href": "/#trilha",
        "label": "Jornada de prática"
      }
    ]
  },
  {
    "label": "Gestão",
    "links": [
      {
        "href": "/#personalizacao",
        "label": "Personalização dos treinos"
      },
      {
        "href": "/#acompanhamento",
        "label": "Acompanhamento do time"
      },
      {
        "href": "/#duvidas",
        "label": "Dúvidas frequentes"
      }
    ]
  },
  {
    "label": "Institucional",
    "links": [
      {
        "href": "/termos-de-uso",
        "label": "Termos de uso"
      },
      {
        "href": "/politica-de-privacidade",
        "label": "Política de privacidade"
      },
      {
        "href": "/seguranca",
        "label": "Segurança"
      },
      {
        "href": "/politica-de-cookies",
        "label": "Política de cookies"
      },
      {
        "href": "/design-system",
        "label": "Design system"
      }
    ]
  },
  {
    "label": "Acesso à plataforma",
    "links": [
      {
        "href": "/auth",
        "label": "Entrar"
      },
      {
        "href": LANDING_SIGNUP_HREF,
        "label": "Criar conta"
      }
    ]
  }
] as const;

export const DEMO_MESSAGE_INTERVAL_MS = 900;
export const DEMO_TYPING_SPEED_MS = 18;
