-- Schema inicial do Sistema de Orçamento Industrial
-- Nenhum valor financeiro confidencial ou credencial real está incluído neste arquivo.

create extension if not exists "pgcrypto";

-- 1. Usuários internos e controle de papel (Diretor Industrial vs Lançador)
create table if not exists public.app_users (
  id uuid primary key default gen_random_uuid(),
  username text unique not null,
  display_name text not null,
  role text not null check (role in ('director', 'operator')),
  password_hash text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Cadastro dinâmico de entidades (fábricas, terceiros, apoio/logística)
create table if not exists public.entities (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  entity_type text not null check (entity_type in ('factory', 'big_bag', 'support')),
  product_line text not null default 'geral' check (
    product_line in ('geral', 'bb_especial', 'bb_fertilizante', 'bb_misto', 'logistica', 'clicheria')
  ),
  volume_source_entity_id uuid references public.entities(id) on delete set null,
  tracks_units boolean not null default false,
  tracks_industrialization boolean not null default false,
  industrialization_label text not null default 'Industrialização de Big Bag',
  pis_cofins_rate numeric(6,4) not null default 0.0925,
  tracks_rent boolean not null default false,
  tracks_investment boolean not null default false,
  sort_order integer not null default 100,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Lançamentos mensais por entidade
create table if not exists public.monthly_budgets (
  id uuid primary key default gen_random_uuid(),
  entity_id uuid not null references public.entities(id) on delete cascade,
  year integer not null check (year between 2020 and 2100),
  month integer not null check (month between 1 and 12),
  semester integer generated always as (case when month <= 6 then 1 else 2 end) stored,
  entry_kind text not null default 'realized' check (entry_kind in ('realized', 'budgeted')),
  volume_kg numeric(18,4) not null default 0,
  total_expense numeric(18,4) not null default 0,
  depreciation_expense numeric(18,4) not null default 0,
  rent_expense numeric(18,4) not null default 0,
  investment_expense numeric(18,4) not null default 0,
  improvement_expense numeric(18,4) not null default 0,
  units_produced numeric(18,4) not null default 0,
  industrialization_cost numeric(18,4) not null default 0,
  notes text,
  updated_by uuid references public.app_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (entity_id, year, month)
);

-- 4. Rateio semestral por linha de produto (entidades mistas e histórico consolidado)
create table if not exists public.entity_line_allocations (
  id uuid primary key default gen_random_uuid(),
  entity_id uuid not null references public.entities(id) on delete cascade,
  year integer not null check (year between 2020 and 2100),
  semester integer not null check (semester in (1, 2)),
  product_line text not null check (product_line in ('bb_especial', 'bb_fertilizante')),
  entry_kind text not null default 'realized' check (entry_kind in ('realized', 'budgeted')),
  volume_kg numeric(18,4) not null default 0,
  total_expense numeric(18,4) not null default 0,
  units_produced numeric(18,4) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (entity_id, year, semester, product_line)
);

-- Índices para consultas rápidas por semestre e comparativos anuais
create index if not exists idx_monthly_budgets_period on public.monthly_budgets (year, semester, entity_id);
create index if not exists idx_allocations_period on public.entity_line_allocations (year, semester, product_line);

-- Blindagem AppSec: RLS habilitado e zero acesso direto para roles públicas
alter table public.app_users enable row level security;
alter table public.entities enable row level security;
alter table public.monthly_budgets enable row level security;
alter table public.entity_line_allocations enable row level security;

revoke all on all tables in schema public from public, anon, authenticated;
