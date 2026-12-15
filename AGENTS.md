# AGENTS.md

## Referência do projeto

A apresentação do produto, o setup e as decisões de banco estão em
`README.md`; pendências de produto estão em `docs/backlog.md`. Este arquivo
define os padrões de organização e as responsabilidades arquiteturais do
código.

Tokens, componentes e adaptações visuais do produto estão em
`docs/design-system.md`. O nome do produto é **cernify**. Aelixa é somente a
referência visual, não a marca.

## Avisos e feedback visual

- Usar o `Alert` compartilhado de `src/components/ui/alert.tsx` para avisos.
- Em avisos semânticos, aplicar a cor do estado somente ao ícone e à borda:
  `success` para acerto e `destructive` para erro ou resposta a revisar.
- Títulos e descrições devem manter cores neutras, inclusive em erros. Não
  aplicar a cor semântica ao texto inteiro nem sobrescrevê-la nos consumidores.
- Os avisos de resultado devem entrar com uma animação breve de opacidade e
  deslocamento, respeitando `prefers-reduced-motion`. Esse padrão deve ficar
  centralizado no próprio `Alert`.
- Erros gerais de envio de formulário, sem campo específico, usam toast do
  Sonner (`toast.error`) em vez de `Alert` inline. Erros de campo continuam no
  `FieldError` associado ao input.
- Nos toasts, a cor semântica fica somente no ícone. Superfície, borda, título
  e descrição usam as cores neutras padrão. Esse padrão fica centralizado no
  `Toaster` de `src/components/ui/sonner.tsx`, montado uma única vez em
  `src/providers/app-providers.tsx`, antes das páginas, para receber toasts
  disparados na montagem.
- Mensagens de provedores externos, como o Supabase Auth, não devem chegar
  cruas à interface. Mapear os códigos conhecidos para mensagens em português
  e usar um fallback genérico.

## Runtime e dependências

- Usar Node.js `24.18.1`, definido em `.nvmrc`, com npm `11.16.0`.
- Executar `nvm use` antes de instalar dependências ou validar o projeto.
- Manter versões exatas em `package.json` e preservar o `package-lock.json`.
- Componentes de registries do shadcn, como `@magicui` e `@react-bits`, podem
  instalar dependências com ranges próprios e rebaixar versões já fixadas.
  Depois de todo `shadcn add`, revisar o diff de `package.json` e
  `package-lock.json`, restaurar versões exatas e manter a versão atual da
  dependência, ajustando o componente quando ele depender de uma linha antiga.
- Atualizar dependências como uma matriz compatível, validando tipos, lint,
  testes unitários, build, árvore de peers e `npm audit`.
- Manter `@types/node` na linha 24 para corresponder ao runtime.
- Manter ESLint 9 enquanto os plugins de `eslint-config-next` não suportarem
  ESLint 10.
- Manter TypeScript 6 enquanto o TypeScript-ESLint usado pelo Next não
  suportar TypeScript 7.
- Preservar os overrides de `postcss` e `sharp` enquanto a versão atual do
  Next.js não resolver versões transitivas seguras desses pacotes.
- Preservar o override de `katex` enquanto Streamdown e Mermaid não resolverem
  uma versão transitiva segura desse pacote.
- Não usar Node.js 20 neste projeto.

## Estrutura de pastas

A estrutura de referência dentro de `src` é:

```text
src/
├── app/
│   ├── layout.tsx
│   ├── (public)/
│   │   ├── layout.tsx
│   │   └── ...rotas públicas
│   ├── (private)/
│   │   ├── layout.tsx
│   │   └── ...rotas privadas
│   └── api/
├── actions/
├── components/
├── constants/
├── helpers/
├── hooks/
├── lib/
├── providers/
└── types/
```

Os grupos de rotas do Next.js, como `(public)` e `(private)`, organizam o
código sem adicionar esses nomes à URL.

## Organização dos testes

Todos os testes do projeto devem ficar centralizados na pasta `tests/`, fora de
`src/`, dentro de `tests/unit/`:

```text
tests/
└── unit/
```

- `tests/unit/` abriga testes unitários de helpers, actions, hooks, componentes
  e demais unidades isoláveis da aplicação.
