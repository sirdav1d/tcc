# Plano de implementação: migração total para o Living Brand System

> **Para agentes executores:** SKILL OBRIGATÓRIA: use `superpowers:executing-plans` para implementar este plano tarefa por tarefa no workspace atual, sem commits e sem worktrees. As etapas usam caixas de seleção (`- [ ]`) para acompanhamento.

**Objetivo:** migrar integralmente a forma visual, os componentes básicos, os estados animados, a estética e a copy do TCC para o Living Brand System, preservando todos os comportamentos e contratos atuais.

**Arquitetura:** `tcc-design` no commit `bd25ee2901136cf46bb57100d563ec203c2dbeb8` é a fonte canônica. Tokens e primitives shadcn/Radix são copiados literalmente quando compatíveis; somente fonte, App Router, fronteiras Server/Client, `next/link` e APIs públicas existentes podem receber adaptações documentadas. Telas de produto continuam como composições locais de primitives canônicos. A migração ocorre em seis ondas dependentes, com teste funcional e revisão visual ao final de cada uma.

**Stack técnica:** Node.js 24.18.1, npm 11.16.0, Next.js 16.2.12, React 19.2.8, TypeScript 6.0.3, Tailwind CSS 4.3.3, shadcn 4.16.2, Radix 1.6.7, Recharts 3.10.1, Vitest 4.1.10, Playwright 1.62.1 e Fallow 2.102.0.

## Restrições globais

- A especificação aprovada é `docs/superpowers/specs/2026-08-11-migracao-total-living-brand-system-design.md`.
- Não criar commits, branches ou worktrees.
- Não alterar contratos de `src/actions`, `src/lib/supabase`, `src/app/api`, schemas de persistência, regras pedagógicas, progressão, telemetria ou payloads SSE.
- Não remover testes funcionais para acomodar mudanças visuais. Ajustar somente seletores, copy e expectativas de apresentação.
- Não copiar components do catálogo que não sejam consumidos pelo TCC. Isso evita arquivos e exports mortos e mantém o gate Fallow.
- Não introduzir tema escuro, preto ou branco puros, latão como CTA principal, mascote, linguagem genérica de RH ou uma identidade paralela.
- Manter Server Components como padrão e colocar `"use client"` somente em primitives ou composições que precisem de estado, eventos ou APIs do browser.
- Preservar `package-lock.json`, acrescentar somente a dependência direta realmente necessária nesta migração (`sonner@2.0.7`, exata) e remover a dependência direta `@radix-ui/react-dialog`, que fica órfã quando o Dialog passa a usar o pacote canônico `radix-ui` já instalado.
- Em todos os checkpoints, executar `git status --short` antes de editar e preservar qualquer mudança preexistente.
- Todo comando Node deve começar após:

  ```bash
  source "$NVM_DIR/nvm.sh"
  nvm use
  node --version
  npm --version
  ```

  Resultado obrigatório: Node `v24.18.1` e npm `11.16.0`.

## Contrato de preservação funcional

Antes da primeira alteração, registrar o conjunto de arquivos fora do escopo:

```bash
git diff -- src/actions src/lib/supabase src/app/api src/helpers/game src/lib/simulation
```

Ao final de cada onda, repetir o comando. O resultado não pode ganhar alterações causadas pela migração. Os testes abaixo permanecem como contratos de não regressão:

- autenticação: `auth-actions`, `auth-form`, `auth-guards` e `auth-paths`;
- gestão: `tenant-config-actions`, `tenant-config-audit`, `tam-actions` e analytics;
- treinamento: `level-zero-*`, `simulation-workspace`, `simulation-stream-*`, `game-actions` e `game-routes`;
- E2E autenticado: persistência de configuração, TAM, Nível 0, CRM, boss, recuperação e exportação.

---

# Onda 1 — Fundamentos e primitives

## Tarefa 1 — fixar a origem canônica, a linguagem e a matriz de sincronização

**Arquivos:**

- Criar: `src/constants/brand.ts`
- Criar: `docs/design-system-sync.md`
- Criar: `tests/unit/design-system-source.test.ts`
- Referência remota: `sirdav1d/tcc-design/src/content/brand.ts`
- Referência remota: `sirdav1d/tcc-design/src/content/component-registry.ts`

### Passo 1 — escrever o teste de origem

- [ ] Criar `tests/unit/design-system-source.test.ts` para exigir o commit fixado, a matriz e o conteúdo de marca:

```ts
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const readSource = (path: string) =>
  existsSync(path) ? readFileSync(path, "utf8") : "";

describe("Living Brand System source", () => {
  it("pins the approved canonical commit", () => {
    expect(existsSync("docs/design-system-sync.md")).toBe(true);
    const syncDocument = readSource("docs/design-system-sync.md");
    expect(syncDocument).toContain(
      "bd25ee2901136cf46bb57100d563ec203c2dbeb8"
    );
    expect(syncDocument).toContain("cópia literal");
    expect(syncDocument).toContain("adaptação de runtime");
    expect(syncDocument).toContain("composição de produto");
  });

  it("keeps the approved positioning and decision sequence", () => {
    expect(existsSync("src/constants/brand.ts")).toBe(true);
    const brandSource = readSource("src/constants/brand.ts");
    expect(brandSource).toContain(
      'headline: "Prepare novos vendedores em menos tempo."'
    );
    expect(brandSource).toContain("Treinar");
    expect(brandSource).toContain("Acompanhar");
    expect(brandSource).toContain("Avaliar");
    expect(brandSource).toContain("Decidir");
  });
});
```

### Passo 2 — confirmar o vermelho

- [ ] Executar:

```bash
npm test -- tests/unit/design-system-source.test.ts
```

Esperado: falha por expectativas de contrato porque a constante e o documento ainda não existem; o teste não deve encerrar por erro de resolução de módulo.

### Passo 3 — integrar a copy canônica

- [ ] Criar `src/constants/brand.ts` a partir de `src/content/brand.ts` do commit fixado, com um único export consumível:

