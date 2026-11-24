-- Blindagem AppSec (Pilar 1, 5, 6, 8, 9 e 10):
-- - Sessões revogáveis server-side (`app_sessions`) + `session_version`
-- - Rate limiting distribuído (`private.rate_limits`)
-- - Logs imutáveis de auditoria (`security_audit_logs`)
-- - Políticas RLS explícitas deny-all nas tabelas públicas
-- - Isolamento de RPCs legadas no esquema private
-- - Colunas explícitas, verificação constant-time do segredo e guarda anti-IDOR / não-repúdio

alter table public.app_users
  add column if not exists session_version integer not null default 1;

create table if not exists public.app_sessions (
  jti uuid primary key,
  user_id uuid not null references public.app_users(id) on delete cascade,
  session_version integer not null,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_app_sessions_user
  on public.app_sessions (user_id, expires_at);

alter table public.app_sessions enable row level security;
revoke all on table public.app_sessions from public, anon, authenticated;

create table if not exists public.security_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references public.app_users(id) on delete set null,
  action text not null,
  target_type text,
  target_id text,
  ip_hash text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_security_audit_logs_created
  on public.security_audit_logs (created_at desc);

alter table public.security_audit_logs enable row level security;
revoke all on table public.security_audit_logs from public, anon, authenticated;

create table if not exists private.rate_limits (
  bucket_key text primary key,
  hits integer not null default 1,
  reset_at timestamptz not null
);

create index if not exists idx_rate_limits_reset
  on private.rate_limits (reset_at);

revoke all on table private.rate_limits from public, anon, authenticated;

-- Políticas explícitas deny-all nas tabelas public (zero acesso direto anon/authenticated, zero USING(true))
do $$
declare
  t text;
begin
  foreach t in array array['app_users', 'entities', 'monthly_budgets', 'entity_line_allocations', 'app_sessions', 'security_audit_logs']
  loop
    if not exists (
      select 1 from pg_policies
      where schemaname = 'public' and tablename = t and policyname = 'deny_all_direct'
    ) then
      execute format(
        'create policy deny_all_direct on public.%I as restrictive for all to anon, authenticated using (false) with check (false)',
        t
      );
    end if;
  end loop;
end $$;

-- Move RPCs legadas/ociosas do schema public para private e revoga acesso público
do $$
begin
  if to_regprocedure('public.rpc_create_user(text,text,text,text,text)') is not null then
    execute 'revoke all on function public.rpc_create_user(text,text,text,text,text) from public, anon, authenticated';
    execute 'alter function public.rpc_create_user(text,text,text,text,text) set schema private';
  end if;
  if to_regprocedure('public.rpc_list_users(text)') is not null then
    execute 'revoke all on function public.rpc_list_users(text) from public, anon, authenticated';
    execute 'alter function public.rpc_list_users(text) set schema private';
  end if;
  if to_regprocedure('public.rpc_get_user_by_username(text,text)') is not null then
    execute 'revoke all on function public.rpc_get_user_by_username(text,text) from public, anon, authenticated';
    execute 'alter function public.rpc_get_user_by_username(text,text) set schema private';
  end if;
  if to_regprocedure('public.rpc_update_user_password(text,uuid,text)') is not null then
    execute 'revoke all on function public.rpc_update_user_password(text,uuid,text) from public, anon, authenticated';
    execute 'alter function public.rpc_update_user_password(text,uuid,text) set schema private';
  end if;
end $$;

-- Comparação em tempo constante do segredo de servidor no esquema private
create or replace function private.verify_server_secret(p_secret text)
returns void
language plpgsql
security definer
set search_path = public, private, extensions
as $$
declare
  v_expected text;
  v_given text;
  v_diff integer := 0;
  i integer;
begin
  if p_secret is null or length(p_secret) < 32 then
    raise exception 'Unauthorized' using errcode = '28000';
  end if;

  select secret_hash into v_expected
  from private.server_secrets
  where key = 'app_db_secret';

  if v_expected is null then
    raise exception 'Server secret not initialized' using errcode = '28000';
  end if;

  v_given := encode(extensions.digest(convert_to(p_secret, 'UTF8'), 'sha256'), 'hex');
  if length(v_given) <> 64 or length(v_expected) <> 64 then
    raise exception 'Unauthorized' using errcode = '28000';
  end if;

  for i in 1..64 loop
    v_diff := v_diff | (ascii(substr(v_given, i, 1)) # ascii(substr(v_expected, i, 1)));
  end loop;

  if v_diff <> 0 then
    raise exception 'Unauthorized' using errcode = '28000';
  end if;
end;
$$;

revoke all on function private.verify_server_secret(text) from public, anon, authenticated;

-- Busca de usuário para autenticação com session_version
create or replace function public.rpc_get_user_for_login(
  p_secret text,
  p_username text
)
returns table (
  id uuid,
  username text,
  display_name text,
  role text,
  password_hash text,
  is_active boolean,
  session_version integer
)
language plpgsql
security definer
set search_path = public, private, extensions
as $$
begin
  perform private.verify_server_secret(p_secret);
  return query
  select u.id, u.username, u.display_name, u.role, u.password_hash, u.is_active, u.session_version
  from public.app_users u
  where lower(u.username) = lower(trim(p_username))
  limit 1;
end;
$$;

-- Atualização de senha atômica com rotação de session_version e revogação de sessões ativas
create or replace function public.rpc_rotate_user_password(
  p_secret text,
  p_user_id uuid,
  p_password_hash text
)
returns integer
language plpgsql
security definer
set search_path = public, private, extensions
as $$
declare
  v_new_version integer;
begin
  perform private.verify_server_secret(p_secret);

  update public.app_users
  set password_hash = p_password_hash,
      session_version = session_version + 1,
      updated_at = now()
  where id = p_user_id and is_active = true
  returning session_version into v_new_version;

  if v_new_version is null then
    return null;
  end if;

  update public.app_sessions
  set revoked_at = now()
  where user_id = p_user_id and revoked_at is null;

  return v_new_version;
end;
$$;

-- Criação, validação e revogação de sessões server-side
create or replace function public.rpc_create_session(
  p_secret text,
  p_jti uuid,
  p_user_id uuid,
  p_session_version integer,
  p_expires_at timestamptz
)
returns void
language plpgsql
security definer
set search_path = public, private, extensions
as $$
begin
  perform private.verify_server_secret(p_secret);

  update public.app_sessions
  set revoked_at = expires_at
  where user_id = p_user_id and revoked_at is null and expires_at <= now();

  insert into public.app_sessions (jti, user_id, session_version, expires_at)
  values (p_jti, p_user_id, p_session_version, p_expires_at);
end;
$$;

create or replace function public.rpc_validate_session(
  p_secret text,
  p_jti uuid,
  p_user_id uuid,
  p_session_version integer
)
returns table (
  id uuid,
  username text,
  display_name text,
  role text,
  session_version integer
)
language plpgsql
security definer
set search_path = public, private, extensions
as $$
begin
  perform private.verify_server_secret(p_secret);

  return query
  select u.id, u.username, u.display_name, u.role, u.session_version
  from public.app_sessions s
  join public.app_users u on u.id = s.user_id
  where s.jti = p_jti
    and s.user_id = p_user_id
    and s.revoked_at is null
    and s.expires_at > now()
    and u.is_active = true
    and u.session_version = p_session_version
    and s.session_version = p_session_version
  limit 1;
end;
$$;

create or replace function public.rpc_revoke_session(
  p_secret text,
  p_jti uuid
)
returns void
language plpgsql
security definer
set search_path = public, private, extensions
as $$
begin
  perform private.verify_server_secret(p_secret);

  update public.app_sessions
  set revoked_at = now()
  where jti = p_jti and revoked_at is null;
end;
$$;

-- Rate limiting distribuído no banco
create or replace function public.rpc_check_rate_limit(
  p_secret text,
  p_bucket_key text,
  p_max_hits integer,
  p_window_seconds integer
)
returns table (
  allowed boolean,
  remaining integer,
  retry_after_seconds integer
)
language plpgsql
security definer
set search_path = public, private, extensions
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_hits integer;
  v_reset_at timestamptz;
begin
  perform private.verify_server_secret(p_secret);

  insert into private.rate_limits as rl (bucket_key, hits, reset_at)
  values (p_bucket_key, 1, v_now + make_interval(secs => p_window_seconds))
  on conflict (bucket_key) do update
  set hits = case when rl.reset_at <= v_now then 1 else rl.hits + 1 end,
      reset_at = case when rl.reset_at <= v_now then v_now + make_interval(secs => p_window_seconds) else rl.reset_at end
  returning rl.hits, rl.reset_at into v_hits, v_reset_at;

  return query
  select
    (v_hits <= p_max_hits),
    greatest(p_max_hits - v_hits, 0),
    greatest(ceil(extract(epoch from (v_reset_at - v_now)))::integer, 1);
end;
$$;

create or replace function public.rpc_clear_rate_limit(
  p_secret text,
  p_bucket_key text
)
returns void
language plpgsql
security definer
set search_path = public, private, extensions
as $$
begin
  perform private.verify_server_secret(p_secret);

  update private.rate_limits
  set hits = 0,
      reset_at = now()
  where bucket_key = p_bucket_key;
end;
$$;

-- Auditoria imutável de ações críticas
create or replace function public.rpc_write_audit_log(
  p_secret text,
  p_actor_user_id uuid,
  p_action text,
  p_target_type text,
  p_target_id text,
  p_ip_hash text,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public, private, extensions
as $$
begin
  perform private.verify_server_secret(p_secret);

  insert into public.security_audit_logs (
    actor_user_id,
    action,
    target_type,
    target_id,
    ip_hash,
    metadata
  )
  values (
    p_actor_user_id,
    p_action,
    p_target_type,
    p_target_id,
    p_ip_hash,
    coalesce(p_metadata, '{}'::jsonb)
  );
end;
$$;

-- Blindagem das RPCs de negócio: colunas explícitas, anti-auto-referência e não-repúdio
create or replace function public.rpc_list_entities(
  p_secret text,
  p_include_inactive boolean default false
)
returns setof public.entities
language plpgsql
security definer
set search_path = public, private, extensions
as $$
begin
  perform private.verify_server_secret(p_secret);
  return query
  select
    e.id,
    e.slug,
    e.name,
    e.entity_type,
    e.product_line,
    e.volume_source_entity_id,
    e.tracks_units,
    e.tracks_industrialization,
    e.industrialization_label,
    e.pis_cofins_rate,
    e.tracks_rent,
    e.tracks_investment,
    e.sort_order,
    e.is_active,
    e.created_at,
    e.updated_at
  from public.entities e
  where p_include_inactive or e.is_active = true
  order by e.sort_order asc, e.name asc;
end;
$$;

create or replace function public.rpc_upsert_entity(
  p_secret text,
  p_payload jsonb
)
returns public.entities
language plpgsql
security definer
set search_path = public, private, extensions
as $$
declare
  v_id uuid;
  v_source_id uuid;
  v_result public.entities;
begin
  perform private.verify_server_secret(p_secret);
  v_id := nullif(p_payload->>'id', '')::uuid;
  v_source_id := nullif(p_payload->>'volume_source_entity_id', '')::uuid;

  if v_id is not null then
    if v_source_id is not null and v_source_id = v_id then
      raise exception 'Invalid volume source entity';
    end if;

    update public.entities
    set name = coalesce(nullif(trim(p_payload->>'name'), ''), name),
        entity_type = coalesce(nullif(p_payload->>'entity_type', ''), entity_type),
        product_line = coalesce(nullif(p_payload->>'product_line', ''), product_line),
        volume_source_entity_id = case
          when p_payload ? 'volume_source_entity_id' then v_source_id
          else volume_source_entity_id
        end,
        tracks_units = coalesce((p_payload->>'tracks_units')::boolean, tracks_units),
        tracks_industrialization = coalesce((p_payload->>'tracks_industrialization')::boolean, tracks_industrialization),
        industrialization_label = coalesce(nullif(trim(p_payload->>'industrialization_label'), ''), industrialization_label),
        pis_cofins_rate = coalesce((p_payload->>'pis_cofins_rate')::numeric, pis_cofins_rate),
        tracks_rent = coalesce((p_payload->>'tracks_rent')::boolean, tracks_rent),
        tracks_investment = coalesce((p_payload->>'tracks_investment')::boolean, tracks_investment),
        sort_order = coalesce((p_payload->>'sort_order')::integer, sort_order),
        is_active = coalesce((p_payload->>'is_active')::boolean, is_active),
        updated_at = now()
    where id = v_id
    returning * into v_result;

    if v_result.id is null then
      raise exception 'Entity not found';
    end if;
    return v_result;
  else
    insert into public.entities (
      slug,
      name,
      entity_type,
      product_line,
      volume_source_entity_id,
      tracks_units,
      tracks_industrialization,
      industrialization_label,
      pis_cofins_rate,
      tracks_rent,
      tracks_investment,
      sort_order,
      is_active
    )
    values (
      trim(p_payload->>'slug'),
      trim(p_payload->>'name'),
      p_payload->>'entity_type',
      coalesce(nullif(p_payload->>'product_line', ''), 'geral'),
      v_source_id,
      coalesce((p_payload->>'tracks_units')::boolean, false),
      coalesce((p_payload->>'tracks_industrialization')::boolean, false),
      coalesce(nullif(trim(p_payload->>'industrialization_label'), ''), 'Industrialização de Big Bag'),
      coalesce((p_payload->>'pis_cofins_rate')::numeric, 0.0925),
      coalesce((p_payload->>'tracks_rent')::boolean, false),
      coalesce((p_payload->>'tracks_investment')::boolean, false),
      coalesce((p_payload->>'sort_order')::integer, 200),
      coalesce((p_payload->>'is_active')::boolean, true)
    )
    returning * into v_result;
    return v_result;
  end if;
end;
$$;

create or replace function public.rpc_list_budgets(
  p_secret text,
  p_years integer[] default null
)
returns setof public.monthly_budgets
language plpgsql
security definer
set search_path = public, private, extensions
as $$
begin
  perform private.verify_server_secret(p_secret);
  return query
  select
    b.id,
    b.entity_id,
    b.year,
    b.month,
    b.semester,
    b.entry_kind,
    b.volume_kg,
    b.total_expense,
    b.depreciation_expense,
    b.rent_expense,
    b.investment_expense,
    b.improvement_expense,
    b.units_produced,
    b.industrialization_cost,
    b.notes,
    b.updated_by,
    b.created_at,
    b.updated_at
  from public.monthly_budgets b
  where p_years is null or b.year = any(p_years)
  order by b.year asc, b.month asc, b.entity_id asc;
end;
$$;

create or replace function public.rpc_upsert_monthly_budgets(
  p_secret text,
  p_rows jsonb,
  p_user_id uuid default null
)
returns setof public.monthly_budgets
language plpgsql
security definer
set search_path = public, private, extensions
as $$
declare
  v_row jsonb;
  v_saved public.monthly_budgets;
begin
  perform private.verify_server_secret(p_secret);

  if p_user_id is null or not exists (
    select 1 from public.app_users u where u.id = p_user_id and u.is_active = true
  ) then
    raise exception 'Invalid actor user' using errcode = '28000';
  end if;

  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 24 then
    raise exception 'Invalid batch payload';
  end if;

  for v_row in select * from jsonb_array_elements(p_rows)
  loop
    insert into public.monthly_budgets (
      entity_id,
      year,
      month,
      entry_kind,
      volume_kg,
      total_expense,
      depreciation_expense,
      rent_expense,
      investment_expense,
      improvement_expense,
      units_produced,
      industrialization_cost,
      notes,
      updated_by,
      updated_at
    )
    values (
      (v_row->>'entity_id')::uuid,
      (v_row->>'year')::integer,
      (v_row->>'month')::integer,
      coalesce(nullif(v_row->>'entry_kind', ''), 'realized'),
      coalesce((v_row->>'volume_kg')::numeric, 0),
      coalesce((v_row->>'total_expense')::numeric, 0),
      coalesce((v_row->>'depreciation_expense')::numeric, 0),
      coalesce((v_row->>'rent_expense')::numeric, 0),
      coalesce((v_row->>'investment_expense')::numeric, 0),
      coalesce((v_row->>'improvement_expense')::numeric, 0),
      coalesce((v_row->>'units_produced')::numeric, 0),
      coalesce((v_row->>'industrialization_cost')::numeric, 0),
      nullif(v_row->>'notes', ''),
      p_user_id,
      now()
    )
    on conflict (entity_id, year, month) do update
    set entry_kind = excluded.entry_kind,
        volume_kg = excluded.volume_kg,
        total_expense = excluded.total_expense,
        depreciation_expense = excluded.depreciation_expense,
        rent_expense = excluded.rent_expense,
        investment_expense = excluded.investment_expense,
        improvement_expense = excluded.improvement_expense,
        units_produced = excluded.units_produced,
        industrialization_cost = excluded.industrialization_cost,
        notes = excluded.notes,
        updated_by = excluded.updated_by,
        updated_at = now()
    returning * into v_saved;

    return next v_saved;
  end loop;
  return;
end;
$$;

create or replace function public.rpc_list_line_allocations(
  p_secret text,
  p_years integer[] default null
)
returns setof public.entity_line_allocations
language plpgsql
security definer
set search_path = public, private, extensions
as $$
begin
  perform private.verify_server_secret(p_secret);
  return query
  select
    a.id,
    a.entity_id,
    a.year,
    a.semester,
    a.product_line,
    a.entry_kind,
    a.volume_kg,
    a.total_expense,
    a.units_produced,
    a.created_at,
    a.updated_at
  from public.entity_line_allocations a
  where p_years is null or a.year = any(p_years)
  order by a.year asc, a.semester asc, a.product_line asc;
end;
$$;

create or replace function public.rpc_upsert_line_allocations(
  p_secret text,
  p_rows jsonb
)
returns setof public.entity_line_allocations
language plpgsql
security definer
set search_path = public, private, extensions
as $$
declare
  v_row jsonb;
  v_saved public.entity_line_allocations;
begin
  perform private.verify_server_secret(p_secret);

  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 24 then
    raise exception 'Invalid batch payload';
  end if;

  for v_row in select * from jsonb_array_elements(p_rows)
  loop
    insert into public.entity_line_allocations (
      entity_id,
      year,
      semester,
      product_line,
      entry_kind,
      volume_kg,
      total_expense,
      units_produced,
      updated_at
    )
    values (
      (v_row->>'entity_id')::uuid,
      (v_row->>'year')::integer,
      (v_row->>'semester')::integer,
      v_row->>'product_line',
      coalesce(nullif(v_row->>'entry_kind', ''), 'realized'),
      coalesce((v_row->>'volume_kg')::numeric, 0),
      coalesce((v_row->>'total_expense')::numeric, 0),
      coalesce((v_row->>'units_produced')::numeric, 0),
      now()
    )
    on conflict (entity_id, year, semester, product_line) do update
    set entry_kind = excluded.entry_kind,
        volume_kg = excluded.volume_kg,
        total_expense = excluded.total_expense,
        units_produced = excluded.units_produced,
        updated_at = now()
    returning * into v_saved;

    return next v_saved;
  end loop;
  return;
end;
$$;

-- Permissões finais estritas apenas para as 14 RPCs ativas
revoke all on all functions in schema public from public, anon, authenticated;

grant execute on function public.rpc_get_user_for_login(text, text) to anon, service_role;
grant execute on function public.rpc_rotate_user_password(text, uuid, text) to anon, service_role;
grant execute on function public.rpc_create_session(text, uuid, uuid, integer, timestamptz) to anon, service_role;
grant execute on function public.rpc_validate_session(text, uuid, uuid, integer) to anon, service_role;
grant execute on function public.rpc_revoke_session(text, uuid) to anon, service_role;
grant execute on function public.rpc_check_rate_limit(text, text, integer, integer) to anon, service_role;
grant execute on function public.rpc_clear_rate_limit(text, text) to anon, service_role;
grant execute on function public.rpc_write_audit_log(text, uuid, text, text, text, text, jsonb) to anon, service_role;
grant execute on function public.rpc_list_entities(text, boolean) to anon, service_role;
grant execute on function public.rpc_upsert_entity(text, jsonb) to anon, service_role;
grant execute on function public.rpc_list_budgets(text, integer[]) to anon, service_role;
grant execute on function public.rpc_upsert_monthly_budgets(text, jsonb, uuid) to anon, service_role;
grant execute on function public.rpc_list_line_allocations(text, integer[]) to anon, service_role;
grant execute on function public.rpc_upsert_line_allocations(text, jsonb) to anon, service_role;
