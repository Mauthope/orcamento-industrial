/**
 * Importador oficial do ciclo 2026 a partir do Painel Rafitec (historico/data.csv).
 * - Consolida as 16 entidades por Centro de Custo Pai
 * - Grava Jan a Out/2026 como 'realized'
 * - Calcula Nov e Dez/2026 pela média dos meses ativos (> R$ 1) e grava como 'projected' (destaque violeta)
 * - Preserva 01..12/2026-ORÇADO em budgeted_reference_expense
 *
 * Execução:
 *   node --env-file=.env.local ./node_modules/tsx/dist/cli.mjs scripts/import-2026-rafitec.ts
 */
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { decodeCsvBuffer, parseRafitec2026Csv } from "../src/lib/budget/rafitec-import";

async function main() {
  const csvPath = path.resolve(process.cwd(), "historico", "data.csv");
  if (!fs.existsSync(csvPath)) {
    throw new Error(`Arquivo não encontrado: ${csvPath}`);
  }

  const csvContent = decodeCsvBuffer(fs.readFileSync(csvPath));
  const parsed = parseRafitec2026Csv(csvContent);

  console.log("=== RECONCILIAÇÃO PAINEL RAFITEC 2026 ===");
  console.log(`Entidades consolidadas: ${parsed.entities.length}`);
  console.log(`Registros mensais gerados (16 x 12): ${parsed.budgets.length}`);
  console.log(`Realizado Jan–Out/2026: R$ ${parsed.totals.realizedJanOct.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`);
  console.log(`Projetado Nov–Dez/2026: R$ ${parsed.totals.projectedNovDec.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`);
  console.log(`Fechamento 2026 (10R+2P): R$ ${parsed.totals.closing2026.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`);
  console.log(`Referência Orçado 2026:  R$ ${parsed.totals.budgeted2026.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`);

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;
  const dbSecret = process.env.APP_DB_SECRET;

  if (!supabaseUrl || !supabaseKey || !dbSecret) {
    throw new Error("Variáveis SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY e APP_DB_SECRET são obrigatórias.");
  }

  const client = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await client.rpc("rpc_activate_rafitec_entities_and_seed", {
    p_secret: dbSecret,
    p_entities: parsed.entities,
    p_budgets: parsed.budgets,
  });

  if (error) {
    throw new Error(`Falha ao gravar no Supabase: ${error.message}`);
  }

  console.log("Carga concluída com sucesso no Supabase:", data);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