```ts
export const BRAND_CONTENT = {
  promise: "Reduza o tempo entre a contratação e a execução comercial.",
  headline: "Prepare novos vendedores em menos tempo.",
  supportingCopy:
    "Treine com simulações de vendas, acompanhe o progresso e saiba quem está pronto para começar.",
  buyer: "Diretor ou líder de Vendas B2B",
  archetype: "Sábio",
  personality: ["Clara", "Estratégica", "Confiável", "Prática"],
  sequence: ["Treinar", "Acompanhar", "Avaliar", "Decidir"],
  principles: [
    {
      title: "A decisão vem primeiro",
      description:
        "Cada tela mostra primeiro a decisão que a liderança precisa tomar.",
    },
    {
      title: "Resultados antes de promessas",
      description:
        "Progresso, critérios e resultados mostram o que cada vendedor já pode fazer.",
    },
    {
      title: "Orientação sem burocracia",
      description:
        "O sistema orienta o trabalho sem criar etapas desnecessárias.",
    },
  ],
} as const;
```

- [ ] Não mover texto funcional de erros, campos ou domínio para esta constante. Ela representa somente posicionamento compartilhado.

### Passo 4 — criar a matriz de origem e destino

- [ ] Criar `docs/design-system-sync.md` com estas colunas:

```md
| Origem no tcc-design | Destino no TCC | Integração | Diferença justificada | Comparado em |
| --- | --- | --- | --- | --- |
| src/index.css | src/app/globals.css | adaptação de runtime | Mantém imports Tailwind/Next existentes | 2026-08-11 |
| src/content/brand.ts | src/constants/brand.ts | cópia literal | Nome do export adaptado à convenção local | 2026-08-11 |
```

- [ ] Pré-preencher a matriz com todos os primitives e assets enumerados nas Tarefas 3 e 5; completar a justificativa durante cada tarefa.
- [ ] Registrar explicitamente que componentes não consumidos permanecem somente no upstream para não criar código morto.

### Passo 5 — validar

- [ ] Executar:

```bash
npm test -- tests/unit/design-system-source.test.ts
npm run typecheck
git diff --check
```

---

## Tarefa 2 — substituir o tema escuro por tokens, Geist e movimento canônicos

**Arquivos:**

- Modificar: `src/app/globals.css`
- Modificar: `src/app/layout.tsx`
- Modificar: `tests/unit/brand-theme.test.ts`
- Criar: `tests/unit/brand-motion.test.ts`
- Referência remota: `sirdav1d/tcc-design/src/index.css`

### Passo 1 — atualizar primeiro os testes dos fundamentos

- [ ] Substituir as expectativas dark-only em `brand-theme.test.ts` pelos contratos exatos:

```ts
expect(globals).toContain("--background: oklch(0.9945 0.0017 67.8);");
expect(globals).toContain("--foreground: oklch(0.1912 0.0637 261.76);");
expect(globals).toContain("--primary: oklch(0.2338 0.0609 259.52);");
expect(globals).toContain("--brass: oklch(0.6103 0.0974 69.24);");
expect(globals).toContain("--success: oklch(0.4947 0.0715 173.27);");
expect(globals).not.toContain(":root,\n.dark");
expect(layout).not.toContain('className="dark');
```

- [ ] Criar `brand-motion.test.ts` para exigir os quatro tokens de movimento, as utilities `brand-*` e redução de movimento:

```ts
expect(globals).toContain("--motion-fast: 200ms;");
expect(globals).toContain("--motion-base: 250ms;");
expect(globals).toContain("--motion-slow: 300ms;");
expect(globals).toContain("--motion-blur: 8px;");
expect(globals).toContain("cubic-bezier(0.22, 1, 0.36, 1)");
expect(globals).toContain("@media (prefers-reduced-motion: reduce)");
expect(globals).toContain("transition-duration: 1ms !important");
```

### Passo 2 — confirmar o vermelho

- [ ] Executar:

```bash
npm test -- tests/unit/brand-theme.test.ts tests/unit/brand-motion.test.ts
```

Esperado: os testes falham contra a paleta escura, a fonte de sistema e a ausência das utilities canônicas.

### Passo 3 — portar os tokens canônicos

- [ ] Em `globals.css`, manter os três imports Tailwind atuais e substituir `@theme inline`, `:root` e estilos de base pela versão canônica adaptada ao Next.
- [ ] Incluir exatamente os tokens de cor do commit fixado, inclusive `brass`, `brass-soft`, `success`, `success-soft`, `info`, `info-soft`, `warning`, `warning-soft`, gráficos e sidebar.
- [ ] Definir raios e superfície:

```css
--radius: 4px;
--radius-control: 4px;
--radius-floating: 6px;
--radius-surface: 8px;
--focus-width: 1px;
--focus-color: var(--ring);
--shadow-surface: 0 16px 40px #04123014;
```

- [ ] Portar as utilities `text-balance`, `text-pretty`, `shadow-surface`, `surface-inverted`, `structural-grid`, `motion-enter`, `motion-panel`, `brand-content-motion`, `brand-backdrop-motion`, `brand-overlay-motion`, `brand-float-motion`, `brand-navigation-motion`, `brand-panel-motion` e `brand-collapsible-motion`.
- [ ] Portar os keyframes correspondentes e o bloco `prefers-reduced-motion`; não copiar `@font-face` do Vite.

### Passo 4 — carregar Geist uma única vez pelo Next

- [ ] Em `src/app/layout.tsx`, usar a adaptação permitida:

```tsx
import { Geist, Geist_Mono } from "next/font/google";

const geistSans = Geist({
  subsets: ["latin"],
  variable: "--font-geist-sans",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
});
```

- [ ] Aplicar as variáveis em `<html>` sem a classe `dark`:

```tsx
<html
  className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
  lang="pt-BR"
>
```

- [ ] Mapear `--font-sans`, `--font-mono` e `--font-heading` para essas variáveis em `@theme inline`.

### Passo 5 — validar a Onda 1 parcial

- [ ] Executar:

```bash
npm test -- tests/unit/brand-theme.test.ts tests/unit/brand-motion.test.ts
npm run typecheck
npm run lint
npm run build
git diff --check
```

---

## Tarefa 3 — integrar somente os primitives canônicos consumidos pelo produto

**Arquivos:**

- Modificar: `package.json`
- Modificar: `package-lock.json`
- Modificar: `src/components/ui/button.tsx`
- Modificar: `src/components/ui/dialog.tsx`
- Modificar: `src/components/ui/tooltip.tsx`
- Criar: `src/components/ui/input.tsx`
- Criar: `src/components/ui/textarea.tsx`
- Criar: `src/components/ui/select.tsx`
- Criar: `src/components/ui/radio-group.tsx`
- Criar: `src/components/ui/tabs.tsx`
- Criar: `src/components/ui/card.tsx`
- Criar: `src/components/ui/badge.tsx`
- Criar: `src/components/ui/separator.tsx`
- Criar: `src/components/ui/progress.tsx`
- Criar: `src/components/ui/alert.tsx`
- Criar: `src/components/ui/skeleton.tsx`
- Criar: `src/components/ui/spinner.tsx`
- Criar: `src/components/ui/empty.tsx`
- Criar: `src/components/ui/chart.tsx`
- Criar: `src/components/ui/sonner.tsx`
- Criar: `tests/unit/design-system-components.test.tsx`
- Modificar: `docs/design-system-sync.md`

