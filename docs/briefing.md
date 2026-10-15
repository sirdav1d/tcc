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

Tokens, latência e custo estimado dos provedores de IA são registrados como
métricas técnicas e acadêmicas. No Perfil, cada usuário pode definir um limite
mensal para o próprio consumo de tokens. Sem limite definido, o uso permanece
ilimitado. Esse controle pessoal não é um plano de cobrança e não bloqueia a
navegação nem os exercícios que não usam IA.

## Atores principais

### Gestor ou administrador B2B

Responsável por:

- configurar o roteiro comercial da empresa;
- informar ICP, dores do produto, ticket médio e objeções;
- contextualizar a qualificação pelo BANT, método único da plataforma;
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

A área autenticada usa a Sidebar do shadcn no lugar da navegação no cabeçalho.
No desktop, ela pode ser recolhida em ícones, com identificação dos destinos
por tooltip. No celular, abre como painel lateral esquerdo e fecha ao escolher
uma página, pressionar Escape ou usar o botão de fechar. A página atual fica
indicada e a ação de sair permanece no rodapé. O Nível 0 mantém sua experiência
guiada em modal, sem adicionar a navegação ao treino inicial.
O item ativo usa fundo azul-escuro com texto e ícone claros, inclusive no
estado recolhido e durante hover, preservando o indicador de foco por teclado.
Dashboard, Contexto da empresa, simulador e perfil usam o mesmo cabeçalho compacto,
com o título da página junto ao controle da sidebar e altura alinhada à marca.
O título principal não se repete no corpo. O título do nível no simulador é
uma seção abaixo do título da página. Login, landing e modal do Nível 0
preservam suas composições próprias.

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

Em Contexto da empresa (`/contexto-da-empresa`), o gestor conversa com a IA à direita e acompanha
um resumo consolidado da empresa à esquerda. A composição reutiliza o
configurador e os componentes AI Elements. No desktop, as duas colunas ocupam
a área abaixo do cabeçalho, com a mesma largura e altura. Os dados do resumo
têm rolagem independente; o botão Salvar contexto permanece na base, alinhado à borda
inferior do chat. O chat permanece visível, com rolagem interna das mensagens
e o campo de resposta no rodapé.
O título fica no cabeçalho compacto, junto ao controle da navegação lateral.
No celular, a conversa aparece primeiro e o resumo pode ser expandido.
O histórico não aparece na página nem é consultado para renderizá-la; seus
registros e a gravação da auditoria permanecem no banco.

Menu e cabeçalho usam o nome Contexto da empresa; a seção dos dados se chama
Resumo. A descrição da página explica que os dados personalizam os treinos,
e a área de conversa orienta a preencher ou atualizar as informações da empresa.
O endereço antigo `/dashboard/configuracao` redireciona permanentemente para a
nova rota, que mantém acesso exclusivo de administradores. Links de edição e
registros de consumo usam a mesma nomenclatura, centralizada junto à rota.
Ao completar o resumo, a conversa pede revisão e clique em Salvar contexto,
sem confirmação adicional pelo chat ou promessa de gravação automática.
Após cada envio, o foco retorna ao campo de resposta, inclusive em caso de erro.
Após a confirmação de gravação no banco, um modal celebra o contexto salvo e
oferece Ir para o treino, levando a `/sdr` na etapa atual da jornada. O modal
pode ser fechado para continuar na página, com retorno do foco ao campo de
resposta. Erros e modo de demonstração não exibem celebração; os confetes
respeitam a preferência de movimento reduzido. Salvar o contexto não avança
nem reinicia a jornada.
O resumo usa rótulos menores e discretos, com respostas maiores e
de maior contraste, sem caixa externa ou divisórias entre campos.
Orientações de revisão e preenchimento aparecem
quando há alterações no rascunho; erros e instruções para retomar a conversa
continuam acessíveis. A remoção da indicação visual de BANT não altera o
método único do treino.

