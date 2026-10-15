# QA do design system

**final result: passed**

## Ajustes da arena de 15/10/2026

- Painéis alinhados pelo topo: o painel lateral ocupa a altura do conteúdo,
  sem acompanhar os 680px mínimos do chat.
- Títulos usam Inter Tight; a arena mantém um único `h1`, com o título do
  nível em `h2`. Seletores, textarea e campos do CRM usam os componentes
  compartilhados do design system.
- O nome do boss aparece somente na fase `boss`; nas demais fases, o painel
  apresenta a fase atual.
- Colunas e mensagens podem encolher e quebrar conteúdo longo. A largura
  mínima fixa do body foi removida para evitar overflow em 320px com scrollbar.
  Navegação compacta até tablet mantém os três destinos visíveis.

Inspeção no navegador da arena autenticada em Nível 1 / Simulação: 320, 390,
768, 1024 e 1440px, sem overflow horizontal da página ou da navegação.
Em 1440px, o painel lateral mede 280 × 328px e o chat, 948 × 680px.
Fontes confirmadas por estilos computados. O seletor de níveis abre dentro
da tela em 320px; abrir e fechar a lista preservou a jornada.

Capturas locais em `.codex/design-qa/arena-320.jpg`, `arena-mobile.jpg` e
`arena-desktop.jpg`. A aba original e seu rascunho foram preservados.

Validação: lint, TypeScript e build; 356 testes unitários em 57 arquivos e
6 cenários E2E de demonstração. Os testes dos seletores cobrem teclado,
persistência bem-sucedida e falha sem alteração da seleção. A suíte
autenticada que grava no Supabase não foi executada; CRM de níveis 4 e 5
foi coberto pelos testes unitários, sem inspeção visual desses estados.
Nenhuma mensagem foi enviada, nenhum dado remoto foi alterado e o `.env`
foi preservado. As correções funcionais do plano de remediação permanecem
fora desta entrega visual.

## Refinamento de 14/10/2026

O refinamento atual aplica header fixo, menos texto, ilustrações originais,
raios menores, ícones neutros e remoção da fonte mono e de tokens sem uso.
Os registros a partir de “Aplicação inicial da referência” são históricos;
esta seção descreve a implementação atual.

- Header público: 80px no desktop e 112px no mobile; interno: 80px e 128px.
  Conteúdo começa após a altura reservada. No desktop, a âncora de evidências
  ficou a 104px do topo, abaixo do header de 80px. Navegação pública mobile
  permaneceu contida em duas linhas mesmo em 320px.
- Cards: 16px; campos e popovers: 12px; destaques e base do header: 20px.
- Ilustrações transparentes de conversa, CRM e evolução aplicadas à landing;
  conversa também aparece no acesso e no onboarding. Os três WebPs somam
  271 KiB. Imagens responsivas carregaram corretamente por `next/image`;
  no desktop de 1440px/DPR 1, o browser selecionou versões de 640px.
- Fonte computada: Inter no corpo, Inter Tight nos títulos, pesos preservados.
  Token mono ausente; números, código e dados usam sans.
- Ícones computados: `#646463` em claro/amarelo e `#c6c6c1` em carvão.
  Ícones do link atual e de CTAs amarelos usam o cinza escuro.
- Landing e acesso têm copy reduzida; instruções, formulários e avaliação
  acadêmica permanecem funcionais.

### Quebras e responsividade

Inspeção das linhas renderizadas de títulos, parágrafos, labels, legendas,
descrições e listas de dados, combinada com capturas do navegador:

| Tela | Larguras CSS conferidas | Resultado |
| --- | --- | --- |
| Landing | 320, 390, 768, 1024, 1440px | Sem palavra órfã final ou overflow da página |
| Acesso | 320, 390, 768, 1024, 1440px | Sem palavra órfã final ou overflow da página |
| Dashboard | 320, 390, 768, 1024, 1440px | Sem palavra órfã final ou overflow da página |
| Configuração | 320, 390, 768, 1024, 1440px | Sem palavra órfã final ou overflow da página |
| Onboarding inicial | 320px | Ilustração e controles visíveis; sem palavra órfã final |