### Passo 1 — escrever os testes de API e estado

- [ ] Criar testes que renderizem os primitives e verifiquem APIs públicas, slots, estados e tempos:

```tsx
render(<Button disabled>Salvar</Button>);
expect(screen.getByRole("button", { name: "Salvar" })).toHaveProperty(
  "disabled",
  true
);

render(<Input aria-invalid aria-label="Email" />);
expect(screen.getByLabelText("Email").dataset.slot).toBe("input");

render(<Progress aria-label="Progresso" value={64} />);
expect(screen.getByRole("progressbar").dataset.slot).toBe("progress");

render(<Alert><AlertTitle>Falha</AlertTitle></Alert>);
expect(screen.getByRole("alert")).toBeTruthy();
```

- [ ] Ler os fontes no mesmo teste e exigir `duration-200` em controles, `duration-300` no Progress e as classes `brand-overlay-motion`/`brand-float-motion` nos overlays. Os tempos dos overlays vêm das utilities globais canônicas, não de uma classe Tailwind duplicada no primitive.

### Passo 2 — confirmar o vermelho

- [ ] Executar:

```bash
npm test -- tests/unit/design-system-components.test.tsx
```

Esperado: falha pelos módulos inexistentes e pelos primitives locais ainda divergentes.

### Passo 3 — alinhar a matriz de dependências dos primitives

- [ ] Executar:

```bash
npm install --save-exact sonner@2.0.7
npm uninstall @radix-ui/react-dialog
```

- [ ] Confirmar que nenhuma outra dependência foi acrescentada, que `radix-ui` continua fornecendo Dialog e que as versões permanecem exatas:

```bash
npm ls sonner radix-ui @radix-ui/react-dialog recharts class-variance-authority
git diff -- package.json package-lock.json
```

### Passo 4 — copiar o código canônico

- [ ] Para cada arquivo listado, buscar o mesmo caminho em `sirdav1d/tcc-design` no commit fixado e copiar a implementação literal. No catálogo, “Empty State” corresponde ao arquivo real `src/components/ui/empty.tsx` e aos exports `Empty*`.
- [ ] Manter `"use client"` como primeira instrução nos primitives Radix interativos.
- [ ] Para `dialog.tsx`, confirmar que a API canônica `showCloseButton` preserva diretamente o uso atual do Nível 0; não criar uma segunda implementação.
- [ ] Para `chart.tsx`, manter Recharts 3.10.1 já instalado; não rebaixar para a versão do upstream.
- [ ] Não copiar Button Group, Toggle, Combobox, Checkbox, Switch, Slider, Calendar, Date Picker, Sidebar, Dropdown, Table, Sheet, Drawer ou demais entradas do catálogo enquanto não houver consumidor real.

### Passo 5 — completar a matriz

- [ ] Para cada primitive, registrar SHA/commit, integração literal ou adaptação, e a razão exata da diferença.
- [ ] O documento deve permitir uma comparação futura por arquivo, não apenas declarar “baseado em shadcn”.

### Passo 6 — validar a Onda 1

- [ ] Executar:

```bash
npm test -- tests/unit/design-system-source.test.ts tests/unit/design-system-components.test.tsx tests/unit/brand-theme.test.ts tests/unit/brand-motion.test.ts
npm run typecheck
npm run lint
npm run build
npm ls --all
npm audit --audit-level=low
git diff --check
```

- [ ] Checkpoint visual: iniciar `npm run dev`, abrir uma página pública e uma privada e confirmar que a paleta clara, Geist, foco e redução de movimento foram aplicados antes de migrar composições.

---

# Onda 2 — Estrutura global

## Tarefa 4 — migrar shells, navegação e limites de rota

**Arquivos:**

- Criar: `src/components/brand/brand-mark.tsx`
- Criar: `src/components/layout/page-heading.tsx`
- Criar: `src/components/layout/public-header.tsx`
- Criar: `src/components/layout/app-nav.tsx`
- Modificar: `src/components/layout/app-shell.tsx`
- Modificar: `src/components/landing/landing-page.tsx`
- Modificar: `src/app/(public)/layout.tsx`
- Modificar: `src/app/(private)/(shell)/layout.tsx`
- Modificar: `src/app/(private)/loading.tsx`
- Modificar: `src/app/(private)/error.tsx`
- Modificar: `src/app/global-error.tsx`
- Modificar: `src/app/not-found.tsx`
- Modificar: `tests/unit/app-boundaries.test.tsx`
- Criar: `tests/unit/app-shell.test.tsx`

### Passo 1 — escrever os contratos estruturais

- [ ] Em `app-shell.test.tsx`, mockar `usePathname()` e exigir os quatro destinos atuais, `aria-current="page"`, marca e logout.
- [ ] Em `app-boundaries.test.tsx`, manter os testes de retry e link seguro e acrescentar:

```tsx
expect(screen.getByRole("status").querySelectorAll('[data-slot="skeleton"]'))
  .not.toHaveLength(0);
expect(screen.getByRole("button", { name: "Tentar novamente" }).dataset.slot)
  .toBe("button");
```

### Passo 2 — confirmar o vermelho

- [ ] Executar:

```bash
npm test -- tests/unit/app-shell.test.tsx tests/unit/app-boundaries.test.tsx
```

### Passo 3 — criar composições compartilhadas

- [ ] `BrandMark` deve aceitar somente `compact?: boolean` e renderizar a sigla e o nome sem redefinir estilos de Button/Card.
- [ ] `PageHeading` deve usar esta interface:

```ts
type PageHeadingProps = {
  eyebrow: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
};
```

- [ ] `AppNav` será a menor fronteira client-side; usar `usePathname`, `next/link`, `aria-current` e `brand-content-motion`. Não mover `AppShell` inteiro para client.
- [ ] Manter exatamente estes destinos: `/dashboard`, `/dashboard/configuracao`, `/sdr` e `/validacao-tam`.

