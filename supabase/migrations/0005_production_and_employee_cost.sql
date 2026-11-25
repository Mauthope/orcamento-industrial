-- Suporte a Custo Funcionário (áreas de apoio) e Volume Orçado 2026 (referência secundária)
-- 100% aditiva (sem DROP/DELETE)

alter table public.entities
  add column if not exists tracks_employee_cost boolean not null default false;

alter table public.monthly_budgets
  add column if not exists budgeted_reference_volume_kg numeric(18,4) not null default 0,
  add column if not exists employee_cost numeric(18,4) not null default 0,
  add column if not exists budgeted_reference_employee_cost numeric(18,4) not null default 0;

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
    e.updated_at,
    e.tracks_employee_cost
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
        tracks_employee_cost = coalesce((p_payload->>'tracks_employee_cost')::boolean, tracks_employee_cost),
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
      tracks_employee_cost,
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
      coalesce((p_payload->>'tracks_employee_cost')::boolean, false),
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
    b.is_projected,
    b.budgeted_reference_volume_kg,
    b.employee_cost,
    b.budgeted_reference_employee_cost
  from public.monthly_budgets b
  join public.entities e on e.id = b.entity_id
  where e.is_active = true
    and b.year >= 2026
    and (p_years is null or b.year = any(p_years))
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
  v_raw_kind text;
  v_db_kind text;
  v_is_proj boolean;
  v_has_ref boolean;
  v_has_ref_vol boolean;
  v_has_emp boolean;
  v_has_ref_emp boolean;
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
    v_has_ref_vol := (v_row ? 'budgeted_reference_volume_kg') and (v_row->>'budgeted_reference_volume_kg') is not null;
    v_has_emp := (v_row ? 'employee_cost') and (v_row->>'employee_cost') is not null;
    v_has_ref_emp := (v_row ? 'budgeted_reference_employee_cost') and (v_row->>'budgeted_reference_employee_cost') is not null;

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
      budgeted_reference_volume_kg,
      employee_cost,
      budgeted_reference_employee_cost,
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
      case when v_has_ref_vol then coalesce((v_row->>'budgeted_reference_volume_kg')::numeric, 0) else 0 end,
      case when v_has_emp then coalesce((v_row->>'employee_cost')::numeric, 0) else 0 end,
      case when v_has_ref_emp then coalesce((v_row->>'budgeted_reference_employee_cost')::numeric, 0) else 0 end,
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
        budgeted_reference_volume_kg = case
          when v_has_ref_vol then excluded.budgeted_reference_volume_kg
          else mb.budgeted_reference_volume_kg
        end,
        employee_cost = case
          when v_has_emp then excluded.employee_cost
          else mb.employee_cost
        end,
        budgeted_reference_employee_cost = case
          when v_has_ref_emp then excluded.budgeted_reference_employee_cost
          else mb.budgeted_reference_employee_cost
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

    if v_row ? 'tracks_employee_cost' then
      update public.entities
      set tracks_employee_cost = coalesce((v_row->>'tracks_employee_cost')::boolean, false),
          updated_at = now()
      where id = v_entity_id;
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
      budgeted_reference_volume_kg,
      employee_cost,
      budgeted_reference_employee_cost,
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
      coalesce((v_row->>'budgeted_reference_volume_kg')::numeric, 0),
      coalesce((v_row->>'employee_cost')::numeric, 0),
      coalesce((v_row->>'budgeted_reference_employee_cost')::numeric, 0),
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
        budgeted_reference_volume_kg = case
          when v_row ? 'budgeted_reference_volume_kg' then excluded.budgeted_reference_volume_kg
          else mb.budgeted_reference_volume_kg
        end,
        employee_cost = case
          when v_row ? 'employee_cost' then excluded.employee_cost
          else mb.employee_cost
        end,
        budgeted_reference_employee_cost = case
          when v_row ? 'budgeted_reference_employee_cost' then excluded.budgeted_reference_employee_cost
          else mb.budgeted_reference_employee_cost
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

grant execute on function public.rpc_list_entities(text, boolean) to anon, service_role;
grant execute on function public.rpc_upsert_entity(text, jsonb) to anon, service_role;
grant execute on function public.rpc_list_budgets(text, integer[]) to anon, service_role;
grant execute on function public.rpc_upsert_monthly_budgets(text, jsonb, uuid) to anon, service_role;
grant execute on function public.rpc_bulk_import_monthly_budgets(text, jsonb) to anon, service_role;
