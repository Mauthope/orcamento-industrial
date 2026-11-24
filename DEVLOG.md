# DEVLOG — Orçamento Industrial & Dashboard Executivo

## Entrada #001 — Fundação, Arquitetura e Interface Responsiva (2026-11-24)

### Contexto da Demanda
Construção de plataforma web 100% responsiva para gestão mensal de orçamento industrial por entidade e análise executiva comparativa entre o semestre selecionado e o seu semestre equivalente do ano anterior (ex.: 2º Sem 2026 vs 2º Sem 2025), utilizando a identidade visual *Studio Lighting + Cápsulas 3D Glossy* do projeto de referência `residuoBagF1` e as diretrizes da esteira `/start`.

### Decisões Arquiteturais Implementadas
1. **Persistência e Blindagem no Banco (Supabase / PostgreSQL):**
   - Schema relacional com `app_users`, `entities`, `monthly_budgets` e `entity_line_allocations`.
   - RLS ativado em todas as tabelas com revogação de acesso direto às roles públicas e execução mediada por RPCs `SECURITY DEFINER` com validação de segredo em esquema `private`.
2. **Controle de Acesso por Perfil (RBAC):**
   - Sessão assinada via HMAC-SHA256 em cookie `HttpOnly` validada em `src/proxy.ts`, Server Components e APIs.
   - Perfil `director` possui acesso exclusivo ao Dashboard Executivo (`/`, `/api/dashboard`) e à gestão completa.
   - Perfil `operator` é direcionado diretamente para `/orcamento`, onde pode lançar dados mensais e cadastrar/configurar entidades, recebendo bloqueio HTTP 403 ao tentar consultar o dashboard.
3. **Motor Financeiro & Consolidações:**
   - Cálculo dinâmico de `R$/kg`, `R$/un`, custos sem depreciação e sem aluguéis, desconto de PIS/COFINS e variação percentual vs semestre equivalente (e opção de confronto sequencial).
   - Consolidação automática de centros logísticos e linhas de produto com suporte a rateio semestral para entidades mistas.
4. **Design System & Responsividade (320px a 4K):**
   - Identidade *Studio Lighting* (`#f4f6fa`), fontes `Outfit` e `Inter`, cartões `.chrome-card`, cabeçalho `.glass-panel` e cápsulas `.glossy-pill-*`, 100% livre de emojis (iconografia `lucide-react`).
   - Desktop com planilha interativa de 6 meses; Mobile com pílulas mensais, cartões empilhados e touch targets >= 44px.

### Painel de Tempo & Escopo Inicial
- **Setup inicial, modelagem, APIs, RBAC, UI responsiva, testes e documentação:** 4.0h.
