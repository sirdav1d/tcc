export type ObjectionTopic = "price" | "delivery" | "trust" | "opinion" | "general";

// What the company's objection is about, read without accents. The first one that fits wins; none of them means "general".
export const OBJECTION_TOPICS: ReadonlyArray<{ topic: ObjectionTopic; about: RegExp }> = [
  { topic: "price", about: /\bprecos?\b|\bcar[oa]s?\b|(?<!\b(?:v(?:e|er|ejo)|enxerg\w+|perceb\w+) )\bvalor\b|\borcamento\b|\bbudget\b|\bverba\b|\bbarat|\bcustos?\b|\b(?:sem|falta de) dinheiro\b/ },
  { topic: "delivery", about: /^prazos?$|\b(?:prazo|demor|atras|tempo)\w*\b.*\b(?:entreg|cheg)|\bentreg\w*\b.*\b(?:prazo|demor|atras|lent)/ },
  { topic: "trust", about: /\bdesconfi|\bnao confi|\bfalta de confianca\b|^confianca$|\bqualidade\b|\bgarantia\b|\bgolpe\b|\bnao conhec|\breputacao\b|\bnao (?:vai )?funcion|\bdefeito/ },
  { topic: "opinion", about: /\bpensar\b|\bopiniao\b|\bsoci[oa]s?\b|\bmarido\b|\besposa\b|\bfamilia\b|\bchefe\b|\bdiretoria\b|\baprovacao\b|\bindecis|\bdecid\w+ sozinh/ },
];

// Written by hand: the AI that writes the case gave weak ones for the first reply ("Entendo sua preocupação") or haggled over the number.
// {valor} is the price of the offer and {prazo} its delivery time. None of them may tell the gender of the lead, which they do not
// know, or pry into the agenda or the bills of the lead: they ask about the purchase.
export const NEGOTIATION_IDEAS: Readonly<Record<ObjectionTopic, Readonly<Record<"acknowledge" | "reason", readonly string[]>>>> = {
  price: {
    acknowledge: [
      "Justo, {valor} pede um pouco de conta antes. O que passou pela sua cabeça quando você viu o número?",
      "Normal, eu também olharia o preço primeiro. O que você imaginava antes de abrir a proposta?",
      "Faz sentido parar no valor. O que você quer ter certeza antes de pagar isso?",
      "Claro, com dinheiro a gente pensa bem. O que essa compra precisa resolver para valer a pena?",
      "Te entendo, ninguém quer gastar {valor} e se arrepender. Como foi sua última compra desse tipo?",
    ],
    reason: [
      "Vamos supor que o valor estivesse certo. O que ainda ia te deixar com dúvida?",
      "Me conta da última vez que você comprou algo assim. Como foi?",
      "O que não pode dar errado nessa compra?",
      "O que mudou para você procurar isso agora?",
      "Quando você pensa em fechar, o que te faz parar?",
    ],
  },
  delivery: {
    acknowledge: [
      "Entendo, esperar {prazo} muda os planos. O que você precisa fazer assim que chegar?",
      "É, {prazo} parece muito quando a gente está contando os dias. O que está dependendo dessa entrega?",
      "Faz sentido olhar para o prazo. Para quando você está contando com isso?",
      "Claro, prazo mexe com a rotina. O que fica parado por aí enquanto não chega?",
      "Justo. Como foi da última vez que você ficou esperando uma entrega?",
    ],
    reason: [
      "Já teve problema com entrega antes? Como foi?",
      "Me conta da última entrega que te deu dor de cabeça. O que houve?",
      "Se chegasse amanhã, o que você faria primeiro?",
      "E se o prazo estivesse resolvido, o que ainda ia te segurar?",
      "O que faria você confiar que chega a tempo?",
    ],
  },
  trust: {
    acknowledge: [
      "Justo, confiança não vem só com uma proposta. O que você gostaria de saber antes de decidir?",
      "Faz sentido ter cuidado. O que te deixou com essa dúvida?",
      "Eu também ia querer ter certeza. Como foi sua última compra desse tipo?",
      "Claro, melhor falar disso agora do que se arrepender depois. O que você precisa ver para acreditar que vai funcionar?",
      "Te entendo. O que costuma te mostrar que uma empresa é séria?",
    ],
    reason: [
      "O que não pode se repetir dessa vez?",
      "Me conta da última vez que você comprou algo assim. Como foi?",
      "Se desse algum problema depois da compra, o que mais te preocuparia?",
      "Quando você pensa em fechar, o que te faz parar?",
      "O que você viu ou ouviu que te deixou assim?",
    ],
  },
  opinion: {
    acknowledge: [
      "Claro, é bom pensar com calma. O que você quer colocar na balança?",
      "Faz sentido não decidir na hora. Que parte da proposta você quer olhar melhor?",
      "Tranquilo, sem pressa. O que ainda não ficou claro para você?",
      "Justo, {valor} merece uma conversa antes. Quem mais sente o efeito dessa escolha?",
      "Entendo, eu também pensaria antes. O que pesaria mais para você dizer sim?",
    ],
    reason: [
      "Da última vez que você decidiu uma compra dessas, como foi depois?",
      "O que te preocupa se essa escolha der errado?",
      "Imagina que todo mundo concordou. O que ainda te deixaria na dúvida?",
      "Quando você pensa em fechar, o que te faz parar?",
      "O que mudou para você procurar isso agora?",
    ],
  },
  general: {
    acknowledge: [
      "Faz sentido. O que na proposta te fez pensar nisso?",
      "Justo, é bom falar disso antes. Como isso aparece no seu dia a dia?",
      "Claro, isso conta mesmo. O que você esperava encontrar na proposta?",
      "Entendo, esse ponto incomoda mesmo. O que mais te atrapalha nele?",
      "Te entendo. Quando foi que isso pesou pela última vez?",
    ],
    reason: [
      "E se esse ponto estivesse resolvido, o que ainda ia te segurar?",
      "Me conta da última vez que você passou por isso. Como foi?",
      "O que não pode dar errado dessa vez?",
      "O que mudou para você procurar isso agora?",
      "Quando você pensa em fechar, o que te faz parar?",
    ],
  },
};
