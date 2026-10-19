-- BANT is the single qualification framework for existing and new tenants.
-- Historical audit entries remain intact.
update public.tenant_config
set sales_framework = 'BANT'
where sales_framework <> 'BANT';

alter table public.tenant_config
  alter column sales_framework set default 'BANT',
  add constraint tenant_config_sales_framework_bant
    check (sales_framework = 'BANT');