### Passo 4 — migrar os shells

- [ ] Compor `PublicHeader` em `src/app/(public)/layout.tsx` e remover no mesmo passo a navegação embutida da landing, evitando que a Onda 2 termine com dois headers.
- [ ] Reestruturar `AppShell` com superfície marfim, marca, navegação e logout canônico. Em mobile, permitir acesso aos mesmos quatro itens por uma linha rolável; não esconder navegação sem alternativa.
- [ ] Preservar `signOutAction` e o `<form action={signOutAction}>`.
- [ ] Manter `src/app/layout.tsx` mínimo; não mover shell público ou privado para o root.

### Passo 5 — migrar loading, erro e ausência

- [ ] Loading estrutural deve usar `Skeleton`, erro persistente deve usar `Alert`, retry deve usar `Button` e not-found deve compor `Empty`, `EmptyHeader`, `EmptyTitle`, `EmptyDescription` e `EmptyContent` com `next/link`.
- [ ] `global-error.tsx` continua fornecendo seu próprio `<html>` e `<body>` conforme o App Router.
- [ ] Não engolir erros internos do Next e não alterar os guards privados.

### Passo 6 — validar a Onda 2

- [ ] Executar:

```bash
npm test -- tests/unit/app-shell.test.tsx tests/unit/app-boundaries.test.tsx tests/unit/auth-guards.test.ts
npm run typecheck
npm run lint
npm run build
git diff -- src/actions src/lib/supabase src/app/api
git diff --check
```

- [ ] Checkpoint visual: revisar header público, App Shell, loading, erro e not-found em 390×844 e 1440×1000.

---

# Onda 3 — Aquisição e acesso

## Tarefa 5 — reconstruir landing e metadata com a estratégia de marca

**Arquivos:**

- Criar: `public/brand/commercial-preparation.webp`
- Criar: `public/brand/visible-progress.webp`
- Criar: `public/brand/seller-portrait-man.webp`
- Criar: `public/brand/seller-portrait-woman.webp`
- Modificar: `src/components/landing/landing-page.tsx`
- Modificar: `src/app/layout.tsx`
- Modificar: `docs/product-marketing.md`
- Modificar: `docs/design-system-sync.md`
- Modificar: `tests/unit/product-marketing-context.test.ts`
- Criar: `tests/unit/brand-assets.test.ts`
- Modificar: `tests/e2e/landing.spec.ts`

### Passo 1 — atualizar testes de posicionamento

- [ ] Trocar os contratos antigos de “dark-only/teal/zinc/amber” em `product-marketing-context.test.ts` por:

```ts
expect(context).toContain("Prepare novos vendedores em menos tempo.");
expect(context).toContain("Treinar, acompanhar, avaliar e decidir");
expect(context).toContain("Sábio");
expect(context).toContain("marfim");
expect(context).toContain("azul-marinho");
expect(context).toContain("latão");
expect(context).not.toContain("dark-only");
```

- [ ] Em `brand-assets.test.ts`, exigir os quatro arquivos, tamanho maior que zero e referências reais no componente da landing.
- [ ] Atualizar `landing.spec.ts` para exigir a headline, supporting copy, sequência de decisão, CTA `/auth`, CTA `/sdr`, prova de produto, acesso gratuito e ausência de overflow.

### Passo 2 — confirmar o vermelho

- [ ] Executar:

```bash
npm test -- tests/unit/product-marketing-context.test.ts tests/unit/brand-assets.test.ts
npm run test:e2e -- --grep "Landing B2B"
```

### Passo 3 — materializar os assets canônicos

- [ ] Obter os binários correspondentes ao commit fixado e salvá-los com nomes estáveis:

| Origem canônica | Destino |
| --- | --- |
| `src/assets/brand-imagery/commercial-preparation.webp` | `public/brand/commercial-preparation.webp` |
| `src/assets/brand-imagery/visible-progress.webp` | `public/brand/visible-progress.webp` |
| `src/assets/brand-imagery/seller-portrait-man.webp` | `public/brand/seller-portrait-man.webp` |
| `src/assets/brand-imagery/seller-portrait-woman.webp` | `public/brand/seller-portrait-woman.webp` |

- [ ] Usar o GitHub connector no commit fixado; não regenerar nem reinterpretar as imagens.
- [ ] Verificar `file public/brand/*.webp` e registrar a origem na matriz.

### Passo 4 — compor a landing sem mudar sua função

- [ ] Usar `next/image`, `BrandMark`, Button, Badge, Card, Separator e os tokens estruturais.
- [ ] A primeira dobra deve usar `BRAND_CONTENT.headline` e `BRAND_CONTENT.supportingCopy`.
- [ ] Exibir a sequência “Treinar / Acompanhar / Avaliar / Decidir” como estrutura editorial, não como etapas clicáveis novas.
- [ ] Preservar as provas reais: simulação, CRM, paciência, progressão, analytics, TAM, xAPI-SG, isolamento por empresa e acesso gratuito atual.
- [ ] Não copiar a eventual função de waitlist do site de marca. Os CTAs continuam `/auth` e `/sdr`.
- [ ] Usar latão somente em linhas, índices ou ícones; CTA principal permanece azul-marinho.

### Passo 5 — atualizar metadata e contexto de marketing

- [ ] Ajustar title/description/Open Graph para a promessa aprovada sem remover a natureza de Serious Game SDR.
- [ ] Reescrever `docs/product-marketing.md` com o novo posicionamento, personalidade Clara/Estratégica/Confiável/Prática, paleta e vocabulário; manter fatos técnicos reais do produto.

### Passo 6 — validar

- [ ] Executar:

```bash
npm test -- tests/unit/product-marketing-context.test.ts tests/unit/brand-assets.test.ts tests/unit/brand-theme.test.ts
npm run test:e2e -- --grep "Landing B2B"
npm run typecheck
npm run lint
git diff --check
```

---

## Tarefa 6 — migrar login e cadastro para os formulários canônicos

**Arquivos:**

- Modificar: `src/app/(public)/auth/page.tsx`
- Modificar: `src/components/auth/auth-form.tsx`
- Modificar: `src/components/auth/auth-fields.tsx`
- Modificar: `src/components/auth/auth-mode-tabs.tsx`
- Modificar: `tests/unit/auth-form.test.tsx`
- Modificar: `tests/e2e/landing.spec.ts`

### Passo 1 — ampliar o teste funcional