- Não criar testes que validem copy, textos literais ou redação da interface,
  nem testes cuja única finalidade seja verificar estilos, classes CSS, tokens
  visuais ou snapshots puramente visuais. Testes de interface devem comprovar
  comportamento, acessibilidade ou contrato funcional observável.
- Não criar testes dentro de `src/`, pastas `__tests__/` ou outras categorias
  diretamente em `tests/`.
- Fixtures, mocks, utilitários e arquivos de apoio devem ficar dentro da
  categoria à qual pertencem, sem criar outra pasta de testes na raiz.
- Código de produção pode ser importado pelos testes; código em `src/` nunca
  deve importar arquivos de `tests/`.

## Layouts e grupos de rotas

### Layout raiz

`src/app/layout.tsx` deve permanecer mínimo e conter somente a estrutura
global obrigatória do Next.js, como `html`, `body`, metadados e estilos
globais. Regras específicas de navegação pública ou privada não devem ficar
nesse arquivo.

### Layout público

`src/app/(public)/layout.tsx` é responsável pelo shell das páginas que não
exigem autenticação, como landing page, login e cadastro. Elementos visuais
compartilhados exclusivamente por essas páginas devem ser compostos nesse
layout.

### Layout privado

`src/app/(private)/layout.tsx` é responsável pelo shell autenticado da
aplicação, como dashboard, contexto da empresa, vendedores, perfil e simulador. Esse limite
deve validar a sessão antes de renderizar conteúdo privado e aplicar a
navegação compartilhada da área autenticada.

As rotas de API em `src/app/api` devem executar suas próprias verificações de
autenticação e autorização. A proteção do layout privado não substitui a
segurança do servidor.

## Responsabilidades por pasta

### `src/hooks`

Abriga hooks React reutilizáveis, como autenticação, feature flags,
breadcrumbs e comportamentos de interface. Hooks devem começar com `use` e
concentrar estado ou efeitos reutilizáveis, sem absorver regras que pertencem
a actions, helpers ou integrações externas.

### `src/actions`

Abriga Server Actions e ações de aplicação. Actions recebem e validam dados,
confirmam autenticação e autorização quando necessário e orquestram helpers e
funções de `lib`. Componentes não devem concentrar esse fluxo de execução.

Arquivos de Server Actions devem declarar `"use server"` e nunca confiar em
dados de tenant, usuário ou papel enviados pelo cliente sem validação no
servidor.

### `src/providers`

Abriga providers pertencentes à aplicação, responsáveis por disponibilizar
contextos e estados transversais, como autenticação, tema e cliente de
consultas. Providers devem compor dependências; regras extensas de negócio ou
processamento de dados devem permanecer fora deles.

Providers fornecidos ou exigidos por bibliotecas externas podem permanecer
junto à integração ou ao componente da biblioteca. Por exemplo, um
`TooltipProvider` exportado pelo shadcn/Radix não precisa ser movido para
`src/providers` apenas por possuir `Provider` no nome.

### `src/helpers`

Abriga funções de processamento de dados da aplicação, como transformação,
normalização, agrupamento, filtragem, cálculo e formatação. Helpers devem ser
preferencialmente puros, determinísticos e independentes de SDKs ou serviços
externos.

### `src/lib`

Abriga funções e adaptadores de interação com bibliotecas, SDKs e serviços
externos, como Supabase, provedores de IA e ferramentas de telemetria.
Essa pasta é a fronteira entre o domínio da aplicação e dependências externas.

Funções que apenas processam dados pertencem a `helpers`, mesmo quando são
usadas por uma integração em `lib`.

### `src/constants`

Abriga valores constantes compartilhados e números mágicos que precisem de
significado explícito. Valores relevantes não devem ficar repetidos ou
espalhados em componentes e actions. Os nomes devem comunicar a unidade ou a
regra representada, principalmente para tempos, limites, níveis, tokens e
percentuais.

O nome correto da pasta é `constants`, não `contants`.

### `src/types`

Abriga tipos, interfaces e aliases TypeScript compartilhados pela aplicação.
Contratos de domínio, payloads e tipos reutilizados entre camadas devem ter
uma fonte única nessa pasta, evitando duplicações e divergências.

