import type { WarmupLevel, WarmupQuestion } from "@/types/warmup";

export const WARMUP_VERSION = "warmup-v1";
export const WARMUPS: Record<WarmupLevel, WarmupQuestion[]> = {
  1: [
    { id:"n1-fit", prompt:"O lead parece interessado, mas você ainda não conhece o porte nem a operação. Como verificar o ICP?", options:[{id:"pitch",label:"Apresentar preço e proposta."},{id:"investigate",label:"Confirmar porte, operação e critérios de atendimento."},{id:"assume",label:"Considerar o interesse como prova de fit."}] },
    { id:"n1-flag", prompt:"O caso confirma uma condição que o produto não atende. O que essa red flag exige?", options:[{id:"ignore",label:"Ignorar porque o lead quer comprar."},{id:"exclude",label:"Verificar a exclusão no ICP antes de avançar."},{id:"discount",label:"Oferecer desconto."}] },
    { id:"n1-decision", prompt:"A red flag foi confirmada e impede o atendimento. Qual decisão registra uma triagem coerente?", options:[{id:"disqualify",label:"Desqualificar com o motivo confirmado."},{id:"closer",label:"Agendar o closer mesmo assim."},{id:"hide",label:"Omitir a restrição do CRM."}] },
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
