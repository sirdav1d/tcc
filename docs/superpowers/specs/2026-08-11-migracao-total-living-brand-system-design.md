# Migração total para o Living Brand System

**Data:** 11 de agosto de 2026  
**Status:** desenho aprovado para planejamento  
**Repositório de destino:** `sirdav1d/tcc`  
**Fonte canônica visual:** `sirdav1d/tcc-design`  
**Commit de referência inicial:** `bd25ee2901136cf46bb57100d563ec203c2dbeb8`

## 1. Objetivo

Migrar integralmente a expressão visual, o sistema de componentes, a estética e
a estratégia de linguagem do produto TCC para o Living Brand System documentado
em `tcc-design`.

A migração altera a forma, não a função. Autenticação, autorização, regras de
tenant, persistência, progressão pedagógica, simulação, CRM, analytics,
telemetria, TAM e exportação acadêmica devem conservar seus comportamentos e
contratos atuais.

## 2. Fonte de verdade

O repositório `tcc-design` deixa de ser apenas uma referência visual e passa a
ser a fonte canônica para:

- tokens de cor, tipografia, espaçamento, raios, sombra e movimento;
- código dos componentes shadcn/Radix já estilizados;
- variantes, tamanhos, estados e atributos `data-*`;
- animações de entrada, saída, navegação e mudança de estado;
- regras de acessibilidade e redução de movimento;
- personalidade, voz, tom, vocabulário e sistema de imagens;
- padrões de composição e aplicações de produto.

O código canônico será integrado ao TCC de forma literal sempre que os dois
runtimes forem compatíveis. Adaptações são permitidas apenas quando exigidas
pela passagem de Vite para Next.js, especialmente:

- `next/font` no lugar do carregamento de fonte usado pelo site Vite;
- diretivas `"use client"` na menor fronteira necessária;
- imports, aliases e convenções do App Router;
- separação entre Server e Client Components;
- navegação interna com `next/link`;
- preservação das APIs públicas já consumidas pelo produto.

Não serão usados submodule, pacote privado ou publicação npm nesta migração. O
código ficará integrado ao repositório TCC e será rastreado por uma matriz de
origem e destino.

## 3. Princípios invariáveis

1. A função atual de cada tela e componente deve ser preservada.
2. O código de `tcc-design` prevalece sobre interpretações visuais locais.
3. Componentes específicos do produto devem compor primitives canônicos.
4. Estilos locais só podem representar regras exclusivas do domínio.
5. Toda mudança de estado relevante deve apresentar feedback consistente.
6. Movimento deve explicar estado, hierarquia ou continuidade espacial.
7. Cor nunca será o único meio de comunicar significado.
8. A aplicação continuará acessível por teclado e compatível com redução de
   movimento.
9. A migração deve manter as fronteiras arquiteturais definidas em `AGENTS.md`.
10. Nenhuma etapa criará commits ou worktrees.

## 4. Fundamentos visuais

### 4.1 Cores

A paleta usa:

- marfim quente como papel principal;
- marfim secundário e superfície elevada para organização;
- azul profundo como tinta principal;
- azul-marinho para ações e superfícies invertidas;
- latão como detalhe controlado em ícones, linhas e destaques;
- cores semânticas próprias para sucesso, informação, atenção e erro.

Preto e branco puros não fazem parte da identidade. Latão não será usado como
ação principal, superfície dominante, texto de corpo ou label pequeno. A cor de
borda não será usada como texto, estado ou foco.

### 4.2 Tipografia

Geist será a única família tipográfica do produto, carregada uma vez pelo
layout raiz com `next/font`. A escala canônica é:

- Display: 56/64 no desktop e 40/48 no mobile;
- Título 1: 44/52 no desktop e 36/44 no mobile;
- Título 2: 32/40 no desktop e 28/36 no mobile;
- Título 3: 24/32 no desktop e 22/30 no mobile;
- Corpo: 16/26;
- Label: 12/16, semibold, caixa alta e tracking de `0.12em`.

### 4.3 Espaçamento, forma e superfície

A escala de espaçamento segue 4, 8, 12, 16, 24, 32, 48 e 64 px. Controles usam
raio de 4 px, elementos flutuantes 6 px e superfícies 8 px. Sombras ficam
restritas a superfícies elevadas. O grid estrutural pode aparecer em fundos e
composições editoriais, nunca dentro de componentes operacionais.