## Direção das dependências

- Layouts e componentes compõem a interface e consomem hooks, providers e
  actions.
- Actions validam a entrada e orquestram helpers e integrações de `lib`.
- Helpers processam dados sem depender da interface ou de serviços externos.
- `lib` encapsula bibliotecas e serviços externos sem espalhar detalhes dos
  SDKs pelo restante da aplicação.
- `constants` e `types` podem ser reutilizados pelas demais camadas, mas não
  devem depender de componentes ou layouts.

Ao criar ou mover um arquivo, a pasta deve ser escolhida pela responsabilidade
real do código, e não apenas pelo nome da função ou pelo local de onde ela é
chamada.

## Organização da documentação

Toda documentação Markdown pertencente ao projeto deve ser criada dentro de
`docs/` ou de uma de suas subpastas. Os únicos arquivos Markdown permitidos na
raiz são:

- `AGENTS.md`, com as regras de trabalho e arquitetura para agentes.
- `CLAUDE.md`, como ponto de integração que referencia `AGENTS.md`.
- `README.md`, como apresentação e guia principal do projeto no GitHub.

Não criar outros arquivos Markdown, planos, especificações ou anotações fora
de `docs/`.

Arquivos Markdown de dependências, caches ou ferramentas locais ignoradas pelo
Git, como `node_modules/` e `.agents/`, não fazem parte da documentação do
projeto e não devem ser copiados ou versionados.

## Gates de qualidade do Fallow

O Fallow CLI está instalado como dependência de desenvolvimento na versão
`3.35.0`. Não existe configuração Fallow local neste projeto. Os gates abaixo
foram levantados a partir dos defaults zero-config da versão `2.102.0` e ainda
precisam ser revisados para a linha 3, que também reporta regras de CSS,
supressões adicionadas e dependências de desenvolvimento usadas em produção.

Esses gates são critérios permanentes de implementação e revisão. Não é
necessário executar o Fallow a cada tarefa: devemos escrever o código mirando
esses limites desde o início. O CLI só deve ser executado quando o usuário
solicitar explicitamente uma análise ou quando for necessário atualizar estes
gates após uma mudança de versão.

Fallow não substitui TypeScript, ESLint, testes ou o build do Next.js. Essas
validações continuam necessárias de acordo com o risco da mudança.

### Como interpretar e aprovar os gates

Os valores numéricos abaixo são limites de detecção da versão instalada, não
metas isoladas de qualidade. Ficar abaixo de um limite de complexidade, por
exemplo, não compensa um ciclo de dependência, código morto ou uma violação de
fronteira arquitetural.

O significado das severidades de regras é:

- `error`: a ocorrência faz a análise falhar e precisa ser corrigida antes da
  entrega.
- `warn`: a ocorrência é reportada, mas não falha o Fallow por padrão. Neste
  projeto, código novo não deve criar warnings sem justificativa explícita.
- `off`: a regra não é executada e sua ausência no relatório não comprova que o
  problema não existe.

Consideramos atendidos os critérios Fallow quando a mudança não introduz:

- Nenhum finding de regra configurada como `error`.
- Nenhuma função com complexidade ciclomática acima de `20`, complexidade
  cognitiva acima de `15` ou CRAP maior ou igual a `30`.
- Nenhuma nova família de duplicação que atenda aos critérios de detecção
  descritos abaixo.
- Nenhum warning novo sem justificativa técnica registrada.

A nota de saúde, as faixas de tamanho e as faixas de quantidade de parâmetros
são indicadores de risco. Elas não são gates binários enquanto o projeto não
configurar uma nota mínima ou um limite explícito para essas métricas.

### Gate de severidade `error`

Não introduzir nenhuma ocorrência nova das regras que falham o gate:

- `unused-files`, `unused-exports`, `unused-types` e `unused-dependencies`.
- `unused-enum-members` e `unused-class-members`.
- `unresolved-imports`, `unlisted-dependencies` e `duplicate-exports`.
- `circular-dependencies` e `boundary-violation`.
- `unresolved-catalog-references` e `misconfigured-dependency-overrides`.
- `route-collision` e `dynamic-segment-name-conflict`.

