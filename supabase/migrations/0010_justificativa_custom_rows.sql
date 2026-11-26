-- Evolucao da tabela executive_comparative_cards para suportar linhas livres na aba Justificativa (/justificativa)

alter table public.executive_comparative_cards
  add column if not exists custom_rows jsonb not null default '[]'::jsonb;

alter table public.executive_comparative_cards
  drop constraint if exists chk_executive_comparative_cards_custom_rows_array;

alter table public.executive_comparative_cards
  add constraint chk_executive_comparative_cards_custom_rows_array
  check (jsonb_typeof(custom_rows) = 'array');

create or replace function public.rpc_upsert_comparative_cards(
  p_secret text,
  p_actor_user_id uuid,
  p_cards jsonb
)
returns setof public.executive_comparative_cards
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
  v_just jsonb;
  v_custom_rows jsonb;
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
    v_just := case
      when v_row ? 'justifications' and jsonb_typeof(v_row->'justifications') = 'object'
        then v_row->'justifications'
      else null
    end;
    v_custom_rows := case
      when v_row ? 'custom_rows' and jsonb_typeof(v_row->'custom_rows') = 'array'
        then v_row->'custom_rows'
      else null
    end;

    if v_group_key not in ('big_bag', 'implamerica', 'curitiba', 'xaxim', 'areas_apoio') then
      raise exception 'Invalid group_key: %', v_group_key;
    end if;

    if v_name = '' then
      raise exception 'Card name is required';
    end if;

    if v_id is not null then
      update public.executive_comparative_cards
      set group_key = v_group_key,
          name = v_name,
          toneladas_2026 = greatest(0, coalesce((v_row->>'toneladas_2026')::numeric, toneladas_2026)),
          toneladas_2027 = greatest(0, coalesce((v_row->>'toneladas_2027')::numeric, toneladas_2027)),
          beneficio_2026 = greatest(0, coalesce((v_row->>'beneficio_2026')::numeric, beneficio_2026)),
          beneficio_2027 = greatest(0, coalesce((v_row->>'beneficio_2027')::numeric, beneficio_2027)),
          energia_2026 = greatest(0, coalesce((v_row->>'energia_2026')::numeric, energia_2026)),
          energia_2027 = greatest(0, coalesce((v_row->>'energia_2027')::numeric, energia_2027)),
          manutencao_2026 = greatest(0, coalesce((v_row->>'manutencao_2026')::numeric, manutencao_2026)),
          manutencao_2027 = greatest(0, coalesce((v_row->>'manutencao_2027')::numeric, manutencao_2027)),
          materiais_2026 = greatest(0, coalesce((v_row->>'materiais_2026')::numeric, materiais_2026)),
          materiais_2027 = greatest(0, coalesce((v_row->>'materiais_2027')::numeric, materiais_2027)),
          salarios_2026 = greatest(0, coalesce((v_row->>'salarios_2026')::numeric, salarios_2026)),
          salarios_2027 = greatest(0, coalesce((v_row->>'salarios_2027')::numeric, salarios_2027)),
          depreciacao_2026 = greatest(0, coalesce((v_row->>'depreciacao_2026')::numeric, depreciacao_2026)),
          depreciacao_2027 = greatest(0, coalesce((v_row->>'depreciacao_2027')::numeric, depreciacao_2027)),
          justifications = coalesce(v_just, justifications),
          custom_rows = coalesce(v_custom_rows, custom_rows),
          sort_order = coalesce((v_row->>'sort_order')::integer, sort_order),
          is_active = coalesce((v_row->>'is_active')::boolean, is_active),
          updated_by = p_actor_user_id,
          updated_at = now()
      where id = v_id;
    else
      if v_slug = '' then
        raise exception 'Card slug is required for insert';
      end if;

      insert into public.executive_comparative_cards (
        group_key,
        slug,
        name,
        toneladas_2026,
        toneladas_2027,
        beneficio_2026,
        beneficio_2027,
        energia_2026,
        energia_2027,
        manutencao_2026,
        manutencao_2027,
        materiais_2026,
        materiais_2027,
        salarios_2026,
        salarios_2027,
        depreciacao_2026,
        depreciacao_2027,
        justifications,
        custom_rows,
        sort_order,
        is_active,
        updated_by
      )
      values (
        v_group_key,
        v_slug,
        v_name,
        greatest(0, coalesce((v_row->>'toneladas_2026')::numeric, 0)),
        greatest(0, coalesce((v_row->>'toneladas_2027')::numeric, 0)),
        greatest(0, coalesce((v_row->>'beneficio_2026')::numeric, 0)),
        greatest(0, coalesce((v_row->>'beneficio_2027')::numeric, 0)),
        greatest(0, coalesce((v_row->>'energia_2026')::numeric, 0)),
        greatest(0, coalesce((v_row->>'energia_2027')::numeric, 0)),
        greatest(0, coalesce((v_row->>'manutencao_2026')::numeric, 0)),
        greatest(0, coalesce((v_row->>'manutencao_2027')::numeric, 0)),
        greatest(0, coalesce((v_row->>'materiais_2026')::numeric, 0)),
        greatest(0, coalesce((v_row->>'materiais_2027')::numeric, 0)),
        greatest(0, coalesce((v_row->>'salarios_2026')::numeric, 0)),
        greatest(0, coalesce((v_row->>'salarios_2027')::numeric, 0)),
        greatest(0, coalesce((v_row->>'depreciacao_2026')::numeric, 0)),
        greatest(0, coalesce((v_row->>'depreciacao_2027')::numeric, 0)),
        coalesce(v_just, '{}'::jsonb),
        coalesce(v_custom_rows, '[]'::jsonb),
        coalesce((v_row->>'sort_order')::integer, 500),
        coalesce((v_row->>'is_active')::boolean, true),
        p_actor_user_id
      )
      on conflict (slug) do update
      set group_key = excluded.group_key,
          name = excluded.name,
          toneladas_2026 = excluded.toneladas_2026,
          toneladas_2027 = excluded.toneladas_2027,
          beneficio_2026 = excluded.beneficio_2026,
          beneficio_2027 = excluded.beneficio_2027,
          energia_2026 = excluded.energia_2026,
          energia_2027 = excluded.energia_2027,
          manutencao_2026 = excluded.manutencao_2026,
          manutencao_2027 = excluded.manutencao_2027,
          materiais_2026 = excluded.materiais_2026,
          materiais_2027 = excluded.materiais_2027,
          salarios_2026 = excluded.salarios_2026,
          salarios_2027 = excluded.salarios_2027,
          depreciacao_2026 = excluded.depreciacao_2026,
          depreciacao_2027 = excluded.depreciacao_2027,
          justifications = excluded.justifications,
          custom_rows = excluded.custom_rows,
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
    'comparative_cards.upsert',
    'executive_comparative_cards',
    'batch',
    jsonb_build_object('cards_upserted', v_count)
  );

  return query
  select c.*
  from public.executive_comparative_cards c
  where c.is_active = true
  order by c.sort_order asc, c.name asc;
end;
$$;
