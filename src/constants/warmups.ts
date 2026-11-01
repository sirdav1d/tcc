import type { WarmupLevel, WarmupQuestion } from "@/types/warmup";

export const WARMUP_VERSION = "warmup-v1";
export const WARMUPS: Record<WarmupLevel, WarmupQuestion[]> = {
  1: [
    { id:"n1-fit", prompt:"Na primeira ligação, o lead diz que vocês são exatamente o que ele procura e pede uma proposta até sexta. Você ainda não sabe o porte nem como a empresa compra. Qual é o seu próximo passo?", options:[{id:"pitch",label:"Enviar a proposta até sexta e qualificar na reunião seguinte, aproveitando o interesse."},{id:"assume",label:"Agendar o closer agora, já que o próprio lead disse que o perfil combina."},{id:"investigate",label:"Fazer algumas perguntas sobre porte e operação antes de se comprometer com a proposta."}] },
    { id:"n1-flag", prompt:"No meio da conversa, o lead cita uma condição que está entre as red flags do seu ICP, mas fala em um pedido bem acima da média. O que você faz?", options:[{id:"exclude",label:"Confirmar se a condição se aplica de fato e, se sim, tratar o lead como fora do ICP."},{id:"exception",label:"Seguir com a qualificação, porque o tamanho do pedido compensa a exceção."},{id:"escalate",label:"Registrar como oportunidade e deixar o closer decidir se abre uma exceção."}] },
    { id:"n1-decision", prompt:"A red flag foi confirmada. O lead é cordial, diz que talvez reveja isso no ano que vem e pede para você manter contato. Como você encerra?", options:[{id:"keep-open",label:"Manter a oportunidade aberta no funil até ele decidir no ano que vem."},{id:"disqualify",label:"Desqualificar agora, registrar o motivo confirmado e combinar um novo contato se a situação mudar."},{id:"silent",label:"Desqualificar sem anotar o motivo, para não marcar a empresa como problema no CRM."}] },
  ],
  2: [
    { id:"n2-symptom", prompt:"O lead relata atrasos frequentes, mas a origem ainda não foi investigada. O que você conhece?", options:[{id:"cause",label:"A causa comprovada."},{id:"symptom",label:"Um sintoma que exige investigação."},{id:"solution",label:"A solução adequada."}] },
    { id:"n2-cause", prompt:"Como sair do relato genérico de atrasos e descobrir a causa?", options:[{id:"pitch",label:"Listar funcionalidades."},{id:"investigate",label:"Perguntar em qual etapa o atraso surge e o que o provoca."},{id:"assume",label:"Atribuir o atraso à equipe."}] },
    { id:"n2-impact", prompt:"O caso revela retrabalho de 20 horas por semana. Como validar a consequência?", options:[{id:"confirm",label:"Confirmar esse impacto e sua consequência na operação."},{id:"inflate",label:"Aumentar o número para criar urgência."},{id:"repeat",label:"Repetir a palavra dor sem investigar."}] },
  ],
  3: [
    { id:"n3-type", prompt:"O lead diz que está caro, mas ainda não explicou por quê. Como classificar a objeção?", options:[{id:"cause",label:"Investigar se há restrição de orçamento ou dúvida de valor."},{id:"discount",label:"Concluir que só falta desconto."},{id:"reject",label:"Tratar como rejeição definitiva."}] },
    { id:"n3-welcome", prompt:"Qual abordagem acolhe uma preocupação sem confrontar o lead?", options:[{id:"argue",label:"Dizer que a preocupação não faz sentido."},{id:"acknowledge",label:"Reconhecer a preocupação e pedir contexto."},{id:"pressure",label:"Pressionar por uma decisão imediata."}] },
    { id:"n3-isolate", prompt:"Como isolar a causa antes de responder à objeção?", options:[{id:"features",label:"Enumerar recursos adicionais."},{id:"isolate",label:"Confirmar se esse é o impedimento principal e o critério que falta."},{id:"discount",label:"Dar desconto sem confirmar a causa."}] },
  ],
  4: [
    { id:"n4-priority", prompt:"Há dados BANT ainda não confirmados. O que registrar primeiro no CRM?", options:[{id:"guess",label:"Preencher estimativas como fatos."},{id:"uncertain",label:"Separar fatos confirmados, incertezas e riscos."},{id:"hide",label:"Omitir campos sem resposta."}] },
    { id:"n4-authority", prompt:"O contato tem cargo de gerente. Isso comprova autoridade de compra?", options:[{id:"yes",label:"Sim, o cargo basta."},{id:"validate",label:"Não; validar quem aprova e como funciona a decisão."},{id:"budget",label:"Sim, se conhecer o preço."}] },
    { id:"n4-bant", prompt:"Qual conjunto torna a qualificação BANT verificável?", options:[{id:"all",label:"Orçamento, autoridade, necessidade e prazo confirmados no caso."},{id:"role",label:"Nome e cargo do contato."},{id:"interest",label:"Interesse e disponibilidade para conversar."}] },
  ],
  5: [
    { id:"n5-signal", prompt:"Qual sinal justifica investigar o próximo passo de compra?", options:[{id:"polite",label:"Uma resposta apenas educada."},{id:"specific",label:"Interesse específico em implantação com valor e decisor a confirmar."},{id:"silence",label:"Ausência de novas objeções."}] },
    { id:"n5-handoff", prompt:"O que sustenta a passagem de bastão ao closer?", options:[{id:"complete",label:"Empresa e contato corretos, BANT, riscos e próximo passo com agenda válida."},{id:"name",label:"Apenas nome e telefone."},{id:"promise",label:"Uma promessa genérica de retorno."}] },
    { id:"n5-urgency", prompt:"Como estabelecer urgência legítima?", options:[{id:"fake",label:"Inventar um prazo promocional."},{id:"pressure",label:"Ameaçar perder a oportunidade."},{id:"legitimate",label:"Confirmar prazo real e consequência de adiar com o lead."}] },
  ],
};
