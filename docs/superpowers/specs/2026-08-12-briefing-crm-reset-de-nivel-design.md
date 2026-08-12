# Briefing contextual, CRM por nível e reset de tentativa

## Objetivo

Tornar a arena coerente com a progressão pedagógica do Serious Game SDR:

- exibir o CRM somente nos níveis 4 e 5;
- explicar com clareza o que se espera do vendedor na fase de briefing;
- impedir que mensagens, paciência, CRM ou identidade de sessão atravessem uma troca de nível.

## Escopo

Esta mudança afeta a arena dos níveis 1 a 5. O Nível 0 permanece isolado em sua
experiência modal e não participa deste fluxo.

Não fazem parte deste escopo mudanças no cálculo de pontuação, progressão
pedagógica, regras de boss fight, modelo de IA ou schema do Supabase.

## CRM condicionado ao nível

O painel `CRM simulado` será renderizado apenas quando o nível ativo tiver
`crmRequired: true`. Na configuração atual, isso corresponde exclusivamente aos
níveis 4 e 5, em qualquer fase desses níveis.

Nos níveis 1, 2 e 3, o painel não deve existir na árvore de acessibilidade nem
reservar uma terceira coluna vazia. O workspace usará duas colunas em telas
largas: navegação lateral e chat. Nos níveis 4 e 5, manterá as três colunas:
navegação lateral, chat e CRM.

A regra visual reutilizará `LevelDefinition.crmRequired`, que já é a fonte de
verdade usada pela avaliação e pela telemetria. Não será criada uma segunda
lista de níveis com CRM.

## Briefing contextual

Durante a fase `briefing`, o chat exibirá um cartão pedagógico separado do
histórico de mensagens. O cartão terá quatro blocos:

1. objetivo do nível;
2. cenário concreto da conversa;
3. exemplo curto com uma fala do vendedor e uma resposta do lead;
4. comportamento esperado do vendedor.

O exemplo não será inserido no array de mensagens e não será enviado ao modelo.
Assim, ele não aparenta ser uma conversa já iniciada e não contamina o contexto
da tentativa real.

Cada nível terá conteúdo próprio, armazenado junto de sua definição em
`src/helpers/game/levels.ts` por meio de uma estrutura tipada. A direção dos
exemplos será:

- Nível 1 — confirmar aderência ao ICP antes de avançar;
- Nível 2 — transformar um sintoma em impacto concreto;
- Nível 3 — acolher e isolar uma objeção antes de argumentar;
- Nível 4 — qualificar autoridade, dor, prazo e registrar o CRM;
- Nível 5 — confirmar valor e combinar uma passagem de bastão clara.

O cartão aparecerá somente no briefing. Aquecimento, simulação e boss fight
continuarão usando a área normal de conversa, sem repetir o exemplo.

## Troca de nível e ciclo da tentativa

Uma troca de nível iniciada pelo administrador será persistida com a fase
`briefing`. A interface só aplicará a mudança depois que a Server Action
confirmar o sucesso.

Após a confirmação, a tentativa anterior será encerrada localmente e uma nova
tentativa será criada para o nível selecionado. O reset inclui:

- cancelamento defensivo de qualquer streaming;
- novo ID de sessão;
- histórico reduzido à fala inicial do lead;
- input vazio;
- paciência restaurada ao valor inicial;
- CRM restaurado aos valores iniciais;
- deduplicação temporária de telemetria do CRM limpa;
- feedback atualizado para informar que uma nova tentativa começou;
- jornada local aplicada ao novo nível e à fase de briefing.

No modo demo, o mesmo reset ocorrerá localmente, sem Server Action. Se a
persistência autenticada falhar, o nível, a fase e todo o contexto atual serão
preservados; apenas o erro será mostrado ao usuário.

A troca de fase dentro do mesmo nível não reiniciará a tentativa. O botão
`Reiniciar sessão` continuará reiniciando a tentativa no nível e fase atuais.

## Componentes e responsabilidades

- `LEVELS` fornece o conteúdo tipado do briefing e continua definindo se o nível
  exige CRM.
- Um componente de briefing renderiza o conteúdo pedagógico sem conhecer estado
  de sessão ou persistência.
- `SimulationWorkspace` decide o layout, coordena a persistência da troca de
  nível e solicita o reset somente após sucesso.
- `useSimulationSession` concentra o reset atômico do estado da tentativa para
  evitar resets parciais espalhados pelo componente.
- A Server Action continua validando autorização e passa a receber `briefing`
  como fase da troca administrativa de nível.

## Tratamento de erros e concorrência

Os seletores permanecem desabilitados durante transições e streaming. Mesmo
assim, a troca de nível cancelará defensivamente um stream antes de iniciar a
nova tentativa.

Falhas de persistência não limpam mensagens, CRM, paciência nem sessão. A
interface mantém o contexto anterior e apresenta a mensagem de erro retornada
pelo servidor.

## Verificação

Os testes unitários devem provar:

- ausência do CRM nos níveis 1, 2 e 3;
- presença do CRM nos níveis 4 e 5;
- layout sem terceira coluna vazia quando o CRM estiver ausente;
- briefing contextual visível apenas na fase `briefing`;
- exemplo específico do nível com falas identificadas como vendedor e lead;
- troca de nível autenticada enviada com fase `briefing`;
- reset de mensagens, input, paciência, CRM, telemetria temporária e ID de sessão
  após sucesso;
- preservação integral do contexto quando a troca falhar;
- troca de fase sem reset da tentativa.

A verificação final inclui suíte unitária completa, TypeScript, ESLint, build de
produção e um fluxo autenticado no navegador alternando entre um nível sem CRM
e um nível com CRM.