### Gate de severidade `warn`

Warnings não falham o gate padrão, mas código novo não deve criar novos
warnings sem justificativa registrada:

- `unused-dev-dependencies` e `unused-optional-dependencies`.
- `unused-store-members`, `unprovided-injects` e `unrendered-components`.
- `unused-component-props`, `unused-component-emits`,
  `unused-component-inputs` e `unused-component-outputs`.
- `unused-svelte-events`, `unused-server-actions` e
  `unused-load-data-keys`.
- `type-only-dependencies`, `test-only-dependencies` e `re-export-cycle`.
- `stale-suppressions`, `unused-catalog-entries`, `empty-catalog-groups` e
  `unused-dependency-overrides`.
- `policy-violation`, `invalid-client-export`,
  `mixed-client-server-barrel` e `misplaced-directive`.

### Regras desativadas por padrão

As regras abaixo não participam do gate zero-config e não devem ser tratadas
como se tivessem sido validadas pelo Fallow:

- `private-type-leaks`, `prop-drilling`, `thin-wrapper` e
  `duplicate-prop-shape`.
- `coverage-gaps`, `feature-flags` e `require-suppression-reason`.
- `security-client-server-leak` e `security-sink`.

Mesmo desativadas, vazamento de segredos entre servidor e cliente, prop
drilling excessivo e componentes sem responsabilidade real continuam sendo
problemas arquiteturais a evitar durante implementação e revisão.

### Gate de complexidade

#### Como as métricas são calculadas

- Complexidade ciclomática começa em `1` e soma `1` para cada caminho de
  decisão. O Fallow conta `if`, `else if`, laços, `catch`, cada `case` não
  default, ternário, `&&`, `||`, `??`, atribuições lógicas e optional chaining
  (`?.`). Ela representa a quantidade de caminhos independentes que precisam
  ser compreendidos e testados.
- Complexidade cognitiva começa em `0` e mede o esforço de leitura. Estruturas
  de controle somam `1` mais a profundidade de aninhamento; `else`, `else if` e
  mudanças em sequências de operadores lógicos também adicionam peso. Por isso,
  condicionais aninhadas custam mais do que guard clauses equivalentes.
- Em componentes e hooks React reconhecidos, cada chamada de hook soma `1` à
  complexidade cognitiva. Em componentes que renderizam JSX, cada prop
  desestruturada além das primeiras `4` também soma `1`. A profundidade do JSX,
  sozinha, é apenas contexto descritivo e não aumenta a complexidade.
- CRAP combina complexidade ciclomática (`CC`) e cobertura da função pela
  fórmula `CC² × (1 - cobertura/100)³ + CC`. Com `100%` de cobertura, o CRAP é
  igual à CC; sem cobertura, é `CC² + CC`. Assim, uma função com CC `5` e sem
  cobertura tem CRAP `30` e já falha o gate.

Quando existe relatório Istanbul, o Fallow usa a cobertura de statements da
função. Sem Istanbul, ele estima `85%` para um export referenciado por testes,
`40%` para uma função em arquivo alcançável por testes e `0%` para arquivo não
alcançável por testes. Essa estimativa não substitui a evidência de testes reais.

#### Limites que fazem o gate falhar

- Complexidade ciclomática máxima: `20`. Acima de `20`, a função é reportada.
- Complexidade cognitiva máxima: `15`. Acima de `15`, a função é reportada.
- CRAP deve permanecer abaixo de `30`. Valores maiores ou iguais a `30` são
  reportados e fazem o gate falhar.

Todo finding já representa violação do gate. A severidade apenas prioriza o
tamanho do risco, usando a pior faixa atingida entre as métricas:

- `moderate`: ciclomática `21–29`, cognitiva `16–24` ou CRAP `30–49,9`.
- `high`: ciclomática `30–49`, cognitiva `25–39` ou CRAP `50–99,9`.
- `critical`: ciclomática a partir de `50`, cognitiva a partir de `40` ou CRAP
  a partir de `100`.

