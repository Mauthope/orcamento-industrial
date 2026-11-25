-- Ciclo 2026/2027 & Base Oficial Painel Rafitec (100% aditiva, sem DROP/DELETE):
-- 1. Coluna budgeted_reference_expense em monthly_budgets (preserva Orçado 2026 como referência secundária)
-- 2. Coluna is_projected em monthly_budgets (marcação persistida de Valor Projetado, ex.: Nov e Dez/2026)
-- 3. Atualização de rpc_list_budgets, rpc_list_line_allocations e rpc_upsert_monthly_budgets (filtrando entidades ativas)
-- 4. RPCs protegidas por segredo de servidor para ativação das 16 entidades oficiais de 2026 e importação em lote de 2027/volumes

alter table public.monthly_budgets
  add column if not exists budgeted_reference_expense numeric(18,4) not null default 0,
  add column if not exists is_projected boolean not null default false;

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
    case when b.is_projected then 'projected'::text else b.entry_kind end as entry_kind,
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
    b.updated_at,
    b.budgeted_reference_expense,
    b.is_projected
  from public.monthly_budgets b
  join public.entities e on e.id = b.entity_id
  where e.is_active = true
    and b.year >= 2026
    and (p_years is null or b.year = any(p_years))
  order by b.year asc, b.month asc, b.entity_id asc;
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
  join public.entities e on e.id = a.entity_id
  where e.is_active = true
    and (p_years is null or a.year = any(p_years))
  order by a.year asc, a.semester asc, a.product_line asc;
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
  v_raw_kind text;
  v_db_kind text;
  v_is_proj boolean;
  v_has_ref boolean;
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
    v_raw_kind := coalesce(nullif(v_row->>'entry_kind', ''), 'realized');
    v_is_proj := (v_raw_kind = 'projected') or coalesce((v_row->>'is_projected')::boolean, false);
    v_db_kind := case when v_raw_kind = 'realized' and not v_is_proj then 'realized' else 'budgeted' end;
    v_has_ref := (v_row ? 'budgeted_reference_expense') and (v_row->>'budgeted_reference_expense') is not null;

    insert into public.monthly_budgets as mb (
      entity_id,
      year,
      month,
      entry_kind,
      is_projected,
      volume_kg,
      total_expense,
      depreciation_expense,
      rent_expense,
      investment_expense,
      improvement_expense,
      units_produced,
      industrialization_cost,
      budgeted_reference_expense,
      notes,
      updated_by,
      updated_at
    )
    values (
      (v_row->>'entity_id')::uuid,
      (v_row->>'year')::integer,
      (v_row->>'month')::integer,
      v_db_kind,
      v_is_proj,
      coalesce((v_row->>'volume_kg')::numeric, 0),
      coalesce((v_row->>'total_expense')::numeric, 0),
      coalesce((v_row->>'depreciation_expense')::numeric, 0),
      coalesce((v_row->>'rent_expense')::numeric, 0),
      coalesce((v_row->>'investment_expense')::numeric, 0),
      coalesce((v_row->>'improvement_expense')::numeric, 0),
      coalesce((v_row->>'units_produced')::numeric, 0),
      coalesce((v_row->>'industrialization_cost')::numeric, 0),
      case when v_has_ref then coalesce((v_row->>'budgeted_reference_expense')::numeric, 0) else 0 end,
      nullif(v_row->>'notes', ''),
      p_user_id,
      now()
    )
    on conflict (entity_id, year, month) do update
    set entry_kind = excluded.entry_kind,
        is_projected = excluded.is_projected,
        volume_kg = excluded.volume_kg,
        total_expense = excluded.total_expense,
        depreciation_expense = excluded.depreciation_expense,
        rent_expense = excluded.rent_expense,
        investment_expense = excluded.investment_expense,
        improvement_expense = excluded.improvement_expense,
        units_produced = excluded.units_produced,
        industrialization_cost = excluded.industrialization_cost,
        budgeted_reference_expense = case
          when v_has_ref then excluded.budgeted_reference_expense
          else mb.budgeted_reference_expense
        end,
        notes = excluded.notes,
        updated_by = excluded.updated_by,
        updated_at = now()
    returning * into v_saved;

    if v_saved.is_projected then
      v_saved.entry_kind := 'projected';
    end if;

    return next v_saved;
  end loop;
  return;
end;
$$;

