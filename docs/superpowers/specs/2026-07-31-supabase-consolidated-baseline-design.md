# Design da baseline consolidada do Supabase

**Data:** 2026-07-31  
**Atualização:** 2026-08-01  
**Status:** aprovada, atualizada para o modelo gratuito  
**Escopo:** representar o schema atual em uma única migration reproduzível.

## Contexto

As migrations históricas foram substituídas por uma baseline que cria
diretamente o estado final do banco. Os dados anteriores do projeto hospedado
foram autorizados para descarte.

O produto atual é gratuito. A base não armazena estados comerciais nem limites
de uso. O uso de IA permanece registrado
somente para medir tokens, latência e custo técnico estimado.

## Restrições

- Não usar Docker.
- Não manter `supabase/config.toml` no repositório.
- Usar o MCP Supabase configurado globalmente para operações hospedadas.
- Confirmar referência, URL e inventário antes de qualquer mutação remota.
- Manter `tenant_id` como limite obrigatório de isolamento.
- Habilitar e forçar RLS em todas as tabelas públicas.
- Trabalhar sem commits e sem worktrees.

## Objetos da baseline

### Extensão e schemas

- `pgcrypto`
- `public`
- `private`, reservado aos helpers internos de autorização e triggers

### Enums

- `public.user_role`: `admin`, `sdr`
- `public.game_phase`: `briefing`, `warmup`, `simulation`, `boss`

### Tabelas

- `tenants`
- `users`
- `tenant_config`
- `tenant_config_audit`
- `user_journey`
- `simulation_sessions`
- `telemetry_xapi`
- `ai_usage`
- `tam_responses`

### Funções

- `private.current_tenant_id()`
- `private.current_user_role()`
- `private.handle_new_auth_user()`
- `private.touch_updated_at()`
- `public.record_ai_usage(uuid, uuid, uuid, text, text, integer, integer, integer, numeric)`

`record_ai_usage` é `SECURITY DEFINER`, fixa o `search_path`, exige sessão,
confere tenant e usuário e insere provider, modelo, tokens, TTFB e custo técnico
estimado. Entre os papéis da Data API, somente `authenticated` recebe execução.

### Triggers

- `on_auth_user_created` em `auth.users`
- `tenants_touch_updated_at`
- `users_touch_updated_at`
- `tenant_config_touch_updated_at`
- `user_journey_touch_updated_at`

O trigger de cadastro cria um tenant com nome derivado do domínio do e-mail,
registra o primeiro perfil como `admin` e cria a configuração comercial inicial.

## RLS e privilégios

| Tabela | Leitura por `authenticated` | Escrita por `authenticated` |
| --- | --- | --- |
| `tenants` | Próprio tenant | Admin atualiza somente `name` |
| `users` | Usuários do próprio tenant | Próprio usuário ou admin atualiza somente `full_name` |
| `tenant_config` | Próprio tenant | Admin insere e atualiza |
| `tenant_config_audit` | Admin do próprio tenant | Admin insere |
| `user_journey` | Próprio usuário ou admin do tenant | Próprio usuário insere e atualiza |
| `simulation_sessions` | Próprio usuário ou admin do tenant | Próprio usuário insere e atualiza |
| `telemetry_xapi` | Próprio tenant | Usuário insere evento próprio |
| `ai_usage` | Próprio tenant | Sem escrita direta; somente RPC |
| `tam_responses` | Admin do tenant | Próprio usuário insere |

A migration revoga privilégios amplos antes de conceder operações explícitas,
evita grants globais de escrita e mantém `USING` e `WITH CHECK` nas políticas de
alteração.

## Validação

Antes de aplicar a baseline hospedada:

1. Confirmar que existe exatamente uma migration.
2. Validar que as nove tabelas têm RLS habilitada e forçada.
3. Validar funções, triggers, índices, políticas e grants.
4. Exercitar o cadastro e confirmar tenant, admin e configuração inicial.
5. Confirmar que `record_ai_usage` rejeita outro tenant ou usuário.
6. Executar testes, typecheck, lint e build.
7. Confirmar o projeto alvo pelo MCP antes de DDL.

## Critérios de aceite

- Exatamente uma migration permanece em `supabase/migrations/`.
- A migration cria dois enums e nove tabelas.
- RLS está habilitada e forçada em todas as tabelas públicas.
- Os grants efetivos correspondem à matriz desta spec.
- O cadastro provisiona acesso gratuito sem limites de uso.
- O uso de IA registra métricas técnicas sem limitar a simulação.
- A documentação e os contratos TypeScript refletem o mesmo schema.

## Referências

- [Fluxo de migrations da Supabase](https://supabase.com/docs/guides/deployment/database-migrations)
- [Segurança de banco e RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)
