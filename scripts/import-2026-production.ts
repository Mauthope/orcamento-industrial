/**
 * Importador oficial de Produção (kg) e Custo Funcionário de 2026 a partir de
 * historico/producao_custo_2026.csv.
 * - Atualiza seletivamente volume_kg, budgeted_reference_volume_kg, employee_cost,
 *   budgeted_reference_employee_cost e tracks_employee_cost sem sobrescrever os gastos já gravados.
 * - Meses em branco permanecem anulados (0); Nov e Dez recebem a média dos meses ativos.
 *
 * Execução:
 *   node --env-file=.env.local ./node_modules/tsx/dist/cli.mjs scripts/import-2026-production.ts
 */
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { decodeCsvBuffer, parseRafitec2026ProductionCsv } from "../src/lib/budget/rafitec-import";

async function main() {
  const csvPath = path.resolve(process.cwd(), "historico", "producao_custo_2026.csv");
  if (!fs.existsSync(csvPath)) {
    throw new Error(`Arquivo não encontrado: ${csvPath}`);
  }

  const content = decodeCsvBuffer(fs.readFileSync(csvPath));
  const parsed = parseRafitec2026ProductionCsv(content);

  console.log("=== CARGA DE PRODUÇÃO E CUSTO FUNCIONÁRIO 2026 ===");
  console.log(`Entidades processadas: ${parsed.entitiesProcessed.length}`);
  console.log(`- Com Produção (kg): ${parsed.productionSlugs.length} (${parsed.productionSlugs.join(", ")})`);
  console.log(`- Com Custo Funcionário: ${parsed.employeeCostSlugs.length} (${parsed.employeeCostSlugs.join(", ")})`);
  console.log(`Linhas mensais preparadas: ${parsed.rows.length}`);

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;
  const dbSecret = process.env.APP_DB_SECRET;

  if (!supabaseUrl || !supabaseKey || !dbSecret) {
    throw new Error("Variáveis SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY e APP_DB_SECRET são obrigatórias.");
  }

  const client = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await client.rpc("rpc_bulk_import_monthly_budgets", {
    p_secret: dbSecret,
    p_budgets: parsed.rows,
  });

  if (error) {
    throw new Error(`Falha ao gravar produção/custo funcionário no Supabase: ${error.message}`);
  }

  console.log("Carga concluída com sucesso no Supabase:", data);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
