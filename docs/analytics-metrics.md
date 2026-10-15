# Métricas de aprendizagem

O dashboard usa a RPC `tenant_analytics_snapshot`, acessível somente ao servidor
com `service_role`. O adapter deriva ator e tenant da sessão autenticada; a
função revalida o papel administrativo no banco. A agregação lê todas as fontes
do tenant em uma única instrução SQL, sem limites de 500 linhas e sem joins
entre grãos que multipliquem o consumo.

## Período e calendário

Datas da interface representam o calendário IANA `America/Sao_Paulo`, inclusive
o histórico de horário de verão. O banco mantém timestamps UTC. O filtro é
`[from,toExclusive)`: o início do dia seguinte ao campo Até fica de fora.

Presets 7/30/90 dias incluem o dia atual de São Paulo. Um início sem fim termina
hoje. Um fim sem início começa na primeira fonte histórica do tenant anterior
ao fim, normalizada para o começo do dia; sem fontes, representa somente o dia
final vazio. Valores inválidos, invertidos ou ambíguos são recusados.

## Grãos e denominadores

- **SDRs ativos:** usuários com papel SDR e atividade confirmada no período:
  avaliação v2 vinculada a turno confirmado, resposta de flashcard/conclusão N0
  ou sessão legada terminal. Journeys sem atividade não tornam alguém ativo.
- **Paciência média:** uma amostra por sessão de simulação/boss concluída ou
  perdida, usando `completed_at`. Mede pontos de paciência final (0–100).
  Não é razão entre paciência final e inicial. Dias sem amostra recebem
  `null`, nunca zero; a tabela mostra a quantidade de amostras.
- **Boss vencidos:** sessões boss com status completed / sessões boss terminais
  (completed ou game_over), pela data de conclusão. Falhas de provider,
  recusas, abandono e sessões abertas não entram como derrota.
- **Gaps:** sessões com um erro / sessões avaliadas em que o critério se aplica.
  Eventos repetidos do mesmo turno e erros repetidos numa sessão não aumentam
  a contagem. Critérios pendentes (`missing:`) durante a conversa não são
  falhas; tornam-se ausência terminal somente quando o desfecho é lost.
  Violações explícitas (`violated:`) contam no momento em que ocorrem.
  Técnica bem aplicada e CRM limpo não são falhas por inferência.
  Confronto e desconto automático são proibições transversais da rubrica;
  decisão de fit usa o critério N1. Os percentuais podem se sobrepor.
- **Tokens:** soma de prompt/completion de cada linha real de ai_usage no
  período. Exclui accounting-marker; não soma novamente tokens da telemetria.
- **Custo médio por sessão:** soma usos por
  `coalesce(related_session_id,session_id)`, depois média das sessões
  distintas. Uso instrucional sem sessão não entra nessa média. Custo
  desconhecido mantém resultado null, com contagem explícita de tentativas
  sem estimativa. Zero conhecido permanece zero.
- **TTFB p95:** nearest rank (`percentile_disc(0.95)`) das amostras não nulas
  de ai_usage, uma por tentativa técnica, sem fallback para telemetria.
- **Progresso por nível:** estado atual das journeys no momento da consulta.
  Não pretende reconstruir um estado histórico do período.

## Cobertura e dados legados

Gaps exigem `pedagogy-v2`, evento evaluated-turn estruturado e vínculo com
turno confirmado de uma sessão v2 do mesmo usuário e tenant. Eventos legados
não recebem uma avaliação v2 inventada. O dashboard informa sessões legadas
terminais e tentativas com avaliações v2, além dos denominadores por critério.
Ausência de amostra não comprova sucesso ou falha.

As métricas de desfecho usam a conclusão da sessão; a exportação histórica pode
usar início da sessão e timestamps próprios de cada fonte. Portanto, não se
deve presumir que a quantidade de sessões no arquivo seja o denominador de
boss de um período sem considerar esses relógios. O contrato de exportação
completa e sua proveniência são documentados separadamente.
