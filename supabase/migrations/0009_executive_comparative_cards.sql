-- Nova tabela isolada para a aba Comparativo (/comparativo)
-- 100% separada e independente de executive_manual_cards (/resumo) e monthly_budgets

create table if not exists public.executive_comparative_cards (
  id uuid primary key default gen_random_uuid(),
  group_key text not null check (group_key in ('big_bag', 'implamerica', 'curitiba', 'xaxim', 'areas_apoio')),
  slug text not null unique,
  name text not null,
  toneladas_2026 numeric(18,2) not null default 0 check (toneladas_2026 >= 0),
  toneladas_2027 numeric(18,2) not null default 0 check (toneladas_2027 >= 0),
  beneficio_2026 numeric(18,2) not null default 0 check (beneficio_2026 >= 0),
  beneficio_2027 numeric(18,2) not null default 0 check (beneficio_2027 >= 0),
  energia_2026 numeric(18,2) not null default 0 check (energia_2026 >= 0),
  energia_2027 numeric(18,2) not null default 0 check (energia_2027 >= 0),
  manutencao_2026 numeric(18,2) not null default 0 check (manutencao_2026 >= 0),
  manutencao_2027 numeric(18,2) not null default 0 check (manutencao_2027 >= 0),
  materiais_2026 numeric(18,2) not null default 0 check (materiais_2026 >= 0),
  materiais_2027 numeric(18,2) not null default 0 check (materiais_2027 >= 0),
  salarios_2026 numeric(18,2) not null default 0 check (salarios_2026 >= 0),
  salarios_2027 numeric(18,2) not null default 0 check (salarios_2027 >= 0),
  depreciacao_2026 numeric(18,2) not null default 0 check (depreciacao_2026 >= 0),
  depreciacao_2027 numeric(18,2) not null default 0 check (depreciacao_2027 >= 0),
  justifications jsonb not null default '{}'::jsonb,
  sort_order integer not null default 100,
  is_active boolean not null default true,
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_executive_comparative_cards_group_order
  on public.executive_comparative_cards (group_key, sort_order, name);

alter table public.executive_comparative_cards enable row level security;

create or replace function public.rpc_list_comparative_cards(
  p_secret text,
  p_include_inactive boolean default false
)
returns setof public.executive_comparative_cards
language plpgsql
security definer
set search_path = public, private, extensions
as $$
begin
  perform private.verify_server_secret(p_secret);
  return query
  select c.*
  from public.executive_comparative_cards c
  where p_include_inactive or c.is_active = true
  order by c.sort_order asc, c.name asc;
end;
$$;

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

grant execute on function public.rpc_list_comparative_cards(text, boolean) to anon, service_role;
grant execute on function public.rpc_upsert_comparative_cards(text, uuid, jsonb) to anon, service_role;

-- Seed inicial dos 17 cards zerados nos 5 grupos
insert into public.executive_comparative_cards (group_key, slug, name, sort_order)
values
  ('big_bag', 'beltrao', 'Beltrão', 10),
  ('big_bag', 'piraquara', 'Piraquara', 20),
  ('big_bag', 'esplanada', 'Esplanada', 30),
  ('big_bag', 'terceiros', 'Terceiros', 40),
  ('implamerica', 'implamerica', 'Implamerica', 100),
  ('curitiba', 'grass', 'Grass', 200),
  ('curitiba', 'agro', 'Agro', 210),
  ('curitiba', 'tecido', 'Tecido', 220),
  ('xaxim', 'fabrica-1-3', 'Fábrica 1/3', 300),
  ('xaxim', 'fabrica-2', 'Fábrica 2', 310),
  ('areas_apoio', 'logistica', 'Logística', 400),
  ('areas_apoio', 'expedicao', 'Expedição', 410),
  ('areas_apoio', 'apontamento', 'Apontamento', 420),
  ('areas_apoio', 'pcp', 'PCP', 430),
  ('areas_apoio', 'clicheria', 'Clicheria', 440),
  ('areas_apoio', 'comite-lean', 'Comitê Lean', 450),
  ('areas_apoio', 'gerais-fabrica-veiculos', 'Gerais de fábrica 1,2,3/ Veículos de fábrica', 460)
on conflict (slug) do nothing;