O campo de resposta usa a composição Prompt Input do AI Elements, com corpo
de texto e envio dentro do mesmo contorno. A adaptação mantém somente a entrada
de texto controlada pelo configurador, sem anexos, microfone ou seleção de
modelo. Enter envia, Shift+Enter permite nova linha, e a composição de texto
pelo teclado não dispara envio prematuro. O botão indica processamento sem
desabilitar visualmente todo o campo quando apenas a resposta está vazia.

O configurador pergunta sobre uma informação de cada vez: o que a empresa
vende, quem compra, problemas resolvidos, dificuldades de compra, valor médio
de uma venda e critérios de decisão. A IA consolida o contexto salvo e as
respostas do gestor em dados estruturados e devolve uma resposta conversacional
na mesma geração, sem pedidos agrupados. Dúvidas recebem explicação e uma
reformulação da pergunta; não saber a resposta não encerra a conversa. A IA
pode usar possibilidades do nicho informado para explicar, mas não registra
esses exemplos como fatos da empresa. Campos explicitamente adiados pelo gestor são
pulados até que ele forneça os dados ou peça para retomá-los. Se apenas campos
adiados restarem, o resumo continua incompleto e Salvar permanece indisponível.
Os adiamentos são preservados ao continuar uma conversa longa pelo resumo.
Não são usadas suposições, exemplos ou valores genéricos para completar lacunas.
Informações ainda desconhecidas permanecem pendentes, inclusive o valor da venda, que não é
convertido em zero. O público pode ser descrito pelo tipo de empresa, sem
exigir cargo ou porte quando esses detalhes não foram informados.

Enviar uma resposta atualiza somente o rascunho. O botão `Salvar` é habilitado
quando os seis itens estão completos, há alterações e nenhuma resposta está
pendente de envio ou processamento. Ele grava exatamente o resumo revisado,
sem uma nova geração de IA. Não há formulário paralelo de edição manual.
Falhas preservam a resposta e o resumo para nova tentativa. Conversas longas
compactam automaticamente o contexto enviado, preservando o resumo, os
adiamentos e as trocas recentes. O histórico visível e a resposta não enviada
permanecem, sem gravar a configuração automaticamente.

Abrir a página ou conversar não altera o contexto comercial nem a jornada de
treino. O consumo de IA é registrado nas tabelas existentes de uso e telemetria.
Respostas e rascunhos não salvos permanecem apenas na sessão da página.
O backend valida o JSON e a autorização administrativa. O framework é sempre
BANT (Budget, Authority, Need, Timing: orçamento, autoridade, necessidade e
prazo), sem escolha de outra metodologia pelo gestor ou pelo modelo de IA.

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
- Ensina o papel de SDR e closer, CRM, personas DiSC e os quatro critérios BANT.
- O CRM apresenta o briefing da conversa ao lado de um formulário já preenchido
  com os dados do mesmo caso. Os valores destacados em negrito no briefing
  correspondem aos campos do formulário. No celular, as duas seções ficam
  empilhadas. A tela usa título sem subtítulo, texto conciso e espaçamentos
  compactos, preservando os fatos do caso e a leitura dos campos. O usuário
  pode avançar diretamente ou ajustar o registro; as
  alterações são preservadas ao voltar, e campos incompletos impedem o avanço.
  O exemplo demonstra o registro de fatos e pendências, sem exigir sua cópia
  manual nem atribuir aprovação semântica às edições.
- Inclui seis situações de associação e tomada de decisão,
  apresentadas uma por vez, com ícone, título e etapas numeradas de 1 a 6.
  Cada resposta deve ser conferida e corrigida antes de avançar. Voltar preserva
  respostas e conferências; editar uma resposta exige conferi-la novamente.
  A prática oferece explicações e tentativas ilimitadas. Cargo não comprova autoridade;
  orçamento desconhecido é uma pendência; data de reunião não é prazo de compra.
- A conclusão exige revisão dos cards, um registro de CRM completo e respostas
  corretas verificadas no servidor. Contadores e pontuação enviados pelo cliente
  não autorizam progressão. O rascunho não tem correção semântica automática;
  a checagem de entendimento ocorre nas situações guiadas.