- [ ] Manter o teste do `nextPath` e acrescentar os estados:

```tsx
expect(screen.getByRole("tab", { name: "Entrar" })).toHaveAttribute(
  "aria-selected",
  "true"
);
fireEvent.click(screen.getByRole("tab", { name: "Criar conta" }));
expect(screen.getByLabelText("Nome completo")).toBeTruthy();
expect(screen.getByDisplayValue("/sdr")).toBeTruthy();
expect(screen.getByLabelText("Email").dataset.slot).toBe("input");
```

- [ ] Testar que erro da Action aparece em `role="alert"` e pending desabilita o Button sem apagar os labels.

### Passo 2 — confirmar o vermelho

- [ ] Executar:

```bash
npm test -- tests/unit/auth-form.test.tsx tests/unit/auth-actions.test.ts
```

### Passo 3 — substituir marcação ad hoc por primitives

- [ ] Usar `Tabs`, `TabsList` e `TabsTrigger` canônicos em `AuthModeTabs`, preservando `mode` e `onModeChange`.
- [ ] Usar `Input`, `Alert`, `Spinner` e `Button` em `AuthFields`; labels continuam visíveis e associados.
- [ ] Usar Card no contêiner do formulário e imagem canônica de preparação no painel de contexto.
- [ ] A copy deve explicar: “Treine antes da primeira conversa real” e “Acompanhe o progresso de cada vendedor”, sem alterar callback, cadastro, login ou redirecionamento.
- [ ] Não mover Actions para o componente e não confiar no `next` do cliente além da sanitização existente.

### Passo 4 — validar a Onda 3

- [ ] Executar:

```bash
npm test -- tests/unit/auth-form.test.tsx tests/unit/auth-actions.test.ts tests/unit/auth-paths.test.ts tests/unit/auth-redirects.test.ts
npm run test:e2e
npm run typecheck
npm run lint
npm run build
git diff -- src/actions/auth.ts src/lib/auth
git diff --check
```

- [ ] Checkpoint visual: aprovar landing e autenticação em desktop/mobile, com teclado, erro, pending e `prefers-reduced-motion`.

---

# Onda 4 — Gestão

## Tarefa 7 — migrar dashboard e analytics para leitura e decisão

**Arquivos:**

- Criar: `src/components/admin/analytics-metrics.tsx`
- Modificar: `src/components/admin/analytics-charts.tsx`
- Modificar: `src/app/(private)/(shell)/dashboard/page.tsx`
- Criar: `tests/unit/analytics-ui.test.tsx`
- Modificar: `tests/e2e/authenticated-smoke.spec.ts`

### Passo 1 — escrever os testes de apresentação sem perder contratos

- [ ] Criar `analytics-ui.test.tsx` para validar Metric Card, títulos, unidades e leitura textual dos gráficos.
- [ ] Mockar somente os componentes responsivos do Recharts, mantendo os dados reais fornecidos ao componente.
- [ ] Exigir que cada gráfico tenha título, descrição e uma lista/tabela textual equivalente que não dependa de cor.
- [ ] No E2E autenticado, preservar downloads JSON/CSV e filtros; mudar somente headings e seletores que a copy aprovada alterar.

### Passo 2 — confirmar o vermelho

- [ ] Executar:

```bash
npm test -- tests/unit/analytics-ui.test.tsx tests/unit/analytics-filters.test.ts tests/unit/analytics-export.test.ts
```

### Passo 3 — implementar as composições de gestão

- [ ] Extrair a grade atual para `AnalyticsMetrics`, compondo `Card`, `CardHeader`, `CardDescription`, `CardTitle` e `CardContent` exatamente como o demo “metric-card” do upstream; não criar um primitive `MetricCard` inexistente.
- [ ] Usar `PageHeading` com eyebrow “Acompanhar”, título orientado à decisão e período visível.
- [ ] Trocar `<input type="date">` por `Input`; trocar links estilizados manualmente por Button `asChild`; manter os hrefs exatos de exportação.
- [ ] Compor gráficos com `ChartContainer`, `ChartTooltip` e paleta `chart-1` a `chart-5` do upstream.
- [ ] Manter uma representação textual visível ou acessível para progresso, retenção e gaps.
- [ ] Analytics sem dados deve usar a composição `Empty*`; modo demo deve usar `Badge`.

### Passo 4 — validar

- [ ] Executar:

```bash
npm test -- tests/unit/analytics-ui.test.tsx tests/unit/analytics-filters.test.ts tests/unit/analytics-export.test.ts tests/unit/supabase-analytics-store.test.ts
npm run typecheck
npm run lint
git diff --check
```

---

## Tarefa 8 — migrar configuração, auditoria e TAM com feedback consistente

**Arquivos:**

- Modificar: `src/app/(private)/(shell)/dashboard/configuracao/page.tsx`
- Modificar: `src/app/(private)/(shell)/validacao-tam/page.tsx`
- Modificar: `src/components/admin/tenant-config-form.tsx`
- Modificar: `src/components/admin/tenant-config-editor.tsx`
- Modificar: `src/components/admin/tenant-config-audit-panel.tsx`
- Modificar: `src/components/tam/tam-form.tsx`
- Modificar: `src/providers/app-providers.tsx`
- Criar: `tests/unit/tenant-config-ui.test.tsx`
- Criar: `tests/unit/tam-form.test.tsx`
- Modificar: `tests/e2e/authenticated-smoke.spec.ts`

### Passo 1 — escrever os testes de UI em torno das Actions existentes

- [ ] Mockar `extractTenantConfigAction`, `saveTenantConfigAction` e `submitTamAction` e exigir:
  - campos canônicos preservam os valores e payloads atuais;
  - loading exibe Spinner e desabilita a ação correspondente;
  - erro persistente usa Alert próximo ao contexto;
  - sucesso permanece em `aria-live` e também gera Sonner;
  - auditoria vazia usa a composição `Empty*`;
  - Likert mantém os três nomes de campo e valores 1–5.

### Passo 2 — confirmar o vermelho

- [ ] Executar:

```bash
npm test -- tests/unit/tenant-config-ui.test.tsx tests/unit/tam-form.test.tsx tests/unit/tenant-config-actions.test.ts tests/unit/tam-actions.test.ts
```

### Passo 3 — montar feedback global e local

- [ ] Adicionar `<Toaster position="bottom-right" />` ao `AppProviders`, junto ao `TooltipProvider`.
- [ ] Toast é complementar: mensagens que condicionam o próximo passo continuam visíveis em Alert/`aria-live`.
- [ ] Não disparar toast em render; disparar somente após resolução de uma interação do usuário.