create or replace function public.rpc_activate_rafitec_entities_and_seed(
  p_secret text,
  p_entities jsonb,
  p_budgets jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, private, extensions
as $$
declare
  v_ent jsonb;
  v_row jsonb;
  v_entity_id uuid;
  v_raw_kind text;
  v_db_kind text;
  v_is_proj boolean;
  v_ent_count integer := 0;
  v_bud_count integer := 0;
begin
  perform private.verify_server_secret(p_secret);

  if p_entities is null or jsonb_typeof(p_entities) <> 'array' then
    raise exception 'Invalid entities payload';
  end if;
  if p_budgets is null or jsonb_typeof(p_budgets) <> 'array' then
    raise exception 'Invalid budgets payload';
  end if;

  update public.entities
  set is_active = false,
      updated_at = now()
  where is_active = true;

  for v_ent in select * from jsonb_array_elements(p_entities)
  loop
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
      is_active,
      updated_at
    )
    values (
      trim(v_ent->>'slug'),
      trim(v_ent->>'name'),
      v_ent->>'entity_type',
      coalesce(nullif(v_ent->>'product_line', ''), 'geral'),
      null,
      coalesce((v_ent->>'tracks_units')::boolean, false),
      coalesce((v_ent->>'tracks_industrialization')::boolean, false),
      coalesce(nullif(trim(v_ent->>'industrialization_label'), ''), 'Industrialização de Big Bag'),
      coalesce((v_ent->>'pis_cofins_rate')::numeric, 0.0925),
      coalesce((v_ent->>'tracks_rent')::boolean, false),
      coalesce((v_ent->>'tracks_investment')::boolean, false),
      coalesce((v_ent->>'sort_order')::integer, 100),
      true,
      now()
    )
    on conflict (slug) do update
    set name = excluded.name,
        entity_type = excluded.entity_type,
        product_line = excluded.product_line,
        volume_source_entity_id = null,
        tracks_units = excluded.tracks_units,
        tracks_industrialization = excluded.tracks_industrialization,
        industrialization_label = excluded.industrialization_label,
        pis_cofins_rate = excluded.pis_cofins_rate,
        tracks_rent = excluded.tracks_rent,
        tracks_investment = excluded.tracks_investment,
        sort_order = excluded.sort_order,
        is_active = true,
        updated_at = now();
    v_ent_count := v_ent_count + 1;
  end loop;

  for v_row in select * from jsonb_array_elements(p_budgets)
  loop
    select e.id into v_entity_id
    from public.entities e
    where e.slug = trim(v_row->>'entity_slug')
    limit 1;

    if v_entity_id is null then
      raise exception 'Entity slug not found: %', v_row->>'entity_slug';
    end if;

    v_raw_kind := coalesce(nullif(v_row->>'entry_kind', ''), 'realized');
    v_is_proj := (v_raw_kind = 'projected') or coalesce((v_row->>'is_projected')::boolean, false);
    v_db_kind := case when v_raw_kind = 'realized' and not v_is_proj then 'realized' else 'budgeted' end;

    insert into public.monthly_budgets (
      entity_id,
      year,
      month,
      entry_kind,
      is_projected,
      volume_kg,
      total_expense,
      depreciation_expense,
      rent_expense,
      investment_expense,
      improvement_expense,
      units_produced,
      industrialization_cost,
      budgeted_reference_expense,
      notes,
      updated_at
    )
    values (
      v_entity_id,
      (v_row->>'year')::integer,
      (v_row->>'month')::integer,
      v_db_kind,
      v_is_proj,
      coalesce((v_row->>'volume_kg')::numeric, 0),
      coalesce((v_row->>'total_expense')::numeric, 0),
      coalesce((v_row->>'depreciation_expense')::numeric, 0),
      coalesce((v_row->>'rent_expense')::numeric, 0),
      coalesce((v_row->>'investment_expense')::numeric, 0),
      coalesce((v_row->>'improvement_expense')::numeric, 0),
      coalesce((v_row->>'units_produced')::numeric, 0),
      coalesce((v_row->>'industrialization_cost')::numeric, 0),
      coalesce((v_row->>'budgeted_reference_expense')::numeric, 0),
      nullif(v_row->>'notes', ''),
      now()
    )
    on conflict (entity_id, year, month) do update
    set entry_kind = excluded.entry_kind,
        is_projected = excluded.is_projected,
        volume_kg = excluded.volume_kg,
        total_expense = excluded.total_expense,
        depreciation_expense = excluded.depreciation_expense,
        rent_expense = excluded.rent_expense,
        investment_expense = excluded.investment_expense,
        improvement_expense = excluded.improvement_expense,
        units_produced = excluded.units_produced,
        industrialization_cost = excluded.industrialization_cost,
        budgeted_reference_expense = excluded.budgeted_reference_expense,
        notes = excluded.notes,
        updated_at = now();

    v_bud_count := v_bud_count + 1;
  end loop;

  insert into public.security_audit_logs (action, target_type, target_id, metadata)
  values (
    'cycle.activate_rafitec_2026',
    'cycle',
    '2026-2027',
    jsonb_build_object('entities_activated', v_ent_count, 'budgets_upserted', v_bud_count)
  );

  return jsonb_build_object(
    'entities_activated', v_ent_count,
    'budgets_upserted', v_bud_count
  );