O `crapRefactorBand` padrão de `5` não é outro limite de falha. Ele apenas faz
um finding causado somente por CRAP também sugerir refatoração quando a
ciclomática está a até `5` pontos do teto (`>= 15`) e a cognitiva está em pelo
menos metade do teto (`>= 7`).

Funções devem ser pequenas e ter uma responsabilidade clara. Em vez de usar
supressões para acomodar complexidade, extrair validações, cálculos e
orquestrações para a camada arquitetural correspondente. Exceções de limite
por arquivo ou função só podem existir com justificativa explícita.

#### Faixas auxiliares de risco

Essas faixas compõem os sinais de saúde, mas não falham o gate isoladamente:

- Tamanho de função: baixo risco entre `1–15` linhas, médio entre `16–30`, alto
  entre `31–60` e muito alto acima de `60`.
- Parâmetros: baixo risco entre `0–2`, médio entre `3–4`, alto entre `5–6` e
  muito alto a partir de `7`.
- A lista de funções grandes só aparece quando pelo menos `3%` das funções têm
  mais de `60` linhas.

Ao criar código, mirar preferencialmente as faixas de baixo risco. Uma função
fora delas exige avaliação de coesão e legibilidade, mas só viola o gate
numérico de complexidade se ultrapassar os limites anteriores.

### Gate de duplicação

O Fallow tokeniza a AST, portanto espaços e comentários não participam da
comparação. No modo `mild` atual, identificadores e valores literais são
preservados; nessa versão, `mild` e `strict` são equivalentes. Os outros modos,
caso adotados futuramente, mudam o critério: `weak` ignora valores de strings e
`semantic` ignora identificadores e todos os valores literais para encontrar
clones estruturais renomeados.

Os critérios zero-config para uma família entrar no relatório são:

- Detecção habilitada em modo `mild`.
- Cada bloco precisa ter no mínimo `50` tokens e `5` linhas.
- O mesmo bloco precisa aparecer pelo menos `2` vezes.
- Imports e reexports estáticos são desconsiderados na comparação.
- Padrões gerados por frameworks são ignorados por padrão.
- Duplicação no mesmo diretório e entre diretórios é analisada.
- Comparação cruzada entre JavaScript e TypeScript fica desativada.
- O percentual é `linhas duplicadas únicas ÷ total de linhas × 100`, evitando
  contar duas vezes linhas sobrepostas.
- O threshold percentual padrão é `0`, e no Fallow isso significa ausência de
  limite percentual capaz de falhar o CI, não uma exigência de `0%` de
  duplicação.

Como não existe threshold percentual ativo, o critério deste projeto é de
regressão: código novo não deve criar uma família que seria reportada pelos
limites acima. Lógica repetida de domínio, validação, transformação ou
integração deve ser consolidada em `helpers`, `actions`, `lib` ou componentes
compartilhados conforme a responsabilidade. Repetições pequenas abaixo dos
limites ainda devem ser avaliadas semanticamente; o detector não enxergá-las
não as torna automaticamente adequadas.

### Gate de saúde e regressão

O zero-config não define uma nota mínima para `health --min-score` nem escolhe
automaticamente entre auditoria `new-only` e `all`. Assim, não afirmar que uma
nota ou auditoria passou sem executar a ferramenta.

Quando solicitada com `--score`, a nota de saúde começa em `100` e subtrai
penalidades das métricas disponíveis. Métricas ausentes não penalizam a nota.
Ela considera código morto, complexidade crítica, percentil 90 de complexidade,
manutenibilidade, hotspots, dependências não usadas, ciclos, funções acima de
`60` linhas, acoplamento e duplicação. Índice de manutenibilidade abaixo de
`70` é classificado como baixo; a penalidade de duplicação na nota começa acima
de `5%`.

As notas seguem estas faixas:

- `A`: `85–100`.
- `B`: `70–84,9`.
- `C`: `55–69,9`.
- `D`: `40–54,9`.
- `F`: abaixo de `40`.

Essas faixas explicam o resultado do score, mas nenhuma delas aprova ou reprova
este projeto enquanto não houver `min-score` configurado. O gate efetivo
continua sendo a ausência de regressões e de findings definidos nas seções
anteriores.

Como regra de desenvolvimento, toda mudança deve:

