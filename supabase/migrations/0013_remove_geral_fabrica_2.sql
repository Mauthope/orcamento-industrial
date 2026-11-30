-- Desativa e oculta a área de apoio "Geral de fábrica 2" (em /resumo e /justificativa)
update public.executive_manual_cards
set is_active = false,
    updated_at = now()
where slug = 'geral-fabrica-2';

update public.executive_comparative_cards
set is_active = false,
    updated_at = now()
where slug = 'geral-fabrica-2';