### 4.4 Movimento

Os tempos canônicos são:

- rápido, 200 ms: controles e mudanças pequenas;
- base, 250 ms: conteúdo, menus e navegação;
- lento, 300 ms: dialogs, painéis e transições maiores;
- blur, 8 px: entrada e saída de superfícies.

A curva padrão é `cubic-bezier(0.22, 1, 0.36, 1)`. Os estados do Radix e os
atributos `data-active`, `data-open`, `data-enter` e `data-motion` comandam as
animações. `prefers-reduced-motion` reduz animações e transições a 1 ms e remove
deslocamento e blur.

## 5. Arquitetura de componentes

O produto preservará shadcn e Radix como base. Os componentes canônicos serão
organizados nas categorias definidas pelo catálogo de `tcc-design`:

- ações: Button, Button Group, Toggle e Toggle Group;
- formulários: Input, Textarea, Select, Combobox, Checkbox, Radio Group, Switch,
  Slider, Calendar, Date Picker e Form;
- navegação: Sidebar, Breadcrumb, Tabs, Navigation Menu, Dropdown Menu,
  Pagination e Command;
- exibição: Card, Badge, Avatar, Accordion, Collapsible, Separator, Progress e
  Carousel;
- dados: Table, Data Table, Metric Card, Chart, Sorting e Filters;
- feedback: Alert, Sonner, Skeleton, Spinner, Empty State e Tooltip;
- overlays: Dialog, Alert Dialog, Sheet, Drawer, Popover, Hover Card e Context
  Menu.

Cada primitive deve manter o mesmo código de estrutura, variantes, tamanhos,
estados, foco e movimento do repositório canônico, ressalvadas as adaptações de
runtime listadas na seção 2.

### 5.1 Composições de produto

Chat, CRM, barra de paciência, trilha de níveis, boss fights, cartões de
analytics, configuração comercial e exportação acadêmica não serão copiados do
catálogo como primitives. Eles serão tratados como composições de domínio que
usam os componentes canônicos sem redefinir sua linguagem visual.

## 6. Layouts e experiências

### 6.1 Estrutura global

O layout raiz permanece mínimo. Tokens, Geist e estilos globais são carregados
uma única vez. Shells público e privado mantêm suas responsabilidades atuais.
Loading, erro, not-found e estados vazios usam a mesma linguagem de superfície,
tipografia e feedback.

### 6.2 Aquisição e autenticação

A landing page passa a comunicar preparação comercial de forma concreta. A
narrativa segue a sequência treinar, acompanhar, avaliar e decidir. Login e
cadastro usam os formulários canônicos sem alterar autenticação, callback ou
redirecionamento.

### 6.3 Gestão

Dashboard, analytics, configuração, auditoria e TAM serão apresentados como
ferramentas de acompanhamento e decisão. Gráficos usam a paleta semântica do
Living Brand System, texto alternativo e leitura textual equivalente.

### 6.4 Treinamento SDR

Nível 0, trilha, chat, CRM, paciência, simulação e boss fights preservam sua
lógica. A nova composição enfatiza prática guiada, progresso visível e critérios
claros. O streaming deve distinguir visual e textualmente os estados de geração,
resposta parcial, conclusão, interrupção e falha.

## 7. Estratégia de copy

A marca fala com frases diretas, contexto comercial e termos concretos. O
vocabulário principal será aplicado pela intenção da interface:

- treinar: iniciar ou continuar uma prática;
- acompanhar: consultar progresso e evidências;
- avaliar: compreender critérios, feedback e resultado;
- decidir: interpretar prontidão e definir próximos passos.

A copy deve evitar linguagem genérica de RH, promessas vagas, jargão sem
explicação e tom excessivamente promocional. Termos acadêmicos e técnicos podem
permanecer quando necessários, acompanhados de linguagem clara para o usuário.

Mensagens de erro devem explicar o ocorrido e indicar o próximo passo quando
possível. Labels descrevem o dado ou a ação; placeholder nunca substitui label.

## 8. Estados e feedback

Todo componente interativo deve especificar hover, foco, pressionado,
selecionado, expandido, carregando, sucesso, atenção, erro e desabilitado quando
esses estados se aplicarem.