Correções motivadas pela inspeção: escala do hero em 320px, duas linhas
estáveis no header público, reserva maior para navegação interna mobile,
grade do dashboard com menos colunas em tablet. Conteúdo dinâmico mantém `text-wrap: pretty`; textos de
usuários e payloads não são modificados para fins de layout.

### Capturas e validação

Capturas atuais em `.codex/design-qa/`, ignoradas pelo Git:
`refinement-desktop.png`, `refinement-desktop-full.png`,
`refinement-mobile.png`, `refinement-evidence-desktop.png`,
`refinement-config-mobile.png` e
`refinement-auth-mobile.png`.

- Lint, TypeScript e build passaram após os ajustes finais.
- 363 testes unitários passaram; 6 cenários E2E passaram em desktop e mobile.
- O teste do onboarding cobre navegação, disponibilidade de controles,
  revisão dos cards e preenchimento; assertions antigas de copy e CSS
  foram removidas conforme `AGENTS.md`.
- Prompts, caminhos e proveniência: [`illustrations.md`](illustrations.md).
- Fallow e integrações reais não foram executados nesta tarefa visual.
- `.env` preservado, nenhuma publicação ou commit.

## Aplicação inicial da referência

Aplicação da linguagem visual de Aelixa ao produto SDR existente, conforme
`design.md`, preservando os fluxos do briefing e mantendo o nome indefinido.
Esta comparação avalia o design system; conteúdo, fotografias, identidade e
estrutura comercial da agência não são o alvo de reprodução.

- Fonte visual: <https://aelixa.webflow.io/>.
- Implementação: <http://127.0.0.1:3200/> em modo de demonstração local.
- Capturas locais, ignoradas pelo Git: `.codex/design-qa/`.
- Desktop: viewport CSS 1440 × 1000, DPR 1; fonte e implementação exportadas
  pelo browser em 1425 × 990 pixels.
- Mobile: viewport CSS 390 × 844, DPR 1; fonte e implementação exportadas
  pelo browser em 375 × 812 pixels.
- Normalização: pares com dimensões iguais, sem reescala adicional. A montagem
  coloca os arquivos lado a lado. O recorte de tipografia preserva os pixels.
- Estado: início da landing, sem menu aberto e com animações concluídas.

Comparações abertas e inspecionadas juntas:

- `comparison-desktop.png`: fonte à esquerda e implementação à direita.
- `comparison-mobile.png`: mesma ordem, mesma dimensão de captura.
- `comparison-typography.png`: navegação, headline e texto de apoio.
- `landing-desktop-full.png`: ritmo e composição de todas as seções.

Também foram inspecionados `auth-desktop.png`, `auth-mobile.png`,
`dashboard-desktop.png`, `dashboard-mobile.png`, `simulator-desktop.png` e
`simulator-mobile.png`. Dashboard e simulador usam os dados fictícios já
existentes no projeto, com integrações externas desabilitadas somente no
processo da prévia. O `.env` não foi alterado nesta tarefa.

## Superfícies de fidelidade

| Superfície | Resultado observado |
| --- | --- |
| Fontes e tipografia | Inter no corpo e Inter Tight nos títulos, confirmadas por estilos computados; títulos de 64px no desktop e escala de 40px no mobile |
| Ritmo e layout | Hero centralizado, painéis arredondados, alternância entre claro e carvão, ações em pílula e margens consistentes; sem overflow horizontal da página nos estados conferidos |
| Cores e tokens | Carvão `#242424`, amarelo `#f1ba35`, fundo claro e texto secundário legível; campos permanecem brancos independentemente do modo escuro do sistema |
| Imagens e ícones | Sem retratos, avatares ou cópia de identidade da referência, respeitando o briefing; ícones da biblioteca Lucide existente |
| Conteúdo | Proposta, método, trilha, demonstração de chat/CRM e evidências continuam pertencendo ao produto SDR; sem métricas de clientes inventadas |

Diferenças intencionais: o hero tem a quantidade de linhas exigida pela copy
do produto; as fotografias da referência dão lugar à demonstração textual do
simulador; CTAs e links seguem as rotas reais. No mobile, a navegação pública
fica em uma segunda linha acessível e o login prioriza o formulário. O cinza
claro de alguns títulos da referência foi escurecido para contraste.

