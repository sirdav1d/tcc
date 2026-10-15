# Conciliação de consumo de IA

O registro numérico é `public.ai_usage`. `ai_generation_attempts` controla a
admissão e não possui contadores a somar. As RPCs deste fluxo são exclusivas de
`service_role`; nenhuma interface permite apagar consumo ou liberar uma
pendência manualmente.

Uma tentativa começa `active`, com lease de até 60 segundos. O servidor também
limita a espera pelo provedor a 60 segundos e transmite o cancelamento. Um
provedor pode continuar executando após o cancelamento: expiração **não** libera
a reserva. O relatório trata `active` expirado como pendente; a próxima admissão
materializa `uncertain`. Uma resposta sem ambos os contadores reais permanece
pendente, inclusive quando não há limite pessoal definido e após virar o mês.

Se o processo continua vivo e a promise original entrega usage depois do
cancelamento, o servidor tenta a mesma conciliação com o UUID original. Isso não
é uma fila durável: encerramento do processo pode impedir esse callback.

## Procedimento confiável

1. Um operador autorizado consulta `ai_generation_attempts` pelo usuário e
   tenant, identificando UUID, modelo, início, `related_session_id` e
   `related_turn_id`. Consultar
   também `ai_usage.id = attempt.id` para distinguir uma resposta de gravação
   perdida de uma gravação ausente.
2. Obter evidência real da chamada original no provedor ou nos registros de
   observabilidade. Não estimar tokens pelo tamanho do texto, não usar zero para
   preencher valores desconhecidos e não repetir a geração para medir consumo.
3. Somente com os tokens reais de entrada e saída, executar
   `settle_ai_attempt(p_tenant_id, p_user_id, p_attempt_id, p_prompt_tokens,
   p_completion_tokens, p_estimated_cost_usd, p_duration_ms, p_ttfb_ms)` com o
   **mesmo UUID**. Custo, duração e TTFB podem ser SQL `NULL` se indisponíveis.
   Para uma tentativa já conciliada, repetir exatamente os valores existentes:
   a função recusa payloads conflitantes, sem sobrescrever os registros.
4. Confirmar `state = 'settled'`, uma única linha `ai_usage.id = attempt.id`
   e ausência de outras tentativas pendentes. O contador pertence ao mês de
   `started_at`, em `America/Sao_Paulo`, mesmo se a conciliação ocorrer depois.
5. Na arena, conferir separadamente o turno em `simulation_turns`. Uso
   conciliado não comprova que o resultado pedagógico foi comitado. Se o
   processo caiu depois de `settle` e antes de `commit_simulation_turn`, a
   leitura/repetição com o UUID original deve recuperar o resultado já
   confirmado ou fechar o turno com falha segura, conservando consumo e
   histórico confirmado. Não fabricar avaliação nem repetir provider para
   substituir uma resposta perdida. Enquanto alguma chamada do turno estiver
   `active`/`uncertain`, o turno permanece pendente e a nova admissão é bloqueada.

Se não existir usage, identificador ou evidência suficiente para relacionar a
chamada original ao consumo do provedor, **não há recuperação automática segura**.
A pendência permanece explícita. Uma decisão operacional adicional é necessária;
não existe timeout que invente consumo nem botão de reset que o descarte.

O cancelamento comprovadamente anterior à invocação usa
`cancel_uninvoked_ai_attempt`; não insere linha de consumo. Essa RPC não pode ser
usada para limpar uma chamada já enviada ou para contornar uma cota.

## Dados históricos e exportação

Nenhuma linha antiga é alterada ou apagada. O custo histórico armazenado é
preservado; zeros antigos não podem ser reclassificados retroativamente sem
evidência. Novas chamadas com preço desconhecido usam `NULL`; modelos gratuitos
reconhecidos e preços explicitamente configurados como zero usam `0`.

Tentativas novas gravam `session_id = NULL` e, na arena, `related_session_id`.
Chamadas da arena v2 também gravam `related_turn_id`; chamadas de fallback têm
UUID próprio no mesmo turno. O commit legado pode manter o índice único antigo
com um marcador de zero tokens, identificado por
`provider = 'accounting-marker'`. O relatório pessoal e o
adaptador de exportação omitem esse marcador. O adaptador exporta
`related_session_id ?? session_id`, preservando as colunas CSV e incluindo todas
as tentativas reais na referência da sessão. Custo desconhecido vira célula vazia.
O export `academic-v2` distingue custo desconhecido de zero e preserva os IDs
e a proveniência. O [schema](xapi-sg-schema.md) descreve sua projeção autorizada;
[analytics-metrics.md](analytics-metrics.md) define os denominadores.

## Estado de ativação e verificação

A migração `20260906052559_personal_ai_usage_quota.sql` foi aplicada pelo MCP no
projeto existente em 6 de setembro de 2026. O conteúdo aplicado tem SHA-256
`1b23990e2cbd4597a2c7a880331b293840991bdc152016acae65944868650880`.

Consultas somente de leitura confirmaram as novas colunas, RLS habilitada e
forçada nas duas tabelas, ausência de acesso para `anon` e `authenticated` e
execução das seis funções restrita a `service_role`. Todas usam `SECURITY INVOKER`
e `search_path` vazio. A API recusou leitura anônima das tabelas e do relatório
com `42501`; o relatório também recusou um tenant incompatível com o usuário.

O relatório real passou na validação de esquema da aplicação. Sua soma e
quantidade de registros corresponderam à leitura direta de `ai_usage` do próprio
usuário no mês. Três páginas de 20, 20 e 2 registros não apresentaram duplicações.
Nenhum nome, senha, limite ou registro de consumo foi alterado nessa verificação.

O advisor de segurança retornou avisos informativos de RLS sem políticas nas
duas tabelas. Isso é intencional: elas são exclusivas do servidor, sem acesso
direto do cliente. Também indicou proteção contra senhas vazadas desabilitada,
uma configuração de Auth que não foi alterada nesta tarefa. Consulte a
[orientação do Supabase](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).

O registro de 6 de setembro acima é histórico. Em 7 de setembro a remediação
acrescentou vínculo por turno e executou os cenários abaixo no **mesmo projeto
autorizado**, usando tenants/usuários descartáveis por teste e limpeza por UUID.
Nenhum outro projeto foi criado. Os cenários abaixo registram a evidência SQL
real; testes TypeScript não a substituem.

- Duas conexões admitindo o mesmo usuário: exatamente uma entra; outro usuário
  independente continua elegível. O lock deve serializar também alteração do
  limite e conciliação. As RPCs de cota usam `FOR NO KEY UPDATE` no usuário,
  compatível com o `KEY SHARE` adquirido por FKs nas transações existentes de
  sessão/telemetria. Verificar também, em duas conexões, conciliação concorrente
  com `record_crm_field_event` e `commit_simulation_outcome`, sem deadlock.
- Limites `NULL`, zero, abaixo, igual e acima do uso histórico; uma chamada
  admitida pode ultrapassar o teto, bloqueando a seguinte.
- Expiração e virada do mês não liberam tentativa pendente. Uma conciliação
  tardia libera a admissão, contabilizando no mês original.
- Repetir conciliação idêntica não cria segunda linha; payload diferente falha.
- Cancelamento anterior à invocação não cria uso e permite nova admissão.
- `anon` e `authenticated` não executam RPCs nem acessam as novas tabelas;
  usuário/tenant incompatíveis são rejeitados; sessão de outro usuário é recusada.
- Sessão já comitada não admite nova chamada. O commit final e suas tentativas
  preservam a unicidade de `ai_usage.session_id` e não duplicam tokens no CSV.
