import { describe, expect, it } from "vitest";
import { acceptedClues, caseIsPlayable, completedStages, conversationMoment, requestedStages, spokenText, stageIdeas, withFairQuestions, withPlainProblem, withoutLoss, withoutRepetition } from "@/helpers/game/lead-case";
import { askedStages } from "@/helpers/game/seller-question";
import { STAGE_QUESTIONS } from "@/constants/pedagogy";
import { caseOpening as opening, levelTwoCase as leadCase } from "./support/lead-case";
import type { LeadClue } from "@/types/pedagogy";

// The match of 2026-12-27 that got stuck: the lead had told what it uses, and nothing marked it.
const clueOf = (id: string, fact: string, question: string): LeadClue => ({ id, stage: id.split("-")[0] as LeadClue["stage"], fact, topic: "", question, decisive: id.endsWith("1") });
const stuck = [
  clueOf("today-1", "Uso o Unity e o Blender no meu computador atual para criar modelos 3D todos os dias.", "Que programa você usa para criar modelos 3D?"),
  clueOf("today-2", "Tenho um computador com placa de vídeo integrada na placa-mãe.", "Que placa de vídeo você tem hoje?"),
  clueOf("obstacle-1", "O computador trava assim que subo a resolução do Cyberpunk 2077 durante os testes.", "Quando o computador trava, você está jogando ou trabalhando?"),
  clueOf("obstacle-2", "Perco cerca de uma hora de trabalho sempre que a tela trava e preciso reiniciar tudo.", "Quanto tempo você perde quando o computador trava?"),
];

