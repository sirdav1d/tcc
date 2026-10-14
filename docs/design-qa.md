# QA do design system

**final result: passed**

## Escopo e evidência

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