- Não possui boss fight.
- Explica cada conceito antes da prática, com linguagem de primeiro contato.
  Ao abrir o Nível 0, gera por IA, em segundo plano, um caso fictício baseado no
  mercado, perfil de cliente, dores, objeções e critérios cadastrados da empresa.
  O mesmo caso orienta o rascunho de CRM e a prática BANT durante a atividade.
  Os cards DiSC e BANT apresentam orientações curtas, sem repetir o caso do
  briefing. Ambos usam a mesma altura de referência; os exemplos personalizados
  permanecem no CRM e nas perguntas da prática.
  O avanço pelas explicações de SDR, DiSC e CRM é imediato, independentemente
  dessa geração. Se o caso ainda não estiver pronto ao abrir o formulário,
  somente essa etapa exibe a espera e permite voltar às explicações. Quando
  os dados chegam, o briefing e o formulário aparecem automaticamente, sem
  mudar a etapa se o usuário já tiver voltado. Falhas, limites de uso e a
  opção de tentar novamente são apresentados junto ao CRM. A mesma abertura
  reutiliza o caso, sem novas gerações ao navegar entre as etapas.
- Conceitos, orientações, respostas corretas e progressão continuam
  determinísticos. A IA fornece apenas os dados do caso,
  com saída estruturada validada no servidor; não decide notas nem desbloqueios.
- Contexto incompleto ou falha de IA apresenta orientação para configurar a
  empresa ou tentar novamente, sem substituir o caso por um nicho fixo. O link
  de configuração é oferecido somente ao administrador autenticado.
- As tentativas de geração registram consumo nas tabelas existentes de uso de
  IA e telemetria, sem criar sessão de simulação. Seu custo não entra na média
  por sessão da arena; os tokens continuam incluídos no consumo total.
- Após o onboarding, fica disponível no seletor de nível para revisão. A revisão
  abre sobre a arena e pode ser fechada sem alterar a jornada, a conversa ou o
  CRM em andamento; concluí-la novamente não duplica eventos de conclusão nem
  reinicia níveis. A geração solicitada registra apenas o consumo técnico.
  Para SDRs, o seletor permite apenas revisar o Nível 0 ou permanecer no nível
  atual. A primeira conclusão continua obrigatória.
- Administradores podem abrir o Nível 0 para revisão desde o primeiro acesso e
  selecionar qualquer nível de 1 a 5, nas fases de briefing, aquecimento,
  simulação e boss. Os controles ficam disponíveis antes e durante a tentativa;
  a autorização é validada no servidor e altera somente a própria jornada.
  Trocar de nível ou fase salva o CRM antes de encerrar a tentativa atual; uma
  falha de salvamento impede a troca. Esse acesso não registra conclusões de
  níveis nem altera a progressão obrigatória dos SDRs.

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
- Calibração inicial proposta: o boss perde 1 ponto de paciência a cada 10
  segundos ativos. O relógio continua com a aba fechada, pausa enquanto o
  servidor processa um turno e deve ser revisto com evidência pedagógica.

## Requisitos funcionais principais

- RF01: provisionamento automático de tenant no cadastro.
- RF02: configuração dinâmica do contexto comercial pelo gestor.
- RF03: Nível 0 com exemplos contextualizados por IA, flashcards e associação;
  avaliação e progressão determinísticas.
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
- Controle pessoal de tokens, restrito a novas chamadas de IA e sem alterar a
  progressão pedagógica quando uma chamada é bloqueada.

## Infraestrutura atual

- Sem variáveis do Supabase, o app roda em modo demo somente no ambiente local.
- Com Supabase configurado, páginas privadas e APIs exigem sessão válida.
- Não existe fallback silencioso para usuário demo em produção.
- Papéis são lidos de `public.users`.
- O administrador acessa gestão e também pode testar a experiência SDR.
- O cadastro cria o tenant, o perfil administrativo e a configuração inicial.
- RLS permanece habilitado e forçado em todas as tabelas públicas.
- Chamadas novas usam admissão e conciliação por RPCs exclusivas do servidor;
  `record_ai_usage` permanece para compatibilidade histórica.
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
- `sales_framework` (fixo em `BANT`, protegido por constraint no banco)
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