describe("caso do lead", () => {
  it("recusa um caso que o jogador não teria como resolver", () => {
    expect(caseIsPlayable(leadCase, opening, [])).toBe(true);
    expect(caseIsPlayable({ ...leadCase, clues: leadCase.clues.map((clue) => clue.stage === "obstacle" ? { ...clue, decisive: false } : clue) }, opening, [])).toBe(false);
  });
  it("recusa abertura repetida ou que já entrega a conclusão", () => {
    expect(caseIsPlayable(leadCase, opening, [opening.toUpperCase()])).toBe(false);
    expect(caseIsPlayable(leadCase, `${opening} Preciso de ${leadCase.need}.`, [])).toBe(false);
  });
  it("recusa abertura que já conta o problema ou como é hoje", () => {
    expect(caseIsPlayable(leadCase, "Oi! Meu notebook engasga nos jogos e quero colocar mais memória.", [])).toBe(false);
    expect(caseIsPlayable(leadCase, "Oi! Comprei um notebook em 2019 e quero colocar mais memória.", [])).toBe(false);
  });
  it("só aceita a última fala que pergunta se o vendedor entendeu o lead", () => {
    const withReady = (ready: string) => caseIsPlayable({ ...leadCase, closing: { ...leadCase.closing, ready } }, opening, []);
    for (const ready of ["Entendeu o problema?", "Deu pra entender o que eu tô passando? 😅", "Consegui me explicar bem?", "O problema ficou claro para você?"]) expect(withReady(ready)).toBe(true);
    for (const ready of ["Contei a situação principal.", "Entendi meu problema?", "O que você faria no meu lugar?"]) expect(withReady(ready)).toBe(false);
  });
  it("recusa dica que contém a conclusão", () => {
    const clues = leadCase.clues.map((clue, index) => index ? clue : { ...clue, question: `Já pensou em ${leadCase.need}?` });
    expect(caseIsPlayable({ ...leadCase, clues }, opening, [])).toBe(false);
  });
  it.each(["O que você já tentou para resolver isso?", "O que você espera resolver?", "Como você gostaria que ficasse?"])("recusa dica que pergunta o óbvio: %s", (question) => {
    expect(caseIsPlayable({ ...leadCase, clues: leadCase.clues.map((clue, index) => index ? clue : { ...clue, question }) }, opening, [])).toBe(false);
  });
  it("aceita a dica que pergunta por uma coisa que o lead já fez", () => {
    expect(caseIsPlayable({ ...leadCase, clues: leadCase.clues.map((clue, index) => index ? clue : { ...clue, question: "Você já tentou rodar algum jogo novo nele?" }) }, opening, [])).toBe(true);
  });
  it("recusa a abertura que pede outra coisa também quando o pedido está certo", () => {
    const right = { ...leadCase, requestFits: true, request: "placa de vídeo", need: "placa de vídeo para alta resolução" };
    expect(caseIsPlayable(right, "Oi! Estou procurando um processador para meu PC.", [])).toBe(false);
    expect(caseIsPlayable(right, "Oi! Estou procurando uma placa de vídeo.", [])).toBe(true);
  });
  it("com pedido certo, a abertura pode dizer do que o lead precisa", () => {
    const fits = { ...leadCase, requestFits: true, need: leadCase.request };
    expect(caseIsPlayable(fits, `Oi! ${leadCase.request}`, [])).toBe(true);
  });
  it("recusa a necessidade com ficha técnica, que o vendedor não tem como descobrir", () => {
    expect(caseIsPlayable({ ...leadCase, need: "um computador com processador i9 e 32 GB de memória" }, opening, [])).toBe(false);
  });
  it("recusa a necessidade ou o motivo escritos sem acento", () => {
    expect(caseIsPlayable({ ...leadCase, need: "uma estacao de trabalho" }, opening, [])).toBe(false);
    expect(caseIsPlayable({ ...leadCase, reason: "As operacoes pesadas exigem mais vídeo." }, opening, [])).toBe(false);
  });
  it("com pedido errado, recusa a necessidade que é o mesmo produto do pedido", () => {
    const sameProduct = { ...leadCase, request: "comprar um computador potente", need: "um computador de alto desempenho" };
    expect(caseIsPlayable(sameProduct, "Oi! Quero um computador potente.", [])).toBe(false);
    expect(caseIsPlayable({ ...sameProduct, requestFits: true }, "Oi! Quero um computador potente.", [])).toBe(true);
    expect(caseIsPlayable({ ...sameProduct, request: "comprar um monitor maior" }, "Oi! Quero um monitor maior.", [])).toBe(true);
  });
  it("com pedido errado, recusa o pedido que é o próprio produto da empresa: ele estaria certo", () => {
    const generic = { ...leadCase, request: "um computador novo", need: "uma estação de trabalho para edição" };
    expect(caseIsPlayable(generic, "Oi! Quero um computador novo.", [], "Computadores")).toBe(false);
    expect(caseIsPlayable({ ...generic, requestFits: true }, "Oi! Quero um computador novo.", [], "Computadores")).toBe(true);
    expect(caseIsPlayable({ ...generic, request: "um monitor novo" }, "Oi! Quero um monitor novo.", [], "Computadores")).toBe(true);
  });
  it("com pedido errado, recusa a necessidade que inclui o pedido: ele ajudaria", () => {
    expect(caseIsPlayable({ ...leadCase, need: "um computador com mais memória" }, opening, [])).toBe(false);
  });
  it("com pedido errado, recusa a abertura que pede outra coisa", () => {
    const monitor = { ...leadCase, request: "monitor maior", need: "um computador com vídeo dedicado" };
    expect(caseIsPlayable(monitor, "Oi, quero montar uma máquina nova.", [])).toBe(false);
    expect(caseIsPlayable(monitor, "Oi, quero um monitor maior.", [])).toBe(true);
  });
  it("reconhece o mesmo produto quando ele é uma sigla", () => {
    expect(caseIsPlayable({ ...leadCase, request: "um SSD externo", need: "um SSD interno rápido" }, "Oi, quero um SSD externo.", [])).toBe(false);
    expect(caseIsPlayable({ ...leadCase, request: "um SSD externo", need: "um PC com vídeo dedicado" }, "Oi, quero um SSD externo.", [])).toBe(true);
  });
  it("tira da fala a frase que repete o que a mesma mensagem já disse", () => {
    const said = "Uso um notebook com tela de 14 polegadas e placa de vídeo integrada.";
    expect(withoutRepetition(`${said} Tenho um notebook com tela de 14 polegadas e placa de vídeo integrada.`)).toBe(said);
    const different = "Uso um notebook antigo. Ele trava quando abro o jogo com os amigos.";
    expect(withoutRepetition(different)).toBe(different);
  });
  it("não mostra ao jogador o campo interno que a IA escreve dentro da fala", () => {
    expect(spokenText("question: O vendedor sugeriu parcelar.")).toBe("");
    expect(spokenText("Boa ideia! \"question\": o prazo")).toBe("Boa ideia!");
    expect(spokenText("Sempre erro question tag em inglês.")).toBe("Sempre erro question tag em inglês.");
  });
  it("tira o resto do objeto que a IA às vezes deixa no fim da fala, e mantém a pontuação de quem escreve", () => {
    for (const rest of ["`,", "\"}", "`", "\",", " \" }"]) expect(spokenText(`Isso me deixa receoso.${rest}`)).toBe("Isso me deixa receoso.");
    for (const text of ["Ele disse \"depois eu vejo\"", "Olha, é caro mesmo,", "Tá bom 😅", "Fica caro (e longe)"]) expect(spokenText(text)).toBe(text);
  });
  it("só aceita a pista cujo trecho está na fala", () => {
    const reply = "Comprei em 2019, já veio com 16 GB.";
    expect(acceptedClues([{ clueId: "today-1", quote: "comprei em 2019" }, { clueId: "today-2", quote: "tenho 32 GB" },
      { clueId: "x", quote: "Comprei" }, { clueId: "obstacle-1", quote: "" }], leadCase.clues, reply)).toEqual([{ clueId: "today-1", quote: "comprei em 2019" }]);
  });
  it("conta a pista que a fala trouxe quase inteira, mesmo quando a IA não avisa", () => {
    const reply = "Ah, eu comprei o notebook lá em 2019, né?";
    expect(acceptedClues([], leadCase.clues, reply)).toEqual([{ clueId: "today-1", quote: reply }]);
    expect(acceptedClues([{ clueId: "today-1", quote: "comprei o notebook" }], leadCase.clues, reply)).toEqual([{ clueId: "today-1", quote: "comprei o notebook" }]);
    expect(acceptedClues([], leadCase.clues, "O notebook é meio antigo.")).toEqual([]);
  });
  it("recusa a pista cujo trecho fala de outra coisa", () => {
    const reply = "A lentidão acontece ao abrir arquivos grandes de projetos.";
    expect(acceptedClues([{ clueId: "obstacle-2", quote: "ao abrir arquivos grandes" }], leadCase.clues, reply)).toEqual([]);
    expect(acceptedClues([{ clueId: "obstacle-2", quote: "Já formatei" }], leadCase.clues, "Já formatei.")).toHaveLength(1);
  });
  it("conta como é hoje quando a fala cita o que o lead usa e para quê, com outras palavras", () => {
    const reply = "Sim, trava também no Unity e no Blender quando subo a resolução nos modelos 3D.";
    // It also tells that the thing crashes, which is the problem of the case.
    expect(acceptedClues([], stuck, reply)).toEqual([{ clueId: "today-1", quote: reply }, { clueId: "obstacle-1", quote: reply }]);
    const today = (text: string) => acceptedClues([], stuck, text).filter(({ clueId }) => clueId === "today-1");
    const named = "Sim. Trava também no Unity, no Blender e no Premiere Pro ao editar vídeos de apresentação.";
    expect(today(named)).toEqual([{ clueId: "today-1", quote: named }]);
    // Only the name, or a name that comes with another problem, still leaves out what it is used for.
    for (const other of ["O Unity trava direto.", "O computador trava no Blender.", "Perco uma hora de trabalho todo dia."]) expect(today(other)).toEqual([]);
  });
  it("conta o problema dito com outras palavras, quando a falha é a mesma do caso", () => {
    const told = (reply: string) => acceptedClues([], stuck, reply).map(({ clueId }) => clueId);
    for (const reply of ["Ele trava, mas não consigo recuperar o que havia feito.", "Travou de novo hoje cedo."]) expect(told(reply)).toEqual(["obstacle-1"]);
    for (const reply of ["Não trava, só esquenta.", "Fica com a tela escura."]) expect(told(reply)).toEqual([]);
  });
  it("conta o que o vendedor disse e o lead só confirmou", () => {
    const asked = "Então você usa o Unity e o Blender para criar modelos 3D todos os dias, certo?";
    expect(acceptedClues([], stuck, "Sim, é isso mesmo.", asked).map(({ clueId }) => clueId)).toEqual(["today-1"]);
    for (const reply of ["Não, uso outra coisa.", "Isso acontece às vezes."]) expect(acceptedClues([], stuck, reply, asked)).toEqual([]);
  });
  it("completa a etapa só com todas as pistas decisivas dela", () => {
    expect(completedStages(leadCase.clues, new Set(["today-1"]))).toEqual([]);
    expect(completedStages(leadCase.clues, new Set(["today-1", "today-2"]))).toEqual(["today"]);
    expect(completedStages(leadCase.clues, new Set(["obstacle-1"]))).toEqual(["obstacle"]);
    expect(completedStages(leadCase.clues, new Set(["impact-2"]))).toEqual([]);
    // A case with two stages, as the ones of the sales, never waits for a third.
    expect(completedStages(stuck, new Set(["today-1", "obstacle-1"]))).toEqual(["today", "obstacle"]);
  });
  it.each([[0, 3, 0, "conversation"], [2, 3, 9, "conversation"], [3, 3, 4, "ready"], [2, 2, 4, "ready"], [2, 3, 10, "closed"], [3, 3, 10, "closed"]] as const)(
    "com %i de %i etapas e %i perguntas, o momento é %s", (completed, stages, questions, moment) => {
      expect(conversationMoment({ completed, stages, questions })).toBe(moment);
    });
});

