-- Novo card em Áreas de apoio: Orçamento e melhoria/Reclamatória Trabalhista
-- Apenas 1 linha (Orçamento), sem custo funcionário (metric_mode = 'none')
insert into public.executive_manual_cards (
  group_key, slug, name, metric_mode, card_scope,
  budget_2027, budget_2026,
  depreciation_2027, depreciation_2026,
  volume_kg_2027, volume_kg_2026,
  employee_cost_2027, employee_cost_2026,
  badge_2027, badge_2026, sort_order
)
values
  (
    'areas_apoio',
    'orcamento-melhoria-reclamatoria-trabalhista',
    'Orçamento e melhoria/Reclamatória Trabalhista',
    'none',
    'unit',
    0, 0, 0, 0, 0, 0, 0, 0,
    '2027: Orçado',
    '2026: Real. + Proj.',
    480
  )
on conflict (slug) do nothing;

insert into public.executive_comparative_cards (
  group_key, slug, name, sort_order
)
values
  (
    'areas_apoio',
    'orcamento-melhoria-reclamatoria-trabalhista',
    'Orçamento e melhoria/Reclamatória Trabalhista',
    480
  )
on conflict (slug) do nothing;
