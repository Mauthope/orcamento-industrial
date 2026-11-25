-- Novo card em Áreas de apoio sem alterar nenhum registro existente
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
    'gerais-fabrica-veiculos',
    'Gerais de fábrica 1,2,3/ Veículos de fábrica',
    'funcionario',
    'unit',
    0, 0, 0, 0, 0, 0, 0, 0,
    '2027: Orçado',
    '2026: Real. + Proj.',
    460
  )
on conflict (slug) do nothing;
