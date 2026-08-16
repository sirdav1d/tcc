# Briefing do Serious Game SDR

## Contexto do projeto

Este projeto é um TCC de Engenharia de Software focado na implementação de uma
plataforma B2B multi-tenant para treinamento e validação de SDRs por meio de
Serious Game e Inteligência Artificial Generativa.

Os documentos-base de produto são:

- `BRD - Planejamento TCC Serious Game B2B`
- `PRD Consolidado V2 - Serious Game SDR`

As decisões atuais deste repositório prevalecem sobre trechos antigos desses
documentos: o acesso é gratuito nesta fase e a experiência não utiliza imagens,
avatares ou representações visuais de personagens.

## Objetivo central

Substituir treinamentos estáticos e roleplays manuais por simulações comerciais
interativas, controladas e mensuráveis, capazes de:

- treinar SDRs em situações comerciais realistas;
- medir evolução por telemetria;
- proteger os dados de cada empresa;
- estruturar uma progressão pedagógica verificável;
- produzir evidências técnicas e acadêmicas para o TCC.

## Acesso atual

O produto oferece acesso gratuito e irrestrito nesta fase. O cadastro
provisiona automaticamente um tenant e registra o primeiro usuário como
administrador.

Tokens, latência e custo estimado dos provedores de IA são registrados apenas
como métricas técnicas e acadêmicas. Essas métricas não restringem o uso.

## Atores principais

### Gestor ou administrador B2B

Responsável por:

- configurar o roteiro comercial da empresa;
- informar ICP, dores do produto, ticket médio, framework de vendas e objeções;
- gerenciar o contexto usado nas simulações;
- acompanhar dashboards de telemetria e gaps de competência;
- testar a experiência de SDR quando necessário.

### SDR ou jogador

Responsável por:

- realizar onboarding;
- executar o sandbox didático do Nível 0;
- fazer simulações avaliadas dos níveis 1 a 5;
- operar chat e, nos níveis avançados, CRM simulado em paralelo;
- enfrentar boss fights;
- evoluir conforme a progressão pedagógica e o mecanismo anti-chute.

### Sistema e motor de IA

Responsável por:

- avaliar as entradas do SDR;
- modular a barra de paciência do lead;
- gerar respostas coerentes com a persona comportamental;
- registrar eventos xAPI-SG;
- aplicar travas, penalidades e o loop anti-chute;
- defender as regras do jogo contra prompt injection.

## Landing page e onboarding

A landing page deve apresentar a proposta B2B e conduzir diretamente ao
cadastro gratuito.

O formulário final de lista de espera complementa o cadastro gratuito: registra
interesse em novos acessos ou novidades, sem bloquear o acesso atual.

Elementos esperados:

- hero com proposta de valor clara;
- demonstração textual do simulador e do CRM;
- explicação da trilha pedagógica;
- evidências de analytics e segurança multi-tenant;
- SEO técnico com metadados do Next.js.

No onboarding, o gestor pode descrever em linguagem natural o que vende e para
quem vende. O backend transforma essa descrição em JSON estruturado para
preencher ICP, framework, dores, objeções e critérios de decisão.

## Direção visual

A interface deve comunicar estado, pressão e progresso com texto, tipografia,
cores, componentes e a barra de paciência. Não usar imagens de personagens,
avatares, ilustrações de leads ou estados visuais baseados em personagens.

Personas DiSC continuam existindo como modelos comportamentais do motor
pedagógico e dos prompts, sem representação visual.

## Motor pedagógico

A jornada segue uma rampa cognitiva rigorosa:

- Fase 0 — briefing: objetivo macro do desafio.
- Fase 1 — aquecimento: exercícios guiados, sem IA aberta e sem pontuação.
- Fase 2 — simulação: texto livre avaliado e barra de paciência.
- Fase 3 — boss fight: cenário enviesado para induzir erros críticos da etapa.

### Loop anti-chute

Ao perder uma boss fight:

- a progressão do nível é bloqueada;
- o jogador retorna obrigatoriamente à Fase 2;
- precisa conquistar duas vitórias consecutivas;
- o boss recebe novas variáveis contextuais para evitar memorização.