As regras são:

- mudanças pequenas animam cor, borda e sombra;
- trocas de conteúdo animam opacidade, deslocamento curto e blur;
- loading estrutural usa Skeleton;
- atividade curta usa Spinner;
- feedback persistente usa Alert próximo ao contexto;
- feedback transitório usa Sonner;
- overlays não serão empilhados;
- estados sem conteúdo explicam a ausência e oferecem uma ação útil;
- progresso, paciência e CRM combinam texto, forma, ícone e cor.

## 9. Ondas de migração

### Onda 1 — Fundamentos e primitives

Integrar tokens, Geist, movimento, foco, estados, utilities e todos os primitives
necessários. Criar a matriz de origem e destino.

### Onda 2 — Estrutura global

Migrar layouts, navegação, App Shell, loading, erros, not-found e estados vazios.

### Onda 3 — Aquisição e acesso

Migrar landing page, autenticação e copy pública.

### Onda 4 — Gestão

Migrar dashboard, analytics, configuração comercial, auditoria e TAM.

### Onda 5 — Treinamento

Migrar Nível 0, trilha, simulação, chat, CRM, paciência, boss fights e feedback
pedagógico.

### Onda 6 — Polimento integral

Revisar responsividade, acessibilidade, imagens, conteúdo extenso, redução de
movimento, consistência de estados e copy em todas as rotas.

Cada onda depende das anteriores e deve terminar com o produto funcional.

## 10. Governança e sincronização

Será criado um documento de sincronização com:

- commit canônico consultado;
- arquivo de origem no `tcc-design`;
- arquivo de destino no TCC;
- tipo de integração: cópia literal, adaptação de runtime ou composição de
  produto;
- justificativa de cada diferença;
- data da última comparação.

Atualizações futuras do design system serão avaliadas por diff de código. O TCC
não deve alterar silenciosamente um primitive canônico. Mudanças necessárias ao
produto devem ser avaliadas primeiro no `tcc-design` quando representarem uma
regra geral do sistema.

## 11. Verificação

### 11.1 Paridade canônica

- comparar tokens, variantes, tamanhos e classes de movimento;
- registrar todas as adaptações de runtime;
- impedir divergências visuais não justificadas.

### 11.2 Regressão funcional

Preservar testes de autenticação, configuração, TAM, Nível 0, simulação, CRM,
progressão, analytics e exportação. Nenhum teste de regra de negócio será
removido apenas por causa da migração visual.

### 11.3 Qualidade visual

Verificar cada rota em desktop e mobile, incluindo:

- estado inicial e conteúdo real;
- loading, vazio, erro e sucesso;
- texto curto e conteúdo extenso;
- foco, teclado e estados desabilitados;
- entrada e saída dos componentes animados;
- redução de movimento;
- screenshots de regressão das jornadas críticas.

### 11.4 Gates técnicos

Executar Node.js 24.18.1 e npm 11.16.0, seguidos de typecheck, lint, testes
unitários, cobertura, build, E2E público, E2E autenticado e Fallow. Verificar
também hidratação, serialização de props e limites Server/Client.

## 12. Critérios de aceite

A migração será considerada concluída quando:

- todas as rotas usarem os fundamentos aprovados;
- todo componente básico vier do código canônico ou estiver documentado como
  composição de produto;
- os estados e movimentos seguirem o Living Brand System;
- a copy adotar o vocabulário e o tom aprovados;
- todas as diferenças em relação ao `tcc-design` estiverem justificadas;
- desktop e mobile estiverem visualmente consistentes;
- acessibilidade e redução de movimento estiverem verificadas;
- nenhuma funcionalidade ou regra de negócio tiver sido alterada;
- typecheck, lint, testes, cobertura, build, E2E e Fallow passarem;
- o documento de sincronização estiver atualizado.

## 13. Fora do escopo

- alterar regras de negócio ou progressão pedagógica;
- alterar contratos do Supabase, Server Actions ou SSE;
- criar tema escuro;
- criar mascote ou linguagem visual paralela;
- transformar `tcc-design` em pacote npm nesta fase;
- reorganizar áreas do produto sem necessidade visual comprovada;
- adicionar funcionalidades que não existam no produto atual.

