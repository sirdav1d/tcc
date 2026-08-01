# Supabase Auth

Este projeto usa Supabase Auth como fonte de identidade.

## Decisoes

- `auth.users` guarda a identidade autenticada.
- `public.users` guarda `tenant_id`, `role`, email e nome operacional.
- `user_metadata` nao e usado para autorizacao porque pode ser editado pelo usuario.
- `app_metadata` pode ser usado apenas como fallback controlado, mas a fonte principal e `public.users`.
- RLS isola dados por `tenant_id` usando funcoes privadas `private.current_tenant_id()` e `private.current_user_role()`.
- O cadastro inicial cria um tenant gratuito e registra o primeiro usuário como `admin`.

## Variaveis

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SERVICE_ROLE_KEY=
```

`NEXT_PUBLIC_SUPABASE_ANON_KEY` ainda e aceito como alias de compatibilidade.