### Passo 4 — migrar formulários e superfícies

- [ ] Usar Input, Textarea, Card, Alert, Spinner, Badge, Radio Group, a composição `Empty*` e Button canônicos.
- [ ] Preservar todos os `name`, `type`, `value`, labels, min/max e callbacks atuais.
- [ ] Na auditoria, manter data, actor e campos alterados; substituir tags manuais por Badge e ausência pela composição `Empty*`.
- [ ] Na copy, enquadrar configuração como definição dos critérios de treino e TAM como avaliação da experiência; preservar o termo acadêmico e a escala 1–5.

### Passo 5 — validar a Onda 4

- [ ] Executar:

```bash
npm test -- tests/unit/tenant-config-ui.test.tsx tests/unit/tam-form.test.tsx tests/unit/tenant-config-actions.test.ts tests/unit/tenant-config-audit.test.ts tests/unit/tam-actions.test.ts tests/unit/analytics-ui.test.tsx
npm run typecheck
npm run lint
npm run build
npx playwright test -c playwright.auth.config.ts --list
git diff -- src/actions src/lib/supabase src/app/api
git diff --check
```

- [ ] Se o Supabase local estiver disponível, executar os cenários autenticados de dashboard, configuração e TAM. Se Docker estiver indisponível, registrar o bloqueio sem alegar aprovação do E2E real.
- [ ] Checkpoint visual: revisar dashboard com dados, vazio, configuração em loading/sucesso/erro, auditoria e TAM em desktop/mobile.

---

# Onda 5 — Treinamento

## Tarefa 9 — migrar arena, chat, CRM, paciência e estados SSE

**Arquivos:**

- Modificar: `src/app/(private)/sdr/page.tsx`
- Modificar: `src/components/simulation/simulation-workspace.tsx`
- Modificar: `src/components/simulation/simulation-workspace-panels.tsx`
- Modificar: `src/components/simulation/patience-bar.tsx`
- Modificar: `src/components/ai-elements/message.tsx`
- Modificar: `tests/unit/simulation-workspace.test.tsx`
- Criar: `tests/unit/simulation-status-ui.test.tsx`
- Modificar: `tests/e2e/support/authenticated.ts`
- Modificar: `tests/e2e/authenticated-smoke.spec.ts`

### Passo 1 — escrever testes dos estados visuais e preservar o request

- [ ] Manter integralmente os testes que verificam payload SSE, resposta final, dedupe de CRM, papéis e bloqueio de boss.
- [ ] Acrescentar testes que exijam distinção textual para `streaming`, `completed`, `interrupted` e `error`, sem depender somente de cor.
- [ ] Exigir `Progress`/`Badge` para paciência e `aria-valuenow` entre 0–100.
- [ ] Adaptar o teste admin de nível/fase para o Select Radix por role `combobox` e options abertas; não reduzir cobertura de troca de nível/fase.

### Passo 2 — confirmar o vermelho

- [ ] Executar:

```bash
npm test -- tests/unit/simulation-workspace.test.tsx tests/unit/simulation-status-ui.test.tsx tests/unit/simulation-stream-hook.test.tsx tests/unit/simulation-stream-events.test.ts
```

### Passo 3 — migrar a composição sem tocar no fluxo

- [ ] Manter `SimulationWorkspace` como orquestrador atual; não alterar `runSimulationRequest`, endpoint, payload, cancelamento ou callbacks do hook.
- [ ] Usar Card nas três regiões, Select nos controles admin, Input/Textarea no CRM/chat, Alert nos feedbacks persistentes e Button/Spinner nas ações.
- [ ] A grid deve continuar com sidebar, chat e CRM no desktop, mas empilhar semanticamente no mobile sem overflow horizontal.
- [ ] Chat deve manter ordem, papel do usuário/lead, streaming parcial e botão único enviar/interromper.
- [ ] Atualizar `tests/e2e/support/authenticated.ts` para abrir Select Radix por click/option; preservar a intenção das jornadas autenticadas.

### Passo 4 — adaptar a barra de paciência sobre o primitive canônico

- [ ] Não alterar a API `PatienceBar({ value })` nem seus thresholds.
- [ ] Compor `Progress` e aplicar cor semântica ao indicador por seletor de slot:

```tsx
<Progress
  aria-label="Paciência do lead"
  className={cn(
    "h-3",
    state.tone === "warning" &&
      "**:data-[slot=progress-indicator]:bg-warning",
    state.tone === "destructive" &&
      "**:data-[slot=progress-indicator]:bg-destructive"
  )}
  value={clampedValue}
/>
```

- [ ] Manter label de estado e percentual; cor nunca é a única informação.

### Passo 5 — validar

- [ ] Executar:

```bash
npm test -- tests/unit/simulation-workspace.test.tsx tests/unit/simulation-status-ui.test.tsx tests/unit/simulation-stream-hook.test.tsx tests/unit/simulation-stream-events.test.ts tests/unit/simulation-message-route.test.ts tests/unit/game-routes.test.ts
npm run typecheck
npm run lint
git diff -- src/app/api/simulations/message src/lib/simulation src/actions/game.ts src/actions/crm.ts
git diff --check
```

---

## Tarefa 10 — migrar o Nível 0 e as microinterações pedagógicas

**Arquivos:**

- Criar: `src/hooks/use-reduced-motion.ts`
- Modificar: `src/components/ui/flip-card.tsx`
- Modificar: `src/components/ui/confetti.tsx`
- Modificar: `src/components/simulation/level-zero-workspace.tsx`
- Modificar: `src/components/simulation/level-zero/onboarding-dialog.tsx`
- Modificar: `src/components/simulation/level-zero/disc-cards-step.tsx`
- Modificar: `src/components/simulation/level-zero/crm-step.tsx`
- Modificar: `src/components/simulation/level-zero/methodology-step.tsx`
- Modificar: `src/components/simulation/level-zero/completion-step.tsx`
- Modificar: `tests/unit/level-zero-onboarding-ui.test.tsx`
- Modificar: `tests/unit/level-zero-modal-experience.test.tsx`
- Criar: `tests/unit/reduced-motion.test.tsx`

### Passo 1 — adicionar primeiro os contratos de movimento

