# Pipeline de CI com cobertura funcional de 90%

## Contexto

O projeto ainda não possui workflows do GitHub Actions. A validação local usa
Node.js 24.18.1, npm 11.16.0, TypeScript, Vitest com V8 e o build do Next.js.
Na medição de 15 de agosto de 2026, os 239 testes unitários passaram, mas a
cobertura global de todo o diretório `src` ficou em 73,91% de statements,
65,59% de branches, 71,86% de functions e 74,8% de lines.

O repositório é privado e o plano atual do GitHub não disponibiliza branch
protection ou rulesets. A pipeline deve sinalizar falhas, mas não será tratada
como bloqueio técnico de merge enquanto essa limitação permanecer.

## Objetivos

- Executar validação de tipos, cobertura e build no GitHub Actions.
- Exigir pelo menos 90% em statements, branches, functions e lines do código
  funcional.
- Elevar a cobertura real com testes de comportamento, acessibilidade,
  autorização, estado e contratos observáveis.
- Usar as versões de Node.js e npm definidas pelo projeto e instalar
  dependências exclusivamente pelo lockfile.
- Manter nomes de jobs estáveis e resultados independentes para facilitar o
  diagnóstico de falhas.

## Fora de escopo

- Configurar branch protection, rulesets ou tornar o repositório público.
- Adicionar deploy, lint, E2E público ou E2E autenticado à pipeline solicitada.
- Criar testes que validem copy, textos literais, classes CSS, tokens visuais,
  snapshots puramente visuais ou aparência.
- Reduzir o threshold para acomodar a cobertura atual.

## Escopo da cobertura

A instrumentação parte de `src/**/*.{ts,tsx}` para que código funcional novo
entre no gate por padrão. Permanecem excluídos arquivos de declaração e
gerados, além das seguintes famílias sem lógica de domínio própria:

- wrappers de rota do App Router chamados `page.tsx`, `layout.tsx`,
  `loading.tsx`, `error.tsx`, `global-error.tsx` e `not-found.tsx`;
- primitives visuais em `src/components/ui`;
- componentes estritamente editoriais ou de composição visual em
  `src/components/ai-elements`, `src/components/brand`,
  `src/components/landing` e `src/components/layout`;
- providers de composição sem regra de negócio em `src/providers`;
- tokens editoriais e visuais em `src/constants/brand.ts`.

Continuam no escopo actions, helpers, hooks, integrações em `lib`, proxy,
Route Handlers, validações, telemetria, stores, constantes funcionais e
componentes de admin, autenticação, simulação e TAM que possuam comportamento
da aplicação. Se um arquivo excluído adquirir lógica funcional, essa lógica
deve ser extraída para a camada arquitetural adequada e coberta por testes.

Os thresholds globais do Vitest serão definidos em 90 para `statements`,
`branches`, `functions` e `lines`. Os thresholds isolados hoje existentes para
helpers de autenticação e pedagogia serão removidos porque o gate global é mais
abrangente.

## Estratégia de testes

Novos testes ficam em `tests/unit` e devem priorizar as áreas funcionais com
lacunas mensuradas, especialmente:

- autorização, redirects e provisionamento em actions;
- proxy, guards e Route Handlers;
- transições pedagógicas, CRM e encerramento de simulações;
- hooks de sessão, streaming e progresso;
- stores e adaptadores do Supabase por meio de dublês controlados;
- componentes funcionais por eventos, estado, acessibilidade e efeitos
  observáveis.

Renderizar um componente para alcançar suas linhas é aceitável somente quando
o teste comprova um contrato funcional. Asserções sobre texto literal, classe,
cor, espaçamento, token visual ou snapshot não contam como justificativa para
um teste.

## Workflow do GitHub Actions

O arquivo `.github/workflows/ci.yml` será executado em `pull_request` e `push`
direcionados às branches `main` e `develop`. O workflow terá permissão somente
de leitura do conteúdo, cancelamento de execuções obsoletas para a mesma
referência e três jobs independentes:

1. `Typecheck`: checkout, Node pela `.nvmrc`, cache npm, `npm ci` e
   `npm run typecheck`.
2. `Coverage`: o mesmo bootstrap seguido de `npm run test:coverage`.
3. `Build`: o mesmo bootstrap seguido de `npm run build` no modo demo, sem
   segredos de produção.

Os jobs usarão `ubuntu-latest`, `actions/checkout@v6` e
`actions/setup-node@v7`, com o cache vinculado ao `package-lock.json`. Qualquer
comando que retornar código diferente de zero fará seu job e o workflow
falharem.

## Fluxo de falha e diagnóstico

- Erro de TypeScript falha apenas o job `Typecheck`.
- Teste quebrado ou qualquer métrica abaixo de 90% falha o job `Coverage`.
- Erro de compilação ou renderização estática falha o job `Build`.
- Como os jobs são independentes, um resultado não oculta os demais.
- Sem proteção de branch, a falha fica visível no pull request, mas o GitHub
  ainda permite merge manual.

## Verificação

Antes da entrega, executar com Node.js 24.18.1 e npm 11.16.0:

```bash
npm run typecheck
npm run test:coverage
npm run build
```

A implementação estará concluída quando os três comandos terminarem com exit
code zero, o relatório mostrar pelo menos 90% nas quatro métricas do escopo
funcional, o workflow estiver sintaticamente válido e nenhum teste novo violar
as regras de copy e estilos do `AGENTS.md`.
