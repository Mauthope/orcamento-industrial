# Orçamento Industrial — Dashboard Executivo & Gestão por Entidade

Plataforma web responsiva construída com **Next.js (App Router)**, **TypeScript**, **Tailwind CSS v4** e **Supabase (PostgreSQL)** para:

1. **Dashboard Executivo da Diretoria (`/`)** — acesso exclusivo ao perfil **Diretor Industrial**, com foco comparativo entre o semestre alvo e seu **semestre equivalente do ano anterior** (ex.: 2º Sem 2026 vs 2º Sem 2025), análise mês a mês equivalente, consolidados por linha de produto e visão automática de centros logísticos.
2. **Alimentação de Orçamento & Cadastro de Entidades (`/orcamento`)** — grade mensal editável para 6 meses com cálculo automático de `R$/kg`, `R$/un`, custos sem depreciação/aluguéis e PIS/COFINS, além de modal completo para cadastrar e configurar novas entidades.

## Configuração Local

1. Copie `.env.example` para `.env.local` e preencha as variáveis de servidor:
   - `SUPABASE_URL`
   - `SUPABASE_PUBLISHABLE_KEY`
   - `APP_DB_SECRET`
   - `SESSION_SECRET`
2. Aplique as migrations em `supabase/migrations/` (`0001_initial_schema.sql` e `0002_server_rpcs.sql`).
3. Instale dependências e inicie o servidor:
   ```bash
   npm install
   npm run dev
   ```

## Scripts Disponíveis

- `npm run dev` — servidor de desenvolvimento
- `npm run build` — build de produção
- `npm run test` — testes unitários (`Vitest`)
- `npm run typecheck` — checagem estrita TypeScript (`tsc --noEmit`)
- `npm run lint` — validação ESLint
