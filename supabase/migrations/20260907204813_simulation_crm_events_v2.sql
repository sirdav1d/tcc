-- B03: accepted CRM changes and their minimized telemetry share the PATCH transaction.
-- patch_simulation_crm already owns CAS, ownership and replay (B01); replay executes no UPDATE.
create function private.record_simulation_crm_changes() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.telemetry_xapi(tenant_id,user_id,session_id,xapi_statement)
  select new.tenant_id,new.user_id,new.id,jsonb_build_object(
    'actor',jsonb_build_object('id',new.user_id,'name','SDR'),
    'verb',jsonb_build_object('id',case
      when length(btrim(field.value))=0 then 'cleared-crm-field'
      when field.key='scheduledAt' and new.level_id=5 then 'scheduled-closer-meeting'
      else 'filled-crm-field' end,'display','Atualizou campo CRM'),
    'object',jsonb_build_object('id','crm-field-'||field.key,'definition',jsonb_build_object('name','Campo CRM: '||field.key)),
    'result',jsonb_build_object('extensions',jsonb_build_object(
      'field',field.key,'valueLength',length(btrim(field.value)),
      'completed',length(btrim(field.value))>0,'crmVersion',new.crm_version,'rawValueStoredInTelemetry',false)),
    'context',jsonb_build_object('extensions',jsonb_build_object(
      'tenantId',new.tenant_id,'userId',new.user_id,'sessionId',new.id,
      'levelId',new.level_id,'phase',new.phase,'schemaVersion','xapi-sg-1.0')),
    'timestamp',to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
  from jsonb_each_text(new.crm_state) as field
  where field.key in ('company','contactName','authority','pain','budget','timing','nextStep','scheduledAt','notes')
    and btrim(field.value) is distinct from btrim(coalesce(old.crm_state->>field.key,''));
  return new;
end;
$$;
revoke all on function private.record_simulation_crm_changes() from public,anon,authenticated;
grant execute on function private.record_simulation_crm_changes() to service_role;
create trigger simulation_crm_accepted_changes after update of crm_state on public.simulation_sessions
for each row when (new.schema_version=2 and old.crm_state is distinct from new.crm_state)
execute function private.record_simulation_crm_changes();
