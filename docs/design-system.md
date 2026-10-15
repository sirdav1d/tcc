# Design system do projeto

## Referência e contexto

Fonte visual: [Aelixa](https://aelixa.webflow.io/). A referência orienta aparência, tipografia, ritmo,
contraste e componentes. O produto mantém os fluxos de treinamento SDR,
configuração comercial, CRM e analytics definidos em [`briefing.md`](briefing.md).

O nome do projeto permanece vazio em `BRAND_CONTENT.name`. “Treinamento SDR”
é uma descrição provisória. A marca, as fotografias e os textos comerciais da
Aelixa não são a identidade deste produto. Simulações continuam textuais,
sem retratos ou avatares de personagens.

## Fundamentos e tokens

Os valores ficam em `src/app/globals.css`; componentes consomem tokens
semânticos, sem repetir cores locais.

| Token | Valor | Uso |
| --- | --- | --- |
| `background` | `#faf9f6` | Fundo claro quente da página |
| `foreground` | `#242424` | Texto principal |
| `card`, `popover` | `#ffffff` | Superfícies de trabalho |
| `surface-strong` | `#242424` | Navegação e painéis escuros |
| `primary` | `#f1ba35` | Botões principais |
| `primary-foreground` | `#242424` | Texto sobre amarelo |
| `muted` | `#f0efeb` | Áreas de apoio |
| `muted-foreground` | `#646463` | Texto secundário em superfícies claras |
| `border` | `#e4e3df` | Divisórias decorativas |
| `input` | `#8c8c86` | Limites identificáveis de campos |
| `ring` | `#916700` | Foco em superfícies claras |
| `success` | `#26745a` | Paciência normal |
| `warning`, `destructive` | `#855d0a`, `#b13d35` | Alerta e erro |
| `chart-1`, `chart-2`, `chart-3` | `#242424`, `#956a15`, `#26745a` | Séries dos gráficos existentes |

`surface-inverted` remapeia texto, campos e superfícies locais para carvão,
branco e cinza claro; amarelo permanece como ação principal. Esse escopo não
altera o tema claro do documento nem afeta popovers renderizados por portal.

Cinzas muito claros da referência foram escurecidos onde necessário para
leitura acessível. Foram removidos os tokens sem consumidores de sidebar,
chart-4/5, brass, info, success-soft, warning-soft, destructive-foreground,
raio base e foco duplicado. Estados usados pela aplicação foram preservados.

## Tipografia, ritmo e movimento

- Corpo: Inter, 16px e entrelinha de 24px, carregada por `next/font`.
- Títulos: Inter Tight, observada na referência; peso 600 e espaçamento compacto.
- Hero: escala fluida de 28–60px; seções: 30–48px; telas internas: 30–40px.
- Texto de apoio: 14–18px, com entrelinha de 24–32px.
- Conteúdo: largura máxima de 1280px; margens de 24px, reduzidas a 16px no mobile.
- Espaçamento: base de 4px; intervalos de 16–24px entre cards, 64–96px entre seções.
- Raios: campos e popovers 12px, cards 16px, destaques 20px, botões em pílula.
- Não há fonte mono: números usam a fonte da interface; `tabular-nums` pode
  alinhar valores. Elementos de código também herdam a família sans.
- Corpo usa `text-wrap: pretty`; títulos usam balanceamento. Não deixar uma
  palavra isolada na última linha: encurtar o texto, ajustar sua largura ou
  escala e unir as palavras finais com espaço inquebrável quando necessário.
  Não usar `nowrap` em parágrafos nem modificar payloads ou textos do usuário.
- Movimento: rápido 300ms, base 350ms e lento 400ms. Preferência de redução
  remove deslocamento e blur, reduzindo animações e transições a 1ms.

## Componentes e estados

- **Button**: amarelo por padrão; `outline`, `ghost`, `secondary`, `destructive`,
  `link` e `inverse` preservam o contrato existente. Hover altera a superfície;
  foco usa anel visível; disabled bloqueia interação; loading combina Spinner
  e disabled; erro usa semântica destructive e `aria-invalid` quando aplicável.
- **Card**: superfície branca por padrão; `tone="inverse"` aplica o painel
  carvão e seus tokens de texto. Conteúdo longo pode quebrar linha. Cards de
  conteúdo não simulam interação; ações usam links ou botões reais.
- **Input, Textarea e Select**: borda contrastante, raio de 12px, foco visível,
  estados invalid e disabled preservados. Campos e ações seguem a largura
  disponível. Labels permanecem associados aos controles.
- **Tabs**: mantêm navegação de teclado, estado selecionado e callbacks Radix.
  **Dialog**: mantém título acessível, foco preso, Escape e retorno de foco.
- **Badge e Progress**: comunicam estado com texto e atributos acessíveis.
  Paciência normal usa success; alertas e erros preservam sua semântica.
- **Navegação**: cabeçalho carvão fixo no topo, com base de 20px. O layout
  reserva sua altura, sem sobrepor conteúdo: 80px no desktop, 112px no público
  mobile e 128px na área interna mobile. Âncoras compensam essa altura.
  No mobile, destinos continuam disponíveis em uma segunda linha horizontal. Links atuais usam
  `aria-current`; navegação pública aponta para seções e rotas existentes.
- **Ícones**: Lucide usa `muted-foreground`. O token é cinza escuro em fundo
  claro ou amarelo e cinza claro em carvão, inclusive em botões e navegação.

## Ilustrações e densidade

Três imagens originais em `public/illustrations/`, geradas com `imagegen`:
`practice.webp`, `crm.webp` e `progress.webp`. Têm fundo transparente,
dimensões de 1448 × 1086 e carregamento por `next/image`; a imagem do hero
recebe preload e as demais são carregadas sob demanda. Somam cerca de 271 KiB.

Conversa aparece na landing, no acesso e na abertura do onboarding; CRM e
evolução ilustram as seções correspondentes da landing. As imagens apoiam
o texto adjacente e são decorativas para leitores de tela. Não representam
personagens nem resultados reais de clientes. Os prompts e a proveniência
estão em [`illustrations.md`](illustrations.md).

Priorizar um título curto, uma frase de apoio e uma ação. Remover explicações
repetidas na landing e no acesso, preservando instruções pedagógicas, campos,
estados de erro, critérios e instrumentos de avaliação acadêmica.

## Acessibilidade e conteúdo

- Controles must funcionar por teclado, com foco visível e nome acessível.
- Texto normal must ter contraste mínimo de 4,5:1; texto grande e indicadores
  essenciais must atingir 3:1. Amarelo sobre branco não é usado para texto.
- Navegação e campos must permanecer acessíveis sem rolagem horizontal da página.
- Estados must ser comunicados além da cor, por texto e atributos ARIA.
- Texto should priorizar ações e evidências reais; dados de demonstração must
  permanecer identificados como exemplos.
- O nome da referência must não aparecer como marca do produto.
- Componentes should reutilizar tokens e variants; não acrescentar paletas locais.

## Anti-padrões

Não restaurar a paleta marfim/azul-marinho/latão anterior, importar identidade
ou fotografias da referência, inventar métricas de clientes ou reproduzir a
estrutura comercial de agência. Não criar testes de redação, CSS ou tokens
visuais: testes automatizados cobrem comportamento, contratos e acessibilidade;
fidelidade é conferida no browser.

## QA

- Conferir landing, autenticação, dashboard e simulador em desktop e mobile.
- Comparar tipografia, cores, raios, navegação e ritmo com a referência.
- Exercitar CTAs, âncoras, tabs, filtros, menus e campos.
- Conferir foco, redução de movimento, contraste e conteúdo longo.
- Executar lint, TypeScript, testes unitários e build de acordo com o risco.
- Registrar capturas, diferenças intencionais e resultado em `design-qa.md`.