describe("ideias do que perguntar", () => {
  const fair = [
    { ...stuck[0], question: "Para que você usa o computador no dia a dia?" }, { ...stuck[1], question: "Como é o seu dia a dia com o computador?" },
    { ...stuck[2], question: "O que está acontecendo com o seu computador?" }, { ...stuck[3], question: "O que fez você decidir trocar agora?" },
  ];
  const ideas = (told: string[], asked: string[] = [], clues = fair) => stageIdeas({ clues, need: "placa de vídeo", told: new Set(told), asked });

  it("toda pergunta pronta chega à etapa dela", () => {
    for (const [stage, questions] of Object.entries(STAGE_QUESTIONS)) for (const question of questions) expect([question, [...askedStages(question, { impact: true })]]).toEqual([question, [stage]]);
  });
  it("só levam ao que ainda falta, e alternam as etapas quando faltam as duas", () => {
    expect(ideas(["obstacle-1", "obstacle-2"]).every((idea) => askedStages(idea).has("today"))).toBe(true);
    // Once a stage is told, the question goes on from what the lead has said.
    expect(ideas(["obstacle-1", "obstacle-2"])[0]).toBe("E para que você usa o computador no dia a dia?");
    expect(ideas([]).slice(0, 2)).toEqual([fair[0].question, fair[2].question]);
    expect(ideas(["today-1", "obstacle-1"])).toEqual([]);
  });
  it("não repetem o que o vendedor já perguntou e continuam tendo o que sugerir", () => {
    const left = ideas(["obstacle-1"], [fair[0].question]);
    expect(left.some((idea) => idea.endsWith("para que você usa o computador no dia a dia?"))).toBe(false);
    expect(left.length).toBeGreaterThan(1);
  });
  it("trocam a pergunta do caso que não chega à etapa", () => {
    const left = ideas(["obstacle-1"], [], stuck);
    expect(left.join()).not.toContain("modelos 3D");
    expect(left.length).toBeGreaterThan(1);
  });
  it("o caso não guarda pergunta que entrega o fato ou que foge da etapa", () => {
    const kept = (clues: LeadClue[]) => withFairQuestions(clues, "Oi! Estou procurando uma placa de vídeo.", "Computadores").map(({ question }) => question);
    expect(kept(fair)).toEqual(fair.map(({ question }) => question));
    const replaced = kept(stuck);
    expect(replaced.every((question, index) => askedStages(question).has(stuck[index].stage))).toBe(true);
    expect(new Set(replaced).size).toBe(stuck.length);
    expect(kept([{ ...fair[0], question: "Para que você usa o Blender no dia a dia?" }])[0]).not.toContain("Blender");
  });
});