end;
$$;

create or replace function public.rpc_bulk_import_monthly_budgets(
  p_secret text,
  p_budgets jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, private, extensions
as $$
declare
  v_row jsonb;
  v_entity_id uuid;
  v_raw_kind text;
  v_db_kind text;
  v_is_proj boolean;
  v_upserted integer := 0;
begin
  perform private.verify_server_secret(p_secret);

  if p_budgets is null or jsonb_typeof(p_budgets) <> 'array' or jsonb_array_length(p_budgets) > 600 then
    raise exception 'Invalid bulk budgets payload';
  end if;

  for v_row in select * from jsonb_array_elements(p_budgets)
  loop
    select e.id into v_entity_id
    from public.entities e
    where e.slug = trim(v_row->>'entity_slug')
    limit 1;

    if v_entity_id is null then
      raise exception 'Entity slug not found: %', v_row->>'entity_slug';
    end if;

    v_raw_kind := coalesce(nullif(v_row->>'entry_kind', ''), 'budgeted');
    v_is_proj := (v_raw_kind = 'projected') or coalesce((v_row->>'is_projected')::boolean, false);
    v_db_kind := case when v_raw_kind = 'realized' and not v_is_proj then 'realized' else 'budgeted' end;

    insert into public.monthly_budgets as mb (
      entity_id,
      year,
      month,
      entry_kind,
      is_projected,
      volume_kg,
      total_expense,
      depreciation_expense,
      rent_expense,
      investment_expense,
      improvement_expense,
      units_produced,
      industrialization_cost,
      budgeted_reference_expense,
      notes,
      updated_at
    )
    values (
      v_entity_id,
      (v_row->>'year')::integer,
      (v_row->>'month')::integer,
      v_db_kind,
      v_is_proj,
      coalesce((v_row->>'volume_kg')::numeric, 0),
      coalesce((v_row->>'total_expense')::numeric, 0),
      coalesce((v_row->>'depreciation_expense')::numeric, 0),
      coalesce((v_row->>'rent_expense')::numeric, 0),
      coalesce((v_row->>'investment_expense')::numeric, 0),
      coalesce((v_row->>'improvement_expense')::numeric, 0),
      coalesce((v_row->>'units_produced')::numeric, 0),
      coalesce((v_row->>'industrialization_cost')::numeric, 0),
      coalesce((v_row->>'budgeted_reference_expense')::numeric, 0),
      nullif(v_row->>'notes', ''),
      now()
    )
    on conflict (entity_id, year, month) do update
    set entry_kind = case when v_row ? 'entry_kind' then excluded.entry_kind else mb.entry_kind end,
        is_projected = case when (v_row ? 'entry_kind') or (v_row ? 'is_projected') then excluded.is_projected else mb.is_projected end,
        volume_kg = case when v_row ? 'volume_kg' then excluded.volume_kg else mb.volume_kg end,
        total_expense = case when v_row ? 'total_expense' then excluded.total_expense else mb.total_expense end,
        depreciation_expense = case when v_row ? 'depreciation_expense' then excluded.depreciation_expense else mb.depreciation_expense end,
        rent_expense = case when v_row ? 'rent_expense' then excluded.rent_expense else mb.rent_expense end,
        investment_expense = case when v_row ? 'investment_expense' then excluded.investment_expense else mb.investment_expense end,
        improvement_expense = case when v_row ? 'improvement_expense' then excluded.improvement_expense else mb.improvement_expense end,
        units_produced = case when v_row ? 'units_produced' then excluded.units_produced else mb.units_produced end,
        industrialization_cost = case when v_row ? 'industrialization_cost' then excluded.industrialization_cost else mb.industrialization_cost end,
        budgeted_reference_expense = case
          when v_row ? 'budgeted_reference_expense' then excluded.budgeted_reference_expense
          else mb.budgeted_reference_expense
        end,
        notes = case when v_row ? 'notes' then excluded.notes else mb.notes end,
        updated_at = now();

    v_upserted := v_upserted + 1;
  end loop;

  insert into public.security_audit_logs (action, target_type, target_id, metadata)
  values (
    'cycle.bulk_import_budgets',
    'cycle',
    '2026-2027',
    jsonb_build_object('rows_upserted', v_upserted)
  );

  return jsonb_build_object('rows_upserted', v_upserted);
end;
$$;

grant execute on function public.rpc_list_budgets(text, integer[]) to anon, service_role;
grant execute on function public.rpc_list_line_allocations(text, integer[]) to anon, service_role;
grant execute on function public.rpc_upsert_monthly_budgets(text, jsonb, uuid) to anon, service_role;
grant execute on function public.rpc_activate_rafitec_entities_and_seed(text, jsonb, jsonb) to anon, service_role;
grant execute on function public.rpc_bulk_import_monthly_budgets(text, jsonb) to anon, service_role;