Esse mecanismo é central e não deve ser removido por conveniência de
implementação.

## Trilha de níveis

### Nível 0 — Fundamentos

- Sandbox permanente sem punição.
- Ensina CRM, personas DiSC e framework da empresa.
- Não possui boss fight.
- É determinístico e não chama provedores de IA.

### Nível 1 — Triagem

- Identificar ICP e desqualificar red flags.
- Boss: lead de alto cargo que oculta uma red flag inegociável.

### Nível 2 — Dor

- Investigar e transformar necessidades latentes em dores explícitas.
- Boss: perfil analítico e evasivo que encerra a conversa diante de perguntas
  superficiais.

### Nível 3 — O Escudo

- Acolher, isolar e contornar objeções sem gerar atrito.
- Boss: perfil dominante que pressiona agressivamente por preço.

### Nível 4 — O Labirinto

- Executar qualificação avançada não linear.
- Conversar e preencher o CRM simulado em tempo real.
- Boss: perfil influente que esconde falta de autoridade decisória.

### Nível 5 — O Fechamento

- Trabalhar urgência e passagem de bastão para o closer.
- Registrar agendamento no CRM simulado.
- Boss: perfil extremo com paciência passiva decrescente e pressão de tempo.

## Requisitos funcionais principais

- RF01: provisionamento automático de tenant no cadastro.
- RF02: configuração dinâmica do contexto comercial pelo gestor.
- RF03: Nível 0 didático e determinístico, com flashcards e associação.
- RF04: simulações de chat aberto nos níveis 1 a 5.
- RF05: interface multitarefa com chat e CRM nos níveis 4 e 5.
- RF06: loop anti-chute após derrota em boss fight.
- RF07: geração de sentenças xAPI-SG para eventos instrucionais.
- RF08: dashboard gerencial com learning analytics.
- RF09: persistência técnica de uso, tokens, latência e custo estimado de IA.
- RF10: export acadêmico dos dados do tenant autenticado.

## Requisitos não funcionais principais

- Next.js com React e App Router.
- Tailwind CSS v4 e componentes acessíveis.
- Streaming com Vercel AI SDK e SSE.
- Supabase/PostgreSQL como banco principal.
- Supabase Auth para identidade.
- RLS habilitado e forçado para isolamento multi-tenant.
- Validação estrita das saídas do LLM e dos payloads xAPI-SG.
- Escritas sensíveis validadas no servidor.
- Métricas técnicas de IA sem controle de acesso por consumo.

## Infraestrutura atual

- Sem variáveis do Supabase, o app roda em modo demo somente no ambiente local.
- Com Supabase configurado, páginas privadas e APIs exigem sessão válida.
- Não existe fallback silencioso para usuário demo em produção.
- Papéis são lidos de `public.users`.
- O administrador acessa gestão e também pode testar a experiência SDR.
- O cadastro cria o tenant, o perfil administrativo e a configuração inicial.
- RLS permanece habilitado e forçado em todas as tabelas públicas.
- `record_ai_usage` registra o uso técnico de IA em uma RPC autenticada.
- O projeto não usa Docker para o Supabase.

## Modelo de dados atual

### `tenants`

- `id`
- `name`
- `created_at`
- `updated_at`

### `users`

- `id`
- `tenant_id`
- `role` (`admin` ou `sdr`)
- `email`
- `full_name`

### `tenant_config`

- `id`
- `tenant_id`
- `sales_framework`
- `ideal_customer_profile`
- `product_pain_points`
- `common_objections`
- `average_ticket`
- `market`
- `decision_criteria`

### `tenant_config_audit`

Registra as versões anterior e posterior das configurações alteradas pelo
administrador.

### `user_journey`

Registra nível, fase, desbloqueios, vitórias consecutivas e níveis concluídos.

### `simulation_sessions`

Registra estado operacional, paciência, CRM, seed e contexto comportamental da
tentativa.

### `telemetry_xapi`

Registra sentenças Actor-Verb-Object em JSONB associadas a tenant, usuário e
sessão.

