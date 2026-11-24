-- RPCs protegidas por segredo de servidor no esquema private
-- Nenhum acesso direto a tabelas para anon/authenticated; apenas execução autenticada via verify_server_secret.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.server_secrets (
  key text primary key,
  secret_hash text not null,
  updated_at timestamptz not null default now()
);

revoke all on all tables in schema private from public, anon, authenticated;

create or replace function private.verify_server_secret(p_secret text)
returns void
language plpgsql
security definer
set search_path = public, private, extensions
as $$
declare
  v_expected text;
  v_given text;
begin
  select secret_hash into v_expected
  from private.server_secrets
  where key = 'app_db_secret';

  if v_expected is null then
    raise exception 'Server secret not initialized' using errcode = '28000';
  end if;

  v_given := encode(extensions.digest(convert_to(coalesce(p_secret, ''), 'UTF8'), 'sha256'), 'hex');
  if v_given is distinct from v_expected then
    raise exception 'Unauthorized' using errcode = '28000';
  end if;
end;
$$;

revoke all on function private.verify_server_secret(text) from public, anon, authenticated;

-- 1. Busca usuário por username (login)
create or replace function public.rpc_get_user_by_username(
  p_secret text,
  p_username text
)
returns table (
  id uuid,
  username text,
  display_name text,
  role text,
  password_hash text,
  is_active boolean
)
language plpgsql
security definer
set search_path = public, private, extensions
as $$
begin
  perform private.verify_server_secret(p_secret);
  return query
  select u.id, u.username, u.display_name, u.role, u.password_hash, u.is_active
  from public.app_users u
  where lower(u.username) = lower(trim(p_username))
  limit 1;
end;
$$;

-- 2. Lista usuários (sem expor password_hash)
create or replace function public.rpc_list_users(p_secret text)
returns table (
  id uuid,
  username text,
  display_name text,
  role text,
  is_active boolean,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public, private, extensions
as $$
begin
  perform private.verify_server_secret(p_secret);
  return query
  select u.id, u.username, u.display_name, u.role, u.is_active, u.created_at
  from public.app_users u
  order by u.role asc, u.username asc;
end;
$$;

-- 3. Cria usuário interno
create or replace function public.rpc_create_user(
  p_secret text,
  p_username text,
  p_display_name text,
  p_role text,
  p_password_hash text
)
returns table (
  id uuid,
  username text,
  display_name text,
  role text,
  is_active boolean
)
language plpgsql
security definer
set search_path = public, private, extensions
as $$
begin
  perform private.verify_server_secret(p_secret);
  return query
  insert into public.app_users (username, display_name, role, password_hash)
  values (lower(trim(p_username)), trim(p_display_name), p_role, p_password_hash)
  returning app_users.id, app_users.username, app_users.display_name, app_users.role, app_users.is_active;
end;
$$;

-- 4. Atualiza senha do usuário
create or replace function public.rpc_update_user_password(
  p_secret text,
  p_user_id uuid,
  p_password_hash text
)
returns boolean
language plpgsql
security definer
set search_path = public, private, extensions
as $$
declare
  v_count integer;
begin
  perform private.verify_server_secret(p_secret);
  update public.app_users
  set password_hash = p_password_hash,
      updated_at = now()
  where id = p_user_id and is_active = true;
  get diagnostics v_count = row_count;
  return v_count > 0;
end;
$$;

-- 5. Lista entidades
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
  select e.*
  from public.entities e
  where p_include_inactive or e.is_active = true
  order by e.sort_order asc, e.name asc;
end;
$$;

-- 6. Cria ou atualiza entidade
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
  v_result public.entities;
begin
  perform private.verify_server_secret(p_secret);
  v_id := nullif(p_payload->>'id', '')::uuid;

  if v_id is not null then
    update public.entities
    set name = coalesce(nullif(trim(p_payload->>'name'), ''), name),
        entity_type = coalesce(nullif(p_payload->>'entity_type', ''), entity_type),
        product_line = coalesce(nullif(p_payload->>'product_line', ''), product_line),
        volume_source_entity_id = case
          when p_payload ? 'volume_source_entity_id' then nullif(p_payload->>'volume_source_entity_id', '')::uuid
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
      nullif(p_payload->>'volume_source_entity_id', '')::uuid,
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

-- 7. Lista lançamentos mensais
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
  select b.*
  from public.monthly_budgets b
  where p_years is null or b.year = any(p_years)
  order by b.year asc, b.month asc, b.entity_id asc;
end;
$$;

-- 8. Upsert em lote dos lançamentos mensais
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

-- 9. Lista rateios semestrais por linha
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
  select a.*
  from public.entity_line_allocations a
  where p_years is null or a.year = any(p_years)
  order by a.year asc, a.semester asc, a.product_line asc;
end;
$$;

-- 10. Upsert em lote dos rateios semestrais por linha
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

-- Permissões estritas: revoga tudo de public/anon/authenticated e libera execute apenas para anon nas 10 RPCs
revoke all on all functions in schema public from public, anon, authenticated;

grant execute on function public.rpc_get_user_by_username(text, text) to anon;
grant execute on function public.rpc_list_users(text) to anon;
grant execute on function public.rpc_create_user(text, text, text, text, text) to anon;
grant execute on function public.rpc_update_user_password(text, uuid, text) to anon;
grant execute on function public.rpc_list_entities(text, boolean) to anon;
grant execute on function public.rpc_upsert_entity(text, jsonb) to anon;
grant execute on function public.rpc_list_budgets(text, integer[]) to anon;
grant execute on function public.rpc_upsert_monthly_budgets(text, jsonb, uuid) to anon;
grant execute on function public.rpc_list_line_allocations(text, integer[]) to anon;
grant execute on function public.rpc_upsert_line_allocations(text, jsonb) to anon;