describe("o que o problema causa", () => {
  const impact = [
    { ...clueOf("impact-1", "Semana passada entreguei um projeto com dois dias de atraso.", "Você chega a perder o que já tinha feito?") },
    { ...clueOf("impact-2", "Ontem refiz uma cena inteira do zero.", "Isso já te atrasou com algum cliente?") },
  ];
  const clues = [...stuck, ...impact];
  const asked = (message: string, ...told: string[]) => [...requestedStages(message, clues, new Set(told))].toSorted();

  it.each([
    "E você chega a perder o que já tinha editado?", "Isso te atrasa?", "E já desligou no meio de alguma coisa importante?", "Já perdeu trabalho por causa disso?", "Isso já te fez perder alguma partida?",
    "Isso já te deixou na mão em alguma hora importante?", "E isso tem atrapalhado a sua rotina?", "Dá pra ir levando assim ou já tá te atrasando?", "E isso te prejudica no trabalho?", "Já deixou de entregar alguma coisa?", "Quanto tempo você perde com isso?", "O que isso te custa?",
  ])("lê como pergunta sobre a consequência: %s", (message) => expect(asked(message, "today-1", "obstacle-1")).toEqual(["impact"]));
  it("quem pergunta a consequência antes do problema ouve o problema", () => {
    expect(asked("Isso te atrasa?")).toEqual(["obstacle"]);
    expect(asked("O que está acontecendo, e isso te atrasa?")).toEqual(["impact", "obstacle"]);
  });
  it("depois do problema, perguntar o que acontece pede a consequência", () => {
    expect(asked("E quando ele trava, o que acontece?", "obstacle-1")).toContain("impact");
    expect(asked("Desde quando isso acontece?", "obstacle-1")).not.toContain("impact");
  });
  it("não muda a leitura dos casos sem essa etapa", () => {
    for (const message of ["Isso te atrasa?", "O que acontece quando você perde o trabalho?"]) expect([...requestedStages(message, stuck, new Set(["obstacle-1"]))]).toEqual([...askedStages(message)]);
  });
  it("só vira ideia depois das outras duas, emendada na conversa", () => {
    const ideas = (...told: string[]) => stageIdeas({ clues, need: "placa de vídeo", told: new Set(told), asked: [] });
    for (const told of [[], ["today-1"], ["obstacle-1"]]) expect(ideas(...told).some((idea) => askedStages(idea, { impact: true }).has("impact"))).toBe(false);
    expect(ideas("today-1", "obstacle-1").slice(0, 2)).toEqual(["E você chega a perder o que já tinha feito?", "E isso já te atrasou com algum cliente?"]);
  });
  it.each(["O que acontece com o seu trabalho quando trava?", "Qual é o impacto disso no seu trabalho?", "Como isso te afeta?", "Você perde o trabalho no Premiere?", "Você perde 2 horas por dia?", "Já perdeu ___ por causa disso?", "Já te deixou na mão no seu projeto?", "Quer ver um modelo?"])(
    "troca a pergunta óbvia, a que conta o que o lead não disse e a que foge da etapa: %s", (question) => {
      const [kept] = withFairQuestions([{ ...impact[0], question }, ...stuck], "Oi! Estou procurando uma placa de vídeo.", "Computadores");
      expect(STAGE_QUESTIONS.impact).toContain(kept.question);
    });
  it.each(["Você chega a perder o que fez no Blender?", "Já te deixou na mão bem na hora de entregar um projeto?", "Isso já te atrasou com algum cliente?"])("mantém o palpite que não conta nada que o lead não disse: %s", (question) => {
    expect(withFairQuestions([...stuck, { ...impact[1], fact: "Ontem deixei um cliente esperando e entreguei fora da hora.", question }], "Oi! Preciso de um computador para os meus projetos.", "Computadores").at(-1)!.question).toBe(question);
  });
});