- [ ] Manter todos os passos, cards, bloqueios, preenchimento, conclusão, persistência e redirecionamento já testados.
- [ ] Exigir que o flip-card use `var(--motion-slow)`/300 ms, estado `aria-pressed`, foco e duas faces acessíveis.
- [ ] Mockar `matchMedia('(prefers-reduced-motion: reduce)')` e exigir que confetti não dispare quando a preferência estiver ativa.
- [ ] Exigir indicador textual “Passo X de 8” e Progress sem mudar a máquina de estados.

### Passo 2 — confirmar o vermelho

- [ ] Executar:

```bash
npm test -- tests/unit/reduced-motion.test.tsx tests/unit/level-zero-onboarding-ui.test.tsx tests/unit/level-zero-modal-experience.test.tsx
```

### Passo 3 — implementar redução de movimento reutilizável

- [ ] `useReducedMotion` deve assinar `matchMedia`, reagir a mudanças e remover listener no cleanup.
- [ ] `Confetti` deve aceitar `disabled?: boolean`; quando verdadeiro, não criar instância nem disparar efeito.
- [ ] `LevelZeroWorkspace` passa `disabled={reducedMotion}` sem mudar quando `showCompletionConfetti` é definido.

### Passo 4 — migrar a apresentação dos passos

- [ ] Compor Dialog, Card, Alert, Input, Progress, Badge e Button canônicos.
- [ ] Mostrar progresso derivado de `progress.step`; não armazenar um segundo estado de progresso.
- [ ] Manter overlay não fechável, ausência de empilhamento e navegação Voltar/Avançar atuais.
- [ ] Trocar `duration-500` do flip por duração canônica lenta e garantir que o bloco global de redução remova rotação/transição prolongada.
- [ ] Copy continua concreta: papel do SDR, leitura DiSC, evidências no CRM, metodologia e decisão de avançar/desqualificar.

### Passo 5 — validar a Onda 5

- [ ] Executar:

```bash
npm test -- tests/unit/reduced-motion.test.tsx tests/unit/level-zero-onboarding-ui.test.tsx tests/unit/level-zero-modal-experience.test.tsx tests/unit/game-actions.test.ts tests/unit/sdr-page.test.tsx tests/unit/simulation-workspace.test.tsx tests/unit/simulation-status-ui.test.tsx
npm run typecheck
npm run lint
npm run build
npx playwright test -c playwright.auth.config.ts --list
git diff -- src/actions src/helpers/game src/lib/simulation src/app/api
git diff --check
```

- [ ] Se o ambiente autenticado estiver disponível, executar Nível 0, chat, CRM, boss e recuperação de ponta a ponta.
- [ ] Checkpoint visual: revisar todos os oito passos, cards virados, confetti normal, redução de movimento, streaming, erro, interrupção, boss bloqueado e CRM extenso.

---

# Onda 6 — Polimento integral

## Tarefa 11 — fazer a auditoria completa de copy, estado, responsividade e acessibilidade

**Arquivos:**

- Modificar: `src/components/landing/landing-page.tsx`
- Modificar: `src/components/layout/app-shell.tsx`
- Modificar: `src/components/admin/analytics-charts.tsx`
- Modificar: `src/components/admin/tenant-config-form.tsx`
- Modificar: `src/components/tam/tam-form.tsx`
- Modificar: `src/components/simulation/simulation-workspace-panels.tsx`
- Modificar: `src/components/simulation/level-zero/*.tsx`
- Criar: `tests/unit/brand-copy.test.ts`
- Modificar: `docs/design-system-sync.md`

### Passo 1 — escrever a auditoria automatizada de copy e classes proibidas

- [ ] Em `brand-copy.test.ts`, ler `src/app` e as composições de produto, excluindo `src/components/ui`, e exigir:
  - ocorrência da sequência Treinar/Acompanhar/Avaliar/Decidir nas intenções corretas;
  - ausência da headline antiga como mensagem principal;
  - ausência de `bg-black`, `bg-white`, `text-black`, `text-white` e ativação local de tema escuro;
  - ausência de latão em Button principal e texto de corpo/label;
  - placeholders não são o único nome acessível dos campos.

- [ ] O teste não deve proibir termos técnicos necessários como TAM, CRM, xAPI-SG, tenant ou boss; eles precisam de explicação local, não remoção.

### Passo 2 — confirmar o vermelho e corrigir apenas ocorrências reais

- [ ] Executar:

```bash
npm test -- tests/unit/brand-copy.test.ts
rg -n "bg-(black|white)|text-(black|white)|duration-(500|700|1000)" src/app src/components --glob '!src/components/ui/**'
rg -n 'className="dark|:root,[[:space:]]*\.dark' src/app src/components
```

- [ ] Classes `dark:*` residuais copiadas literalmente dentro dos primitives canônicos não ativam tema escuro e não devem ser removidas apenas para satisfazer uma busca textual. Corrigir divergências na composição; não modificar primitive canônico silenciosamente. Se a regra for geral, registrar que deve voltar ao `tcc-design`.

### Passo 3 — revisar todos os estados

- [ ] Para cada interação, verificar quando aplicável: hover, focus-visible, active, selected/open, loading, success, warning, error e disabled.
- [ ] Usar Skeleton para carregamento estrutural, Spinner para atividade curta, Alert para contexto persistente, Sonner para retorno transitório e a composição `Empty*` para ausência.
- [ ] Verificar mensagens extensas, nomes de tenant longos, frameworks longos, lista de auditoria vazia/cheia, analytics zerado e chat com várias mensagens.

### Passo 4 — revisar acessibilidade e responsividade

- [ ] Garantir ordem semântica, headings sem saltos artificiais, labels associados, foco visível, navegação por teclado, `aria-live` e `aria-current`.
- [ ] Verificar 320, 390, 768, 1024 e 1440 px sem overflow horizontal.
- [ ] Confirmar que `prefers-reduced-motion` reduz animações a 1 ms, remove blur/deslocamento e desativa confetti.
- [ ] Confirmar que gráficos e status continuam compreensíveis sem cor.

### Passo 5 — fechar a matriz de sincronização

- [ ] Toda linha deve ter origem, destino, tipo, diferença e data.
- [ ] Executar um diff manual entre cada primitive local e o arquivo remoto do commit fixado; diferenças não documentadas bloqueiam a conclusão.
- [ ] Registrar que atualização futura começa por comparar o novo upstream com o commit fixado, antes de editar o TCC.

---

## Tarefa 12 — criar regressão visual pública e autenticada

