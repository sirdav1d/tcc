# Redesign da landing page com evidência de produto

**Data:** 2026-08-16  
**Estado:** conceito visual aprovado; especificação aguardando revisão final do usuário  
**Escopo:** landing page pública, header público, captação da lista de espera e footer da landing

## 1. Objetivo

Reestruturar a landing page para comunicar o Serious Game SDR principalmente por
meio de interfaces de produto, estados e microinterações. A página deve reduzir
texto promocional, remover as fotos que não representam bem a plataforma e
preservar a linguagem visual já aprovada no Living Brand System.

A referência de Attio e Linear orienta densidade, ritmo, demonstração visual e
qualidade de acabamento. Ela não autoriza copiar paleta, componentes, ilustrações
ou identidade desses produtos.

## 2. Fontes de verdade revisadas

A implementação deve obedecer, nesta ordem:

1. as decisões aprovadas neste documento;
2. `AGENTS.md` e `docs/briefing.md`;
3. o [Living Brand System](https://living-brand-system.vercel.app/), incluindo
   Marca, Fundamentos, Componentes, Padrões e Aplicações;
4. `docs/design-system-sync.md` e a especificação anterior de migração do design
   system;
5. o código atual e os primitives canônicos do projeto.

Foram confirmadas no sistema vivo as seguintes regras:

- a decisão comercial vem antes da descrição de funcionalidades;
- a sequência editorial é treinar, acompanhar, avaliar e decidir;
- a base visual usa marfim, azul-marinho e latão controlado;
- Geist é a única família tipográfica;
- componentes mantêm superfícies limpas, raios de 4 a 8 px e bordas discretas;
- fundos estruturais podem usar uma única textura de baixo contraste;
- movimento usa os tokens de 200, 250 e 300 ms, com redução de movimento;
- aplicações de liderança e treinamento são claras, mesmo quando apresentadas
  dentro de uma seção institucional azul-marinho.

### 2.1 Exceção aprovada para imagens

O sistema de fotografia do Living Brand System não será aplicado à landing.
Essa é uma exceção explícita do usuário e também é coerente com
`docs/briefing.md`, que elimina imagens, avatares e representações visuais de
personagens da experiência.

A landing não deve importar nem renderizar os quatro assets fotográficos atuais.
Eles serão substituídos por:

- prévias fiéis da interface da plataforma;
- composições abstratas em SVG original;
- estados de progresso, gráficos e decisões;
- chat demonstrativo com microinterações reais.

Os arquivos físicos em `public/brand` não precisam ser excluídos neste escopo,
pois `commercial-preparation.webp` ainda é usado na autenticação. A remoção das
referências da landing é obrigatória; uma limpeza global de imagens públicas não
é.

## 3. Direção aprovada

### 3.1 Regras globais

- Layout centralizado, com largura máxima coerente com as aplicações do sistema.
- Header fixo, com âncoras para as seções da landing.
- Nenhum eyebrow promocional. Labels funcionais dentro das interfaces podem
  permanecer quando ajudam a compreender o produto.
- Nenhuma cor nova. Toda cor deve vir dos tokens já presentes em
  `src/app/globals.css`.
- Aplicações de produto permanecem claras; o azul-marinho é usado como campo
  institucional, não como tema escuro do produto.
- Texto existe para contextualizar uma decisão. O asset visual deve carregar a
  maior parte da demonstração.
- A grade estrutural pode aparecer como tratamento editorial de fundo, nunca
  dentro de cards ou controles.
- A faixa de quatro atributos abaixo da hero — “Método próprio”, “6 níveis”,
  “Pressão real” e “Evidência” — foi recusada e não deve existir.

### 3.2 Paleta e forma

A implementação deve reutilizar diretamente os tokens canônicos existentes:

- `background`, `card`, `secondary` e `border` para superfícies claras;
- `foreground`, `muted-foreground` e `primary` para hierarquia e ação;
- `brass` e `accent` apenas em linhas, ícones e destaques controlados;
- tokens semânticos somente para comunicar estado;
- `radius-control`, `radius-floating` e `radius-surface` conforme a função;
- `shadow-surface` somente nas prévias prioritárias de produto.

Para conferência de paridade, os valores expostos pelo sistema vivo são:

| Papel | Token | Referência |
| --- | --- | --- |
| papel principal | `background` | `#FEFDFC` |
| papel secundário | `secondary` | `#F7F3EC` |
| superfície elevada | `card` | `#FCFAF7` |
| tinta principal | `foreground` | `#041230` |
| tinta secundária | `muted-foreground` | `#526077` |
| borda | `border` | `#DDD7CD` |
| azul-marinho | `primary` | `#0B1D3A` |
| dourado metálico | `brass` | `#A9783D` |
| dourado suave | `accent` | `#E7D4B3` |

Esses valores servem para comparação; o CSS deve consumir os tokens OKLCH já
sincronizados no projeto, sem duplicar a paleta em hexadecimais locais.

Não devem ser criados hexadecimais locais, gradientes coloridos ou uma paleta
“fria” paralela.

## 4. Arquitetura narrativa

A ordem final da página será:

1. header fixo;
2. hero com visão da liderança;
3. processo em quatro momentos sobre campo azul-marinho;
4. simulação viva entre cliente e vendedor;
5. trilha de seis níveis, cada um com um asset distinto e 80% da viewport;
6. lista de espera com captação de e-mail;
7. footer completo.

### 4.1 Header fixo

O header mantém marca, acesso ao produto e CTA principal, agora em posição fixa.
O conteúdo usa o mesmo container centralizado da página.

Âncoras previstas:

- `Como funciona` → `#como-funciona`;
- `Simulação` → `#simulacao`;
- `Trilha` → `#trilha`;
- CTA `Criar conta grátis` → `/auth`.

Os links devem usar caminhos absolutos com hash (`/#trilha`) para continuarem
válidos quando o mesmo header aparecer em `/auth`. O layout público reserva a
altura do header para que ele não cubra o conteúdo.

Em telas menores, as âncoras entram em um menu compacto usando o primitive
canônico de Sheet. Essa interação deve ficar em uma fronteira client-side
pequena; marca e navegação principal permanecem renderizadas no servidor.

Cada destino recebe `scroll-margin-top` compatível com a altura do header.

### 4.2 Hero

A hero recupera densidade informativa sem voltar a uma parede de texto.

Conteúdo:

- título: **Prepare novos vendedores em menos tempo.**;
- apoio: “Transforme o método comercial da empresa em simulações avaliadas,
  acompanhe a evolução por competência e saiba quem está pronto para conversar
  com clientes reais.”;
- CTA primário `Criar conta grátis` para `/auth`;
- CTA secundário `Ver como funciona` para `#como-funciona`.

O asset principal é uma composição de interface baseada na aplicação canônica
de liderança. Deve mostrar, de forma legível e não meramente decorativa:

- vendedores ativos;
- vendedores prontos;
- tempo médio de preparo;
- evolução recente da equipe;
- uma amostra compacta de progresso individual.

A composição usa componentes claros sobre a página marfim. Não haverá foto,
mockup de dispositivo, fundo quente adicional nem a faixa de quatro atributos
recusada.

### 4.3 Processo em campo azul-marinho

Seção `#como-funciona`, com o título **Do treinamento à primeira conversa
real.**

A seção contém somente:

- quatro cards: Treinar, Acompanhar, Avaliar e Decidir;
- um asset abstrato grande em SVG, abaixo dos cards.

O SVG representa transformação de método em evidência: quatro fluxos entram,
convergem em uma progressão central e saem como uma decisão verificável. Ele
deve ser original, geométrico, responsivo e construído com `currentColor` e
tokens canônicos. Linhas podem percorrer o fluxo com movimento discreto; não
haverá ilustração figurativa, fotografia ou reprodução de assets de referência.

O azul-marinho usa `primary`; texto sobre ele usa `primary-foreground`. Cards
podem usar separação por borda e transparência, sem transformar a área em um
tema escuro completo.

### 4.4 Simulação viva

Seção `#simulacao`, sobre o background padrão. Seu objetivo é demonstrar a
conversa antes de explicá-la.

A composição mostra somente chat, paciência e feedback pedagógico. CRM não
aparece nesta seção.

A sequência demonstrativa é determinística:

1. a mensagem do cliente entra;
2. aparecem pontos de digitação do vendedor;
3. a resposta do vendedor entra;
4. a barra de paciência se atualiza;
5. um feedback curto identifica a qualidade da abordagem;
6. a próxima mensagem do cliente confirma a progressão da conversa.

A animação começa quando a seção entra na viewport, pausa quando fica fora dela
ou quando a aba não está visível e reinicia ao final. Ela não chama IA, API nem
persistência: é uma demonstração local do comportamento real da plataforma.

Para acessibilidade, o transcript completo permanece disponível semanticamente.
As transições visuais não usam `aria-live` a cada repetição, evitando anúncios
incessantes por leitores de tela. Com `prefers-reduced-motion`, o estado final é
mostrado sem sequência automática.

### 4.5 Trilha de seis níveis

A seção `#trilha` começa com a mensagem **A dificuldade cresce junto com a
habilidade.** e apresenta os seis níveis em sequência.

Cada painel declara `min-height: 80vh` e, como melhoria progressiva,
`min-height: 80svh`. Em navegadores desktop, corresponde a pelo menos 80% da
viewport. Em telas menores, a altura pode crescer para impedir corte ou
sobreposição de conteúdo.

Cada nível recebe um asset de produto exclusivo:

| Nível | Nome | Asset visual |
| --- | --- | --- |
| 0 | Fundamentos | flashcards e mapa dos fundamentos comerciais |
| 1 | Triagem | árvore de qualificação com ICP e red flag |
| 2 | Dor | mapa de investigação que conecta sintoma, impacto e prioridade |
| 3 | O Escudo | fluxo de acolhimento, isolamento e tratamento de objeções |
| 4 | O Labirinto | interface multitarefa com chat e CRM em paralelo |
| 5 | Fechamento | passagem de bastão com agenda e confirmação do próximo passo |

Os assets são composições em HTML/SVG que reaproveitam a linguagem das
aplicações existentes. Nenhum painel repete a mesma moldura trocando apenas
texto. O CRM aparece somente onde faz parte da progressão real: O Labirinto e,
de forma reduzida, Fechamento.

O texto de cada painel se limita a:

- número e nome do nível;
- uma decisão ou habilidade central;
- uma frase curta de contexto;
- estado funcional dentro do asset.

### 4.6 Lista de espera

A última CTA é uma seção de captação com:

- título **Entre na lista de espera.**;
- uma frase curta explicando que o e-mail receberá aviso sobre novos acessos;
- label visível `E-mail profissional`;
- input de e-mail;
- botão `Entrar na lista de espera`;
- feedback inline de envio, sucesso ou erro.

#### Assunção de funil

O acesso gratuito atual e o CTA `/auth` serão preservados no header e na hero,
conforme `docs/briefing.md`. A lista de espera final é complementar e registra
interesse em novos acessos ou novidades; ela não bloqueia o cadastro gratuito.
Essa interpretação evita alterar autenticação e disponibilidade do produto sem
autorização explícita. Se a lista de espera deve substituir o cadastro gratuito
em toda a página, essa decisão precisa ser corrigida na revisão deste documento.

#### Persistência

A captação não pode ser apenas visual. Será criada a tabela pública
`waitlist_signups`, sem `tenant_id`, pois o contato ainda não possui conta.

Dados mínimos:

- `id` UUID;
- `email` normalizado em minúsculas e único;
- `created_at`;
- nenhum IP, user-agent ou dado comercial adicional.

A tabela terá RLS habilitada e forçada, sem permissão de leitura ou escrita para
`public`, `anon` ou `authenticated`. Uma Server Action valida o payload e grava
com `createAdminSupabaseClient`, já existente e restrito ao servidor.

Regras do fluxo:

- validar com Zod, `trim`, lowercase, formato de e-mail e limite de 254
  caracteres;
- incluir um campo honeypot invisível para abuso básico;
- tratar conflito de e-mail como sucesso idempotente;
- nunca informar se um endereço já existia;
- retornar erro genérico quando a persistência estiver indisponível;
- não simular sucesso quando o Supabase administrativo não estiver configurado.

Captcha, automação de e-mail e rate limiting distribuído ficam fora deste
escopo. A unicidade e o honeypot são a proteção mínima adequada para esta etapa.

### 4.7 Footer

O footer fecha a página sem inventar destinos inexistentes. Deve conter:

- marca e uma síntese curta da proposta;
- âncoras para Como funciona, Simulação e Trilha;
- links reais para criar conta e acessar o dashboard;
- identificação do projeto e copyright.

Não serão adicionados links vazios de redes sociais, privacidade ou termos.

## 5. Arquitetura de componentes

`LandingPage` continua sendo Server Component e passa a compor seções menores.
O desenho de referência é:

```text
LandingPage (server)
├── HeroSection (server)
│   └── LeadershipPreview (server)
├── ProcessSection (server)
│   └── TrainingFlowGraphic (server SVG)
├── LiveConversationDemo (client)
├── LevelJourney (server)
│   └── seis LevelVisuals (server HTML/SVG)
├── WaitlistSection (server)
│   └── WaitlistForm (client)
└── LandingFooter (server)
```

O header público permanece no layout público. Apenas o menu mobile deve exigir
uma subárvore client-side.

As listas de processo e níveis ficam em constantes tipadas compartilhadas entre
as composições. As funções e componentes devem permanecer pequenos para evitar
repetição e os limites de complexidade definidos em `AGENTS.md`.

## 6. Fluxo de dados e erros

O único novo fluxo de dados é a lista de espera:

```text
WaitlistForm
  → Server Action
  → validação Zod e normalização
  → waitlist store
  → cliente administrativo Supabase
  → waitlist_signups
```

Estados do formulário:

- inicial: campo vazio e botão disponível;
- inválido: mensagem próxima ao campo e foco preservado;
- enviando: botão desabilitado e texto de progresso;
- sucesso: confirmação sem revelar duplicidade;
- falha: mensagem genérica e possibilidade de tentar novamente.

O formulário usa `useActionState` na menor fronteira client-side. A lógica de
persistência fica em `src/lib/supabase`; validação em `src/lib/validation`; a
orquestração em `src/actions`.

## 7. Responsividade e acessibilidade

- Container centralizado em todas as seções, com gutters responsivos.
- Hero e painéis de nível passam de duas colunas para uma coluna sem reordenar a
  narrativa.
- Os quatro cards do processo viram duas colunas e depois uma coluna.
- Assets SVG usam `viewBox`, nunca largura fixa que gere overflow.
- Nenhum painel de 80vh/80svh pode cortar conteúdo em telas baixas.
- Header, menu, links, CTA e formulário funcionam por teclado.
- Todo campo tem label visível e associação explícita.
- Foco usa o token canônico; cor nunca é o único indicador de estado.
- Interfaces demonstrativas relevantes têm nome acessível ou equivalente
  textual; ornamentos SVG usam `aria-hidden`.
- A ordem de headings não salta níveis.
- Todo movimento respeita `prefers-reduced-motion` e os tokens canônicos.

## 8. SEO e performance

Os metadados atuais continuam comunicando a promessa principal. A mudança não
adiciona bibliotecas de animação, canvas, vídeos ou imagens remotas.

Os SVGs são componentes locais e os assets estáticos são renderizados no
servidor. JavaScript client-side fica restrito ao menu mobile, à demonstração de
chat e ao formulário. A animação do chat só trabalha quando visível.

## 9. Estratégia de testes

Os testes devem validar comportamento, acessibilidade e contratos observáveis,
nunca copy literal, classes, cores ou snapshots puramente visuais.

### 9.1 Unitários

- normalização e rejeição de e-mails inválidos;
- sucesso de persistência;
- idempotência para e-mail duplicado;
- falha segura quando o cliente administrativo não está disponível;
- política da nova tabela: RLS habilitada e forçada e nenhum grant público;
- componentes client-side estabilizam com redução de movimento.

O teste `tests/unit/brand-assets.test.ts` deve ser removido, porque obriga a
landing a usar imagens que agora estão explicitamente fora do design aprovado.
Ele não será substituído por um teste de estilo ou de texto.

O teste de hardening de migrations deve deixar de assumir uma quantidade fixa
de arquivos e localizar a migration de hardening pelo nome. Um teste específico
deve cobrir a segurança de `waitlist_signups`.

### 9.2 E2E público

- as âncoras do header levam às regiões corretas;
- CTA de conta continua levando a `/auth`;
- o formulário oferece label, validação e feedback acessíveis;
- a página não cria overflow horizontal em desktop ou mobile;
- o chat apresenta um estado estável quando redução de movimento está ativa.

A verificação visual manual deve cobrir 1440×1000, 1024×768, 768×1024 e 390×844,
incluindo cada um dos seis painéis da trilha e os estados do formulário.

## 10. Arquivos previstos

### Modificar

- `src/app/(public)/layout.tsx`;
- `src/components/layout/public-header.tsx`;
- `src/components/landing/landing-page.tsx`;
- `src/app/globals.css`, somente para utilities estruturais reutilizáveis se
  necessárias;
- `tests/e2e/landing.spec.ts`;
- `tests/unit/supabase-policy-hardening.test.ts`;
- `docs/design-system-sync.md`;
- `docs/briefing.md`, para registrar a captação pública persistida.

### Criar

- componentes de seção e assets sob `src/components/landing/`;
- `src/actions/waitlist.ts`;
- `src/lib/validation/waitlist.ts`;
- `src/lib/supabase/waitlist-store.ts`;
- uma migration incremental para `waitlist_signups`;
- testes unitários da action, validação e persistência.

### Remover

- `tests/unit/brand-assets.test.ts`.

## 11. Fora do escopo

- alterar progressão, simulação real, CRM ou analytics da área privada;
- modificar autenticação ou tornar o produto indisponível atrás da lista de
  espera;
- redesenhar a página de login;
- apagar globalmente as imagens canônicas ainda usadas por outras rotas;
- adicionar tema escuro;
- instalar biblioteca de animação;
- enviar e-mail automático após o cadastro na lista;
- criar painel administrativo da lista de espera;
- copiar interfaces ou ilustrações de Attio e Linear.

## 12. Critérios de aceite

A implementação estará concluída quando:

- a faixa de quatro atributos sob a hero não existir;
- nenhuma foto for renderizada pela landing;
- header fixo, layout centralizado e âncoras funcionarem em desktop e mobile;
- a hero tiver proposta, apoio, CTAs e uma visão rica da liderança;
- a seção azul tiver exatamente quatro cards e um SVG abstrato grande;
- a simulação mostrar chat, paciência e feedback em movimento, sem CRM;
- os seis níveis ocuparem pelo menos 80% da viewport e tiverem assets realmente
  distintos;
- a última CTA persistir e-mails válidos de forma idempotente e segura;
- o footer usar somente destinos reais;
- tokens, tipografia, forma e movimento permanecerem fiéis ao Living Brand
  System, exceto pelo sistema de imagens recusado;
- redução de movimento, teclado, labels, contraste e responsividade forem
  verificados;
- typecheck, lint, testes unitários, build e E2E público passarem com Node
  24.18.1 e npm 11.16.0.
