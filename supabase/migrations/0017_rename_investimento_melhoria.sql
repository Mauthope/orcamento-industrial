-- Renomeia o card de "Orçamento e melhoria/Reclamatória Trabalhista" para "Investimento e melhoria/Reclamatória Trabalhista"
-- Mantém o mesmo slug e todos os valores já preenchidos intactos

update public.executive_manual_cards
set name = 'Investimento e melhoria/Reclamatória Trabalhista',
    updated_at = now()
where slug = 'orcamento-melhoria-reclamatoria-trabalhista';

update public.executive_comparative_cards
set name = 'Investimento e melhoria/Reclamatória Trabalhista',
    updated_at = now()
where slug = 'orcamento-melhoria-reclamatoria-trabalhista';