// The match of 2026-12-27 whose problem and impact were the same event.
describe("o problema em si e o impacto dele", () => {
  const bruno = [
    clueOf("today-1", "Uso o computador para rodar Valorant, Cyberpunk 2077 e Fortnite.", "Para que você usa o computador no dia a dia?"),
    clueOf("obstacle-1", "Na última terça-feira, o jogo travou durante uma partida ranqueada de Valorant.", "O que está acontecendo com o computador?"),
    clueOf("obstacle-2", "O computador trava quando eu tento subir a resolução do Cyberpunk 2077.", "O que fez você procurar isso agora?"),
    clueOf("impact-1", "Perdi uma partida ranqueada de Valorant na última terça-feira.", "Você chega a perder a partida quando isso acontece?"),
    clueOf("impact-2", "Caí de posição no ranking e desanimei de jogar.", "Já te deixou na mão bem na hora de jogar?"),
  ];
  const problemOf = (clues: LeadClue[]) => withPlainProblem(clues).filter(({ stage }) => stage === "obstacle");

  it("o problema do caso é o que dá errado, sem o dia em que foi nem o que se perdeu", () => {
    expect(problemOf(bruno)).toEqual([{ ...bruno[2], id: "obstacle-1", decisive: true }]);
    const lost = { ...bruno[1], fact: "O jogo trava e eu perco a partida." };
    expect(problemOf([bruno[0], lost, bruno[2]]).map(({ fact }) => fact)).toEqual([bruno[2].fact]);
  });
  it("sem nenhum problema limpo, o caso não pode ser jogado", () => {
    expect(problemOf([bruno[0], bruno[1], bruno[3]])).toEqual([]);
  });
  it("não conta como impacto o que repete o problema", () => {
    const repeated = { ...bruno[3], fact: "O computador trava quando tento subir a resolução do Cyberpunk 2077." };
    expect(withPlainProblem([bruno[0], bruno[2], repeated, bruno[4]]).filter(({ stage }) => stage === "impact").map(({ id, fact, decisive }) => [id, fact, decisive])).toEqual([["impact-1", bruno[4].fact, true]]);
  });
  it("tira da resposta sobre o problema a frase que conta a perda, quando sobra outra", () => {
    expect(withoutLoss("O jogo trava no Valorant. Ontem perdi uma ranqueada.")).toBe("O jogo trava no Valorant.");
    for (const whole of ["Trava e eu perco a partida.", "Trava muito, mas não perco nada."]) expect(withoutLoss(whole)).toBe(whole);
  });

  const asked = (message: string, ...told: string[]) => [...requestedStages(message, withPlainProblem(bruno), new Set(told))];
  it.each(["Ter prezuízo em ranqueada não vale a perna, ainda bem que procurou a gente", "Poxa, que chato isso.", "Ninguém merece travar assim no meio do jogo", "Imagino, isso prejudica bastante."])(
    "o comentário do vendedor sobre o problema puxa o impacto: %s", (message) => expect(asked(message, "today-1", "obstacle-1")).toEqual(["impact"]));
  it("comentário não puxa o impacto antes do problema, junto de outra pergunta, nem quando é uma proposta", () => {
    expect(asked("Poxa, que chato isso.", "today-1")).toEqual([]);
    for (const message of ["Poxa, que chato. Qual monitor você usa?", "Entendi, vou te mandar uma proposta."]) expect(asked(message, "today-1", "obstacle-1")).toEqual([]);
  });
});
