# Plano de implementação da baseline consolidada

**Objetivo:** manter uma única migration Supabase alinhada ao produto gratuito,
com isolamento multi-tenant, telemetria acadêmica e privilégio mínimo.

## Restrições

- Trabalhar no workspace atual, sem commits e sem worktrees.
- Escrever documentação em português brasileiro, UTF-8.
- Não usar Docker nem manter `supabase/config.toml`.
- Não executar mutação remota sem confirmar o projeto pelo MCP Supabase.
- Preservar RLS habilitada e forçada nas nove tabelas públicas.

## Tarefa 1 — definir o contrato verificável

- [x] Fazer o teste localizar a única migration SQL.
- [x] Exigir dois enums e nove tabelas.
- [x] Exigir RLS habilitada e forçada.
- [x] Exigir grants mínimos e escrita de `ai_usage` somente pelo RPC.
- [x] Proibir objetos e campos que não pertencem ao modelo gratuito.

## Tarefa 2 — consolidar a migration

- [x] Criar tabelas, constraints e índices finais diretamente.
- [x] Criar helpers privados, trigger de cadastro e `record_ai_usage`.
- [x] Validar sessão, usuário e tenant no RPC.
- [x] Habilitar e forçar RLS em todas as tabelas públicas.
- [x] Revogar privilégios amplos e conceder apenas operações necessárias.
- [x] Manter somente a baseline consolidada.

## Tarefa 3 — alinhar a aplicação

- [x] Remover guards e estados comerciais.
- [x] Remover limites e débitos associados ao uso de IA.
- [x] Preservar tokens, TTFB e custo técnico estimado.
- [x] Atualizar cadastro, landing, readiness, analytics e export acadêmico.
- [x] Remover dependências e scripts que deixaram de ser usados.

## Tarefa 4 — atualizar documentação

- [x] Atualizar `README.md`.
- [x] Atualizar `docs/briefing.md`.
- [x] Atualizar `docs/task-coverage.md`.
- [x] Atualizar a spec da baseline e os exemplos xAPI-SG.

## Tarefa 5 — verificar

- [x] Executar o teste focado da migration.
- [x] Executar a suíte unitária.
- [x] Executar typecheck e lint.
- [x] Executar E2E proporcional e build.
- [x] Verificar dependências, artefatos temporários e referências residuais.
- [ ] Aplicar a baseline hospedada somente quando houver autorização específica.

Comandos:

```bash
npm test -- tests/unit/supabase-policy-hardening.test.ts
npm test
npm run typecheck
npm run lint
npm run test:e2e
npm run build
```