## Iterações e correções

1. **P1 — Campos indevidamente escuros.** A primeira inspeção encontrou
   backgrounds de input e tab com `input/30`, ativados pelo tema escuro do
   sistema. A variante dark foi vinculada explicitamente à classe `.dark`;
   o documento permanece claro. Pós-correção: campo de email computado como
   `rgb(255, 255, 255)`, verificado nas capturas de autenticação.
2. **P2 — Cabeçalho mobile em três linhas.** A primeira captura tinha 164px
   de cabeçalho e separava a ação da marca. Tipografia da descrição e padding
   foram ajustados. Pós-correção: 116px, com marca e CTA na primeira linha;
   evidência em `landing-mobile.png`.
3. **P2 — Formulário abaixo do painel de apresentação.** A ordem inicial
   empurrava os campos para baixo no mobile. O formulário passou a vir primeiro
   nesse breakpoint, mantendo a composição desktop; ver `auth-mobile.png`.
4. **P2 — Amarelo em texto sobre fundo claro.** Hints e ícones antigos que
   consumiam primary passaram ao token âmbar de contraste. Barras essenciais
   usam foreground ou cores de estado; amarelo permanece como superfície de
   ação com texto escuro.
5. **Acessibilidade — Valor de progresso ausente.** O teste de contrato
   identificou `aria-valuenow` ausente no Progress. O valor agora chega ao
   componente Radix e é exposto corretamente. O teste falhou antes da correção
   e passou depois.

As comparações finais não apresentaram diferenças P0/P1/P2 pendentes dentro
do escopo de aplicação do design system.

## Interações e acessibilidade verificadas

- CTA de cadastro, tabs de entrar/criar conta e validação nativa de email.
- Âncora de evidências, navegação para dashboard e filtro de datas.
- Entrada no simulador, modal inicial e avanço para a próxima etapa.
- Destinos da navegação interna, estado atual e link para início.
- Foco visível no onboarding; valor acessível da barra de progresso.
- Redução de movimento: animação e transição computadas em `0.001s`.
- Console da prévia sem erros. O aviso de smooth scrolling foi resolvido
  com o atributo recomendado pelo Next.js. O aviso de hidratação provocado
  pela ocultação do caret durante screenshots E2E foi eliminado usando
  `caret: "initial"`; os dois cenários de dashboard foram repetidos sem aviso.

Contrastes dos pares principais, calculados pela luminância relativa WCAG:

| Par | Contraste |
| --- | --- |
| Texto principal / fundo | 14,74:1 |
| Texto secundário / fundo | 5,63:1 |
| Texto escuro / botão amarelo | 8,73:1 |
| Texto branco / carvão | 15,52:1 |
| Texto secundário / carvão | 9,05:1 |
| Borda do input / branco | 3,38:1 |
| Foco / fundo claro | 4,81:1 |
| Ênfase âmbar / fundo claro | 5,32:1 |

## Validação técnica e limites

- Lint, TypeScript e build do Next.js passaram.
- 363 testes unitários passaram, com 94,58% de statements e 91,14% de branches.
- 6 cenários E2E passaram, distribuídos entre desktop e mobile.
- Os cenários de dashboard foram repetidos após corrigir a captura do caret.
- Testes que fixavam copy, paleta e arquivos da identidade antiga foram
  removidos; contratos funcionais e de acessibilidade foram preservados.
- Fallow não foi executado nesta tarefa, conforme o critério do `AGENTS.md`.
- Autenticação real, dados de produção e provedores de IA não fazem parte
  desta verificação visual. Nenhum fluxo real de cadastro foi submetido.

## Checklist final

- [x] Tokens e componentes documentados em `design-system.md`.
- [x] Nome do produto mantido vazio e referência separada da identidade.
- [x] Comparação visual conjunta em desktop e mobile.
- [x] Formulários e navegação preservados.
- [x] Critérios de contraste e redução de movimento conferidos.
- [x] Nenhum P0/P1/P2 pendente no escopo.
- [x] Alterações locais, sem commit e sem publicação.