### `ai_usage`

Registra provider, modelo, tokens de entrada e saída, TTFB e custo técnico
estimado.

### `tam_responses`

Registra respostas Likert de utilidade percebida, facilidade de uso e intenção
comportamental.

### `waitlist_signups`

Registra somente e-mail normalizado e data de criação para interessados em
novos acessos. Não há acesso direto pela Data API para `anon` ou
`authenticated`; a única entrada pública é a Server Action validada, protegida
por honeypot e unicidade, que escreve com credencial administrativa server-only.

`tenant_id` é a chave obrigatória de isolamento em consultas sensíveis.

## Telemetria e xAPI-SG

Eventos relevantes incluem:

- responder flashcard;
- contornar objeção;
- ganhar ou perder paciência;
- ganhar ou perder simulação;
- ganhar ou perder boss fight;
- preencher campo do CRM;
- detectar prompt injection;
- concluir nível.

Os registros devem permitir analisar conversão por nível, gaps de competência,
retenção de paciência, técnicas usadas, tokens por sessão, TTFB e custo técnico
médio por simulação.

## Motor de IA

O servidor monta prompts com:

- regras fixas de governança;
- dados do `tenant_config`;
- nível e fase atuais;
- persona DiSC e variação comportamental;
- seed e objetivo pedagógico do desafio.

A saída do LLM deve ser validada por schema e limitar-se a texto visível ao
jogador e feedback. O motor pedagógico determinístico no servidor calcula delta
da barra de paciência, técnica, encerramento, conclusão e razões de telemetria a
partir do estado persistido. Respostas livres do modelo nunca são fonte de
verdade para progresso, jornada ou persistência.

## Segurança e privacidade

- Dados de um tenant nunca podem alimentar simulações de outro tenant.
- Consultas sensíveis usam o tenant associado ao JWT autenticado.
- RLS é obrigatória no Supabase.
- Telemetria evita exposição desnecessária de dados pessoais e valores brutos do
  CRM.
- Prompt injection gera penalidade e evento de telemetria.
- Instruções do sistema não podem ser substituídas pelo texto do SDR.
- Rotas de API validam autenticação e autorização independentemente do layout.
- Mutações internas da interface usam Server Actions; SSE da simulação é a única
  exceção HTTP interna e confirma o resultado atomicamente no servidor.

## Dashboards e validação acadêmica

O dashboard do gestor deve refletir dados reais e mostrar:

- progresso por nível;
- sucesso por fase e boss fight;
- gaps de competência;
- evolução ao longo do tempo;
- retenção de paciência;
- tokens, TTFB e custo técnico estimado por sessão.

O projeto deve permitir avaliar viabilidade técnica, latência de streaming,
custo operacional de IA, eficácia do loop anti-chute, evolução da aprendizagem
e aceitação tecnológica por questionário TAM.

## Decisões de implementação

- Não reduzir o produto a um chat com IA.
- Não misturar dados entre tenants.
- Não registrar telemetria instrucional em formato solto.
- Não remover a barra de paciência, boss fights ou loop anti-chute.
- Não transformar o Nível 0 em IA aberta.
- Não criar dashboards apenas cosméticos.
- Não usar imagens ou avatares de personagens.
- Preservar as personas comportamentais necessárias à avaliação pedagógica.
- Tratar o uso de IA apenas como telemetria técnica, sem limitar acesso.

## Stack

- Next.js e React
- Tailwind CSS v4 e shadcn/ui
- Framer Motion para microinterações funcionais
- Supabase/PostgreSQL, RLS e Auth
- Vercel AI SDK e SSE
- Groq como provider principal
- OpenRouter somente com modelo gratuito como fallback
- Vercel para deploy

## Orientação para agentes futuros

Antes de implementar uma feature, confirme que ela preserva:

- isolamento multi-tenant;
- acesso gratuito atual;
- estrutura pedagógica por níveis;
- boss fights e loop anti-chute;
- telemetria xAPI-SG;
- defesa contra prompt injection;
- evidências necessárias para o TCC;
- ausência de uma camada visual de personagens.