**Arquivos:**

- Criar: `tests/e2e/visual-regression.spec.ts`
- Criar: `tests/e2e/support/visual.ts`
- Modificar: `tests/e2e/landing.spec.ts`
- Modificar: `tests/e2e/authenticated-smoke.spec.ts`
- Criar: `tests/e2e/visual-regression.spec.ts-snapshots/*`
- Criar: `tests/e2e/authenticated-smoke.spec.ts-snapshots/*`

### Passo 1 — definir a captura determinística

- [ ] Criar helper que aguarda `document.fonts.ready` e imagens; cada `toHaveScreenshot` deve usar `animations: "disabled"`. Mascarar somente dados instáveis explicitamente identificados.
- [ ] Não esconder erros, feedbacks, métricas ou conteúdo de domínio para estabilizar screenshots.

```ts
export async function prepareVisualSnapshot(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  await page.waitForFunction(() =>
    Array.from(document.images).every((image) => image.complete)
  );
  await page.addStyleTag({
    content: "*,*::before,*::after{caret-color:transparent!important}",
  });
}
```

### Passo 2 — cobrir rotas e estados críticos

- [ ] Em `visual-regression.spec.ts`, capturar landing e auth em desktop/mobile.
- [ ] Em `authenticated-smoke.spec.ts`, acrescentar capturas nos cenários reais de dashboard, configuração, TAM, Nível 0, arena Nível 4, boss bloqueado e estado final de streaming. Não duplicar login ou mutações em um segundo spec que o `playwright.auth.config.ts` não executaria.
- [ ] Além de screenshots, testar teclado, foco, ausência de overflow e reduced motion.

### Passo 3 — gerar baselines somente após revisão humana

- [ ] Executar primeiro sem atualização e confirmar que os novos testes pedem baselines:

```bash
npx playwright test tests/e2e/visual-regression.spec.ts
```

- [ ] Após revisar cada imagem gerada, criar baselines:

```bash
npx playwright test tests/e2e/visual-regression.spec.ts --update-snapshots
npx playwright test tests/e2e/visual-regression.spec.ts
```

- [ ] Para o ambiente autenticado disponível, gerar/reexecutar snapshots pelo `playwright.auth.config.ts` sem substituir fixtures funcionais.

```bash
npx playwright test -c playwright.auth.config.ts --update-snapshots
npx playwright test -c playwright.auth.config.ts
```

### Passo 4 — validar os E2E existentes

- [ ] Executar:

```bash
npm run test:e2e
npx playwright test -c playwright.auth.config.ts --list
```

- [ ] Executar `npm run test:authenticated` somente com Supabase local e Docker operacionais. Qualquer bloqueio ambiental deve ser relatado com o erro real.

---

## Tarefa 13 — executar paridade, gates integrais e revisão final

**Arquivos:**

- Modificar apenas se um gate revelar uma regressão dentro do escopo visual.
- Revisar: `docs/design-system-sync.md`
- Revisar: `docs/superpowers/specs/2026-08-11-migracao-total-living-brand-system-design.md`

### Passo 1 — executar toda a matriz local

- [ ] Confirmar runtime e rodar:

```bash
source "$NVM_DIR/nvm.sh"
nvm use
node --version
npm --version
npm run typecheck
npm run lint
npm test
npm run test:coverage
npm run build
npm run test:e2e
npm ls --all
npm audit --audit-level=low
git diff --check
```

### Passo 2 — executar Fallow sob Node 24

- [ ] Não usar o binário global preso ao Node 20. Se `fallow` não estiver no PATH após `nvm use`, executar a versão fixada com Node 24:

```bash
npx --yes fallow@2.102.0 --coverage coverage/coverage-final.json --score --format compact --no-cache --fail-on-issues
npx --yes fallow@2.102.0 dead-code --format compact --no-cache --fail-on-issues
npx --yes fallow@2.102.0 dupes --format compact --no-cache
```

- [ ] Resultado obrigatório: nenhum finding `error`, warning novo, função acima dos limites, CRAP >= 30 ou família nova de duplicação.
- [ ] Não criar supressões para passar o gate.

### Passo 3 — provar preservação funcional

- [ ] Revisar o diff das fronteiras proibidas:

```bash
git diff -- src/actions src/lib/supabase src/app/api src/helpers/game src/lib/simulation
```

- [ ] Qualquer alteração causada pela migração nessas fronteiras deve ser revertida ou submetida a nova aprovação funcional.
- [ ] Executar, quando o ambiente local permitir:

```bash
npm run test:authenticated
```

- [ ] Confirmar que as dez jornadas autenticadas continuam cobrindo configuração, auditoria, TAM, Nível 0, CRM N4/N5, boss final, anti-chute e exportações.

### Passo 4 — revisar a paridade canônica

- [ ] Comparar tokens, primitives e assets com o commit `bd25ee2901136cf46bb57100d563ec203c2dbeb8`.
- [ ] Confirmar que cada diferença está na matriz e pertence a uma destas categorias: Next/font, Client boundary, import/App Router, `next/link`, API pública preexistente ou composição de domínio.
- [ ] Confirmar que nenhum primitive local foi criado como aproximação quando existia código canônico correspondente.

### Passo 5 — revisão visual final com o usuário

- [ ] Apresentar screenshots desktop/mobile agrupados por onda: fundamentos, estrutura, aquisição, gestão e treinamento.
- [ ] Relatar separadamente: paridade confirmada, adaptações justificadas, gates verdes e qualquer gate ambiental não executado.
- [ ] Não declarar a migração concluída enquanto uma rota, estado crítico, breakpoint ou reduced motion não tiver sido verificado.

## Resultado esperado

Ao concluir as treze tarefas:

- o TCC continuará executando as mesmas funções e regras;
- toda rota usará Geist, a paleta clara marfim/azul-marinho/latão e os tokens canônicos;
- todo primitive utilizado virá do código do `tcc-design` ou terá adaptação documentada;
- toda mudança de estado terá movimento e feedback consistentes;
- a copy seguirá “Treinar, acompanhar, avaliar e decidir” com linguagem comercial concreta;
- landing, autenticação, gestão, TAM, Nível 0 e arena estarão coerentes em desktop/mobile;
- redução de movimento, teclado, labels, foco, estados sem cor e leitura textual de dados estarão validados;
- matriz de sincronização, testes funcionais, regressão visual e gates técnicos estarão atualizados;
- todas as alterações permanecerão sem commit.
