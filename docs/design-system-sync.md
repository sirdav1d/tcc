# Sincronização do Living Brand System

O commit `bd25ee2901136cf46bb57100d563ec203c2dbeb8` de
[`sirdav1d/tcc-design`](https://github.com/sirdav1d/tcc-design) é a fonte
canônica da forma do TCC. Esta matriz registra a cópia literal, a adaptação de
runtime e a composição de produto necessárias para manter a integração
auditável sem alterar regras funcionais.

| Origem no tcc-design | Destino no TCC | Integração | Diferença justificada | Comparado em |
| --- | --- | --- | --- | --- |
| `src/index.css` | `src/app/globals.css` | adaptação de runtime | Mantém imports Tailwind e convenções do Next existentes | 2026-08-11 |
| `src/content/brand.ts` | `src/constants/brand.ts` | cópia literal | Nome do export adaptado à convenção local | 2026-08-11 |
| `src/components/ui/button.tsx` | `src/components/ui/button.tsx` | cópia literal | Nenhuma prevista | 2026-08-11 |
| `src/components/ui/dialog.tsx` | `src/components/ui/dialog.tsx` | adaptação de runtime | Usa o pacote `radix-ui` já instalado no TCC | 2026-08-11 |
| `src/components/ui/sheet.tsx` | `src/components/ui/sheet.tsx` | adaptação de runtime | Usa Radix Dialog e os tokens de painel já presentes no Next | 2026-08-16 |
| `src/components/ui/tooltip.tsx` | `src/components/ui/tooltip.tsx` | cópia literal | Nenhuma prevista | 2026-08-11 |
| `src/components/ui/input.tsx` | `src/components/ui/input.tsx` | cópia literal | Nenhuma prevista | 2026-08-11 |
| `src/components/ui/textarea.tsx` | `src/components/ui/textarea.tsx` | cópia literal | Nenhuma prevista | 2026-08-11 |
| `src/components/ui/select.tsx` | `src/components/ui/select.tsx` | cópia literal | Nenhuma prevista | 2026-08-11 |
| `src/components/ui/radio-group.tsx` | `src/components/ui/radio-group.tsx` | cópia literal | Nenhuma prevista | 2026-08-11 |
| `src/components/ui/tabs.tsx` | `src/components/ui/tabs.tsx` | cópia literal | Nenhuma prevista | 2026-08-11 |
| `src/components/ui/card.tsx` | `src/components/ui/card.tsx` | cópia literal | Nenhuma prevista | 2026-08-11 |
| `src/components/ui/badge.tsx` | `src/components/ui/badge.tsx` | cópia literal | Nenhuma prevista | 2026-08-11 |
| `src/components/ui/separator.tsx` | `src/components/ui/separator.tsx` | cópia literal | Nenhuma prevista | 2026-08-11 |
| `src/components/ui/progress.tsx` | `src/components/ui/progress.tsx` | cópia literal | Nenhuma prevista | 2026-08-11 |
| `src/components/ui/alert.tsx` | `src/components/ui/alert.tsx` | cópia literal | Nenhuma prevista | 2026-08-11 |
| `src/components/ui/skeleton.tsx` | `src/components/ui/skeleton.tsx` | cópia literal | Nenhuma prevista | 2026-08-11 |
| `src/components/ui/spinner.tsx` | `src/components/ui/spinner.tsx` | cópia literal | Nenhuma prevista | 2026-08-11 |
| `src/components/ui/empty.tsx` | `src/components/ui/empty.tsx` | cópia literal | Nenhuma prevista | 2026-08-11 |
| `src/components/ui/chart.tsx` | `src/components/ui/chart.tsx` | adaptação de runtime | Conserva seletores literais do upstream, sem ativar tema escuro | 2026-08-11 |
| `src/components/ui/sonner.tsx` | `src/components/ui/sonner.tsx` | adaptação de runtime | Provider será composto no layout raiz do Next | 2026-08-11 |
| `src/assets/brand-imagery/commercial-preparation.webp` | `public/brand/commercial-preparation.webp` | cópia literal | Caminho público do Next | 2026-08-11 |
| `src/assets/brand-imagery/visible-progress.webp` | `public/brand/visible-progress.webp` | cópia literal | Caminho público do Next | 2026-08-11 |
| `src/assets/brand-imagery/seller-portrait-man.webp` | `public/brand/seller-portrait-man.webp` | cópia literal | Caminho público do Next | 2026-08-11 |
| `src/assets/brand-imagery/seller-portrait-woman.webp` | `public/brand/seller-portrait-woman.webp` | cópia literal | Caminho público do Next | 2026-08-11 |

As fotografias canônicas permanecem disponíveis para rotas que ainda as usam. A landing page, por decisão de produto aprovada em 2026-08-16, não aplica o sistema de fotografia e demonstra a plataforma com composições de interface e SVGs originais.

Os componentes canônicos não listados nesta matriz continuam apenas no
upstream. Não os importamos ou copiamos antecipadamente para evitar exports e
arquivos mortos; quando uma tela local precisa de uma métrica, ela a compõe
com `Card` e seus subcomponentes canônicos, sem criar uma primitive paralela.
