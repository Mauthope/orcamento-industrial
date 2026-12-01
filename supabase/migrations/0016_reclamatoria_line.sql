-- Colunas para a linha "Reclamatória" no card Orçamento e melhoria/Reclamatória Trabalhista
-- Preserva 100% dos registros existentes (default 0)

alter table public.executive_manual_cards
  add column if not exists reclamatoria_2027 numeric(18,2) not null default 0 check (reclamatoria_2027 >= 0),
  add column if not exists reclamatoria_2026 numeric(18,2) not null default 0 check (reclamatoria_2026 >= 0);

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
  v_card_scope text;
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
    v_card_scope := coalesce(nullif(trim(coalesce(v_row->>'card_scope', '')), ''), 'unit');

    if v_group_key not in ('big_bag', 'implamerica', 'curitiba', 'xaxim', 'areas_apoio') then
      raise exception 'Invalid group_key: %', v_group_key;
    end if;

    if v_card_scope not in ('unit', 'global') then
      raise exception 'Invalid card_scope: %', v_card_scope;
    end if;

    if v_name = '' then
      raise exception 'Card name is required';
    end if;

    if v_id is not null then
      update public.executive_manual_cards
      set group_key = v_group_key,
          name = v_name,
          metric_mode = v_metric_mode,
          card_scope = case when v_row ? 'card_scope' then v_card_scope else card_scope end,
          budget_2027 = greatest(0, coalesce((v_row->>'budget_2027')::numeric, budget_2027)),
          budget_2026 = greatest(0, coalesce((v_row->>'budget_2026')::numeric, budget_2026)),
          support_areas_2027 = greatest(0, coalesce((v_row->>'support_areas_2027')::numeric, support_areas_2027)),
          support_areas_2026 = greatest(0, coalesce((v_row->>'support_areas_2026')::numeric, support_areas_2026)),
          reclamatoria_2027 = greatest(0, coalesce((v_row->>'reclamatoria_2027')::numeric, reclamatoria_2027)),
          reclamatoria_2026 = greatest(0, coalesce((v_row->>'reclamatoria_2026')::numeric, reclamatoria_2026)),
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
        card_scope,
        budget_2027,
        budget_2026,
        support_areas_2027,
        support_areas_2026,
        reclamatoria_2027,
        reclamatoria_2026,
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
        v_card_scope,
        greatest(0, coalesce((v_row->>'budget_2027')::numeric, 0)),
        greatest(0, coalesce((v_row->>'budget_2026')::numeric, 0)),
        greatest(0, coalesce((v_row->>'support_areas_2027')::numeric, 0)),
        greatest(0, coalesce((v_row->>'support_areas_2026')::numeric, 0)),
        greatest(0, coalesce((v_row->>'reclamatoria_2027')::numeric, 0)),
        greatest(0, coalesce((v_row->>'reclamatoria_2026')::numeric, 0)),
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
          card_scope = excluded.card_scope,
          budget_2027 = excluded.budget_2027,
          budget_2026 = excluded.budget_2026,
          support_areas_2027 = excluded.support_areas_2027,
          support_areas_2026 = excluded.support_areas_2026,
          reclamatoria_2027 = excluded.reclamatoria_2027,
          reclamatoria_2026 = excluded.reclamatoria_2026,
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