- Não reduzir deliberadamente a saúde arquitetural do código.
- Não introduzir erros, warnings, ciclos ou violações de fronteira.
- Não aumentar complexidade ou duplicação quando uma extração simples resolver
  o problema.
- Preservar ou melhorar legibilidade, coesão, testabilidade e isolamento de
  dependências externas.

## Boas práticas obrigatórias de Next.js

O projeto usa Next.js `16.5.1` com App Router. Toda implementação deve seguir
estes gates arquiteturais:

### Server e Client Components

- Usar Server Components por padrão e adicionar `"use client"` somente na
  menor fronteira que realmente precise de hooks, eventos ou APIs do browser.
- Client Components não podem ser funções assíncronas.
- Props enviadas do servidor ao cliente devem ser serializáveis. Converter
  `Date`, `Map`, `Set`, instâncias de classe e estruturas especiais antes de
  atravessar a fronteira.
- Não criar barrels que misturem exports client-side e server-side.
- Diretivas `"use client"` e `"use server"` devem ser as primeiras instruções
  do arquivo.

### Dados, actions e rotas

- Leituras internas devem ocorrer diretamente em Server Components sempre que
  possível, sem round-trip desnecessário por uma API interna.
- Mutações iniciadas pela interface devem preferir Server Actions em
  `src/actions`.
- Route Handlers devem ser usados para webhooks, APIs públicas, integrações
  externas e leituras HTTP que realmente precisem de contrato ou cache HTTP.
- Toda entrada deve ser validada no servidor; autenticação, papel e `tenant_id`
  nunca podem ser confiados a partir do cliente.
- Route Handlers não podem usar hooks React, DOM ou APIs do browser.
- `page.tsx` e `route.ts` não devem coexistir no mesmo segmento de rota.

### APIs assíncronas do Next.js

- Em páginas, layouts, metadata e Route Handlers, `params` e `searchParams`
  devem ser tipados como `Promise` e aguardados.
- `cookies()` e `headers()` devem sempre ser aguardados.
- Usar o runtime Node.js por padrão. Edge só pode ser adotado quando houver
  requisito explícito e todas as dependências forem compatíveis.

### Performance de dados e renderização

- Evitar waterfalls: iniciar operações independentes em paralelo com
  `Promise.all`, composição assíncrona ou Suspense.
- Usar limites de Suspense com fallback significativo para streaming e para
  hooks que causam bailout de renderização.
- `useSearchParams()` exige Suspense em rotas estáticas; `usePathname()` exige
  Suspense em rotas dinâmicas quando não houver geração estática compatível.
- Evitar estado client-side para dados que podem ser obtidos e renderizados no
  servidor.

### Erros e navegação

- Usar `error.tsx`, `global-error.tsx`, `not-found.tsx`, `loading.tsx` e os
  limites de rota adequados em vez de tratamento genérico espalhado.
- `redirect()`, `permanentRedirect()`, `notFound()`, `forbidden()` e
  `unauthorized()` não devem ser engolidos por `try/catch`; chamar fora do
  bloco ou relançar erros internos do Next.js.
- Usar `next/link` para navegação interna.

### Fontes, metadata e scripts
- Usar `next/font` e carregar fontes uma única vez em layout ou módulo
  compartilhado; não usar links ou `@import` para Google Fonts.
- Metadata estática ou `generateMetadata` deve existir apenas em Server
  Components. Preferir convenções de arquivo para ícones, Open Graph,
  sitemap, robots e manifest.
- Usar `next/script` para scripts externos; scripts inline precisam de `id` e
  estratégia de carregamento apropriada.

### Bundle e hidratação

- Bibliotecas que dependem de `window`, `document` ou `localStorage` devem
  ficar em fronteiras client-side e, quando necessário, usar import dinâmico
  com SSR desativado.
- Não adicionar polyfills já fornecidos pelo Next.js.
- Não produzir HTML inválido nem valores não determinísticos durante SSR,
  como `Math.random()`, horário local ou APIs do browser.
- Para IDs estáveis entre servidor e cliente, usar `useId`.
- CSS deve ser importado pelo sistema de módulos do Next.js, não por tags
  `<link>` manuais.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