Uma sessão v2 abrange toda a tentativa, não uma mensagem. `state_version` e
`crm_version` controlam concorrência separadamente; fatos ocultos e critérios
ficam no contexto privado. Sessões v1 preservam seus resultados originais e
não recebem evidência pedagógica v2 inferida.

### `simulation_turns` e `ai_generation_attempts`

Turnos possuem UUID idempotente e estados `reserved`, `committed`, `failed`
ou `uncertain`.
Somente o histórico confirmado entra no contexto da próxima resposta. Cada
chamada real ao provider possui outro UUID e relaciona-se ao turno por
`related_turn_id`, e à sessão por `related_session_id`. Um fallback pode gerar
mais de uma chamada técnica no mesmo turno; tokens são somados por chamada,
sem duplicar a sessão ou usar marcadores contábeis como consumo.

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
- Consultas sensíveis usam tenant e papel de `public.users`, depois de validar
  a sessão; claims ou IDs enviados pelo cliente não são autoridade de domínio.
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

Tokens, latência e custo estimado ficam no Perfil, no relatório do próprio
usuário. O Perfil também permite editar nome e senha e definir o limite mensal.
O e-mail é apenas informativo. O mês segue America/Sao_Paulo; zero bloqueia
novas chamadas e alterar o limite não apaga o uso já registrado. Uma chamada
admitida pode terminar acima do teto, mas a próxima deve ser bloqueada. Falhas
na leitura ou gravação de consumo não são tratadas como saldo disponível.

Os gráficos usam os componentes Chart e Card do shadcn já presentes no projeto.
Progresso por nível aparece em barras agrupadas, retenção de paciência em área
e gaps de competência em barras horizontais. Cores, legendas e tooltips usam
os tokens da marca; contagens permanecem inteiras e percentuais são identificados
na escala e no tooltip. Os gráficos permitem consultar valores pelo teclado,
e listas vazias apresentam um estado sem dados. Filtros de período e exportações
ficam em uma faixa compacta abaixo do cabeçalho. O intervalo é inclusivo na data
inicial e exclusivo no fim em America/Sao_Paulo. Lacunas não viram valores zero.
Gaps contam violações ou critérios ausentes em derrota terminal por sessão e
critério; uma evidência ainda pendente ou um acerto não é gap. A cobertura
legada/v2 é explícita, e progresso representa o estado atual da jornada.

O export `academic-v2` materializa cinco fontes em um snapshot SQL imutável,
pagina sem truncamento silencioso e verifica contagens/tokens antes de entregar
JSON ou CSV. Exclui mensagens, CRM livre, credenciais e extensões desconhecidas;
preserva a proveniência histórica. A metodologia está em
[analytics-metrics.md](analytics-metrics.md) e o contrato em
[xapi-sg-schema.md](xapi-sg-schema.md).

O projeto deve permitir avaliar viabilidade técnica, latência de streaming,
custo operacional de IA, eficácia do loop anti-chute e evolução da aprendizagem.
A página de questionário TAM não integra mais a experiência; seus registros
históricos continuam preservados no banco e na exportação acadêmica. A
Performance oferece download CSV; a API mantém também seu contrato JSON.

## Decisões de implementação

- Não reduzir o produto a um chat com IA.
- Não misturar dados entre tenants.
- Não registrar telemetria instrucional em formato solto.
- Não remover a barra de paciência, boss fights ou loop anti-chute.
- Não transformar o Nível 0 em IA aberta.
- Não criar dashboards apenas cosméticos.
- Não usar imagens ou avatares de personagens.
- Preservar as personas comportamentais necessárias à avaliação pedagógica.
- Não transformar o limite pessoal de IA em bloqueio de acesso à plataforma.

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
