-- Tabela isolada para o Painel Simplificado Diretoria (/resumo)
-- 100% aditiva e independente da base mensal (entities / monthly_budgets)

create table if not exists public.executive_manual_cards (
  id uuid primary key default gen_random_uuid(),
  group_key text not null check (group_key in ('big_bag', 'implamerica', 'curitiba', 'xaxim', 'areas_apoio')),
  slug text not null unique,
  name text not null,
  metric_mode text not null default 'tonelada' check (metric_mode in ('tonelada', 'funcionario', 'none')),
  budget_2027 numeric(18,2) not null default 0 check (budget_2027 >= 0),
  budget_2026 numeric(18,2) not null default 0 check (budget_2026 >= 0),
  depreciation_2027 numeric(18,2) not null default 0 check (depreciation_2027 >= 0),
  depreciation_2026 numeric(18,2) not null default 0 check (depreciation_2026 >= 0),
  volume_kg_2027 numeric(18,2) not null default 0 check (volume_kg_2027 >= 0),
  volume_kg_2026 numeric(18,2) not null default 0 check (volume_kg_2026 >= 0),
  employee_cost_2027 numeric(18,2) not null default 0 check (employee_cost_2027 >= 0),
  employee_cost_2026 numeric(18,2) not null default 0 check (employee_cost_2026 >= 0),
  badge_2027 text not null default '2027: Orçado',
  badge_2026 text not null default '2026: Real. + Proj.',
  notes text,
  sort_order integer not null default 100,
  is_active boolean not null default true,
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_executive_manual_cards_group_order
  on public.executive_manual_cards (group_key, sort_order, name);

alter table public.executive_manual_cards enable row level security;

create or replace function public.rpc_list_executive_manual_cards(
  p_secret text,
  p_include_inactive boolean default false
)
returns setof public.executive_manual_cards
language plpgsql
security definer
set search_path = public, private, extensions
as $$
begin
  perform private.verify_server_secret(p_secret);
  return query
  select c.*
  from public.executive_manual_cards c
  where p_include_inactive or c.is_active = true
  order by c.sort_order asc, c.name asc;
end;
$$;

create or replace function public.rpc_upsert_executive_manual_cards(
  p_secret text,
  p_actor_user_id uuid,
  p_cards jsonb
)
returns setof public.executive_manual_cards
language plpgsql
security definer
set search_path = public, private, extensions
as $$
declare
  v_row jsonb;
  v_id uuid;
  v_slug text;
  v_name text;
  v_group_key text;
  v_metric_mode text;
  v_count integer := 0;
begin
  perform private.verify_server_secret(p_secret);

  if p_cards is null or jsonb_typeof(p_cards) <> 'array' then
    raise exception 'Invalid cards payload';
  end if;

  for v_row in select * from jsonb_array_elements(p_cards)
  loop
    v_id := nullif(trim(coalesce(v_row->>'id', '')), '')::uuid;
    v_group_key := trim(coalesce(v_row->>'group_key', ''));
    v_name := trim(coalesce(v_row->>'name', ''));
    v_slug := trim(coalesce(v_row->>'slug', ''));
    v_metric_mode := coalesce(nullif(trim(coalesce(v_row->>'metric_mode', '')), ''), 'tonelada');

    if v_group_key not in ('big_bag', 'implamerica', 'curitiba', 'xaxim', 'areas_apoio') then
      raise exception 'Invalid group_key: %', v_group_key;
    end if;

    if v_name = '' then
      raise exception 'Card name is required';
    end if;

    if v_id is not null then
      update public.executive_manual_cards
      set group_key = v_group_key,
          name = v_name,
          metric_mode = v_metric_mode,
          budget_2027 = greatest(0, coalesce((v_row->>'budget_2027')::numeric, budget_2027)),
          budget_2026 = greatest(0, coalesce((v_row->>'budget_2026')::numeric, budget_2026)),
          depreciation_2027 = greatest(0, coalesce((v_row->>'depreciation_2027')::numeric, depreciation_2027)),
          depreciation_2026 = greatest(0, coalesce((v_row->>'depreciation_2026')::numeric, depreciation_2026)),
          volume_kg_2027 = greatest(0, coalesce((v_row->>'volume_kg_2027')::numeric, volume_kg_2027)),
          volume_kg_2026 = greatest(0, coalesce((v_row->>'volume_kg_2026')::numeric, volume_kg_2026)),
          employee_cost_2027 = greatest(0, coalesce((v_row->>'employee_cost_2027')::numeric, employee_cost_2027)),
          employee_cost_2026 = greatest(0, coalesce((v_row->>'employee_cost_2026')::numeric, employee_cost_2026)),
          badge_2027 = coalesce(nullif(trim(v_row->>'badge_2027'), ''), badge_2027),
          badge_2026 = coalesce(nullif(trim(v_row->>'badge_2026'), ''), badge_2026),
          notes = case when v_row ? 'notes' then nullif(trim(coalesce(v_row->>'notes', '')), '') else notes end,
          sort_order = coalesce((v_row->>'sort_order')::integer, sort_order),
          is_active = coalesce((v_row->>'is_active')::boolean, is_active),
          updated_by = p_actor_user_id,
          updated_at = now()
      where id = v_id;
    else
      if v_slug = '' then
        raise exception 'Card slug is required for insert';
      end if;

      insert into public.executive_manual_cards (
        group_key,
        slug,
        name,
        metric_mode,
        budget_2027,
        budget_2026,
        depreciation_2027,
        depreciation_2026,
        volume_kg_2027,
        volume_kg_2026,
        employee_cost_2027,
        employee_cost_2026,
        badge_2027,
        badge_2026,
        notes,
        sort_order,
        is_active,
        updated_by
      )
      values (
        v_group_key,
        v_slug,
        v_name,
        v_metric_mode,
        greatest(0, coalesce((v_row->>'budget_2027')::numeric, 0)),
        greatest(0, coalesce((v_row->>'budget_2026')::numeric, 0)),
        greatest(0, coalesce((v_row->>'depreciation_2027')::numeric, 0)),
        greatest(0, coalesce((v_row->>'depreciation_2026')::numeric, 0)),
        greatest(0, coalesce((v_row->>'volume_kg_2027')::numeric, 0)),
        greatest(0, coalesce((v_row->>'volume_kg_2026')::numeric, 0)),
        greatest(0, coalesce((v_row->>'employee_cost_2027')::numeric, 0)),
        greatest(0, coalesce((v_row->>'employee_cost_2026')::numeric, 0)),
        coalesce(nullif(trim(v_row->>'badge_2027'), ''), '2027: Orçado'),
        coalesce(nullif(trim(v_row->>'badge_2026'), ''), '2026: Real. + Proj.'),
        nullif(trim(coalesce(v_row->>'notes', '')), ''),
        coalesce((v_row->>'sort_order')::integer, 500),
        coalesce((v_row->>'is_active')::boolean, true),
        p_actor_user_id
      )
      on conflict (slug) do update
      set group_key = excluded.group_key,
          name = excluded.name,
          metric_mode = excluded.metric_mode,
          budget_2027 = excluded.budget_2027,
          budget_2026 = excluded.budget_2026,
          depreciation_2027 = excluded.depreciation_2027,
          depreciation_2026 = excluded.depreciation_2026,
          volume_kg_2027 = excluded.volume_kg_2027,
          volume_kg_2026 = excluded.volume_kg_2026,
          employee_cost_2027 = excluded.employee_cost_2027,
          employee_cost_2026 = excluded.employee_cost_2026,
          badge_2027 = excluded.badge_2027,
          badge_2026 = excluded.badge_2026,
          notes = excluded.notes,
          sort_order = excluded.sort_order,
          is_active = excluded.is_active,
          updated_by = p_actor_user_id,
          updated_at = now();
    end if;

    v_count := v_count + 1;
  end loop;

  insert into public.security_audit_logs (actor_user_id, action, target_type, target_id, metadata)
  values (
    p_actor_user_id,
    'executive_cards.upsert',
    'executive_manual_cards',
    'batch',
    jsonb_build_object('cards_upserted', v_count)
  );

  return query
  select c.*
  from public.executive_manual_cards c
  where c.is_active = true
  order by c.sort_order asc, c.name asc;
end;
$$;

grant execute on function public.rpc_list_executive_manual_cards(text, boolean) to anon, service_role;
grant execute on function public.rpc_upsert_executive_manual_cards(text, uuid, jsonb) to anon, service_role;

-- Seed inicial dos 14 cards distribuídos nos 5 grupos (apenas Implamerica pré-preenchida com a base validada)
insert into public.executive_manual_cards (
  group_key, slug, name, metric_mode,
  budget_2027, budget_2026,
  depreciation_2027, depreciation_2026,
  volume_kg_2027, volume_kg_2026,
  employee_cost_2027, employee_cost_2026,
  badge_2027, badge_2026, sort_order
)
values
  ('big_bag', 'beltrao', 'Beltrão', 'tonelada', 0, 0, 0, 0, 0, 0, 0, 0, '2027: Orçado', '2026: Real. + Proj.', 10),
  ('big_bag', 'piraquara', 'Piraquara', 'tonelada', 0, 0, 0, 0, 0, 0, 0, 0, '2027: Orçado', '2026: Real. + Proj.', 20),
  ('big_bag', 'esplanada', 'Esplanada', 'tonelada', 0, 0, 0, 0, 0, 0, 0, 0, '2027: Orçado', '2026: Real. + Proj.', 30),
  ('big_bag', 'terceiros', 'Terceiros', 'tonelada', 0, 0, 0, 0, 0, 0, 0, 0, '2027: Orçado', '2026: Real. + Proj.', 40),
  ('implamerica', 'implamerica', 'Implamerica', 'tonelada', 29702981.24, 21451072.57, 4075419.48, 0, 12498744.00, 9764063.00, 0, 0, '2027: Orçado (12/12m)', '2026: 10m Real. + 2m Proj.', 100),
  ('curitiba', 'grass', 'Grass', 'tonelada', 0, 0, 0, 0, 0, 0, 0, 0, '2027: Orçado', '2026: Real. + Proj.', 200),
  ('curitiba', 'agro', 'Agro', 'tonelada', 0, 0, 0, 0, 0, 0, 0, 0, '2027: Orçado', '2026: Real. + Proj.', 210),
  ('curitiba', 'tecido', 'Tecido', 'tonelada', 0, 0, 0, 0, 0, 0, 0, 0, '2027: Orçado', '2026: Real. + Proj.', 220),
  ('xaxim', 'fabrica-1-3', 'Fábrica 1/3', 'tonelada', 0, 0, 0, 0, 0, 0, 0, 0, '2027: Orçado', '2026: Real. + Proj.', 300),
  ('xaxim', 'fabrica-2', 'Fábrica 2', 'tonelada', 0, 0, 0, 0, 0, 0, 0, 0, '2027: Orçado', '2026: Real. + Proj.', 310),
  ('areas_apoio', 'logistica', 'Logística', 'funcionario', 0, 0, 0, 0, 0, 0, 0, 0, '2027: Orçado', '2026: Real. + Proj.', 400),
  ('areas_apoio', 'expedicao', 'Expedição', 'funcionario', 0, 0, 0, 0, 0, 0, 0, 0, '2027: Orçado', '2026: Real. + Proj.', 410),
  ('areas_apoio', 'apontamento', 'Apontamento', 'funcionario', 0, 0, 0, 0, 0, 0, 0, 0, '2027: Orçado', '2026: Real. + Proj.', 420),
  ('areas_apoio', 'pcp', 'PCP', 'funcionario', 0, 0, 0, 0, 0, 0, 0, 0, '2027: Orçado', '2026: Real. + Proj.', 430),
  ('areas_apoio', 'clicheria', 'Clicheria', 'funcionario', 0, 0, 0, 0, 0, 0, 0, 0, '2027: Orçado', '2026: Real. + Proj.', 440)
on conflict (slug) do nothing;
