# Supabase Auth

Este projeto usa Supabase Auth como fonte de identidade.

## Decisoes

- `auth.users` guarda a identidade autenticada.
- `public.users` guarda `tenant_id`, `role`, email e nome operacional.
- `user_metadata` nao e usado para autorizacao porque pode ser editado pelo usuario.
- `app_metadata` nunca autoriza tenant ou papel; a fonte unica desses atributos e
  `public.users`.
- RLS isola dados por `tenant_id` usando funcoes privadas `private.current_tenant_id()` e `private.current_user_role()`.
- O cadastro inicial cria um tenant gratuito e registra o primeiro usuário como `admin`.

## Mutacoes de dominio

- Clientes autenticados possuem somente leitura RLS para configuracao, jornada,
  sessoes e evidencias; nao recebem `INSERT`, `UPDATE` ou `DELETE` diretos nessas
  tabelas.
- O servidor autentica e autoriza o actor antes de chamar as RPCs atomicas com a
  `SUPABASE_SERVICE_ROLE_KEY`. O cliente administrativo fica somente em modulos
  `server-only`, depois dessa verificacao; essa chave nao pode usar prefixo
  `NEXT_PUBLIC_` nem ser importada por componentes client-side.
- As RPCs `save_tenant_config_with_audit`, `complete_level_zero`,
  `commit_simulation_outcome` e `record_crm_field_event` executam como
  `SECURITY INVOKER`, com `search_path` vazio, e concedem `EXECUTE` somente a
  `service_role`.
- Toda RPC que recebe uma sessao confere no banco `tenant_id`, `user_id` e
  `session_id`; o resultado de uma simulacao registra no maximo um uso de IA por
  sessao.

## Fronteiras da aplicacao

- Mutacoes internas da interface passam por Server Actions em `src/actions`; elas
  validam o payload e derivam actor, tenant e papel no servidor.
- `/api/simulations/message` e a unica excecao HTTP interna: ele transmite SSE e
  persiste o resultado por `commit_simulation_outcome` em uma unica transacao.
- `save_tenant_config_with_audit`, `complete_level_zero`,
  `commit_simulation_outcome` e `record_crm_field_event` sao as RPCs atomicas de
  mutacao de dominio. `record_ai_usage` permanece restrita a `service_role` para
  compatibilidade e e validada pela sessao correspondente.

## Variaveis

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SERVICE_ROLE_KEY=
```

`NEXT_PUBLIC_SUPABASE_ANON_KEY` ainda e aceito como alias de compatibilidade.
