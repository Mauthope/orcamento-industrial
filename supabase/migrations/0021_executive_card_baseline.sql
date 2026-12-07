-- Savepoint único de referência para o modo Comparativo em /resumo
create table if not exists public.executive_card_snapshots (
  slug text primary key,
  label text not null,
  cards_snapshot jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.executive_card_snapshots enable row level security;

-- Captura imediatamente os valores atuais salvos em executive_manual_cards como o Savepoint único fixo
insert into public.executive_card_snapshots (slug, label, cards_snapshot)
select
  'baseline-principal',
  'Savepoint Inicial (07/12/2026)',
  coalesce(jsonb_agg(to_jsonb(c) order by c.sort_order asc, c.name asc), '[]'::jsonb)
from public.executive_manual_cards c
where c.is_active = true
on conflict (slug) do nothing;

create or replace function public.rpc_get_executive_card_baseline(
  p_secret text
)
returns table (
  slug text,
  label text,
  cards_snapshot jsonb,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public, private, extensions
as $$
begin
  perform private.verify_server_secret(p_secret);
  return query
  select s.slug, s.label, s.cards_snapshot, s.created_at
  from public.executive_card_snapshots s
  where s.slug = 'baseline-principal'
  limit 1;
end;
$$;

grant execute on function public.rpc_get_executive_card_baseline(text) to anon, service_role;
