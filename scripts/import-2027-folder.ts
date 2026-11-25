/**
 * Importador automático da pasta historico/orcamento_2027/.
 * Lê todos os arquivos .xlsx da pasta, consolida os 12 meses de 2027 por entidade
 * (Gastos Totais, Capacidade Produtiva/Volume kg incluindo todas as máquinas,
 * Depreciação e Aluguéis) e grava como Orçado 2027 oficial ('budgeted') no Supabase.
 *
 * Execução:
 *   node --env-file=.env.local ./node_modules/tsx/dist/cli.mjs scripts/import-2027-folder.ts
 */
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { parseRafitec2027Xlsx, Parsed2027BudgetRow } from "../src/lib/budget/xlsx-2027-parser";

async function main() {
  const folder = path.resolve(process.cwd(), "historico", "orcamento_2027");
  if (!fs.existsSync(folder)) {
    throw new Error(`Pasta não encontrada: ${folder}`);
  }

  const files = fs
    .readdirSync(folder)
    .filter((f) => f.toLowerCase().endsWith(".xlsx") && !f.startsWith("~$"))
    .sort();

  if (files.length === 0) {
    console.log("Nenhum arquivo .xlsx encontrado em historico/orcamento_2027/.");
    return;
  }

  const allRows: Parsed2027BudgetRow[] = [];

  console.log(`=== IMPORTAÇÃO ORÇAMENTO 2027 (${files.length} arquivo(s)) ===`);
  for (const file of files) {
    const buf = fs.readFileSync(path.join(folder, file));
    const parsed = parseRafitec2027Xlsx(buf, file);
    allRows.push(...parsed.rows);

    console.log(
      `• ${file} -> [${parsed.entitySlug}] (${parsed.costCentersCount} CCs, aba "${parsed.sheetName}"):`
    );
    console.log(
      `  Orçado 2027: R$ ${parsed.totals.totalExpense.toLocaleString("pt-BR", { minimumFractionDigits: 2 })} | Deprec.: R$ ${parsed.totals.depreciationExpense.toLocaleString("pt-BR", { minimumFractionDigits: 2 })} | Volume: ${parsed.totals.volumeKg.toLocaleString("pt-BR", { minimumFractionDigits: 2 })} kg | R$/kg: ${parsed.totals.costPerKg !== null ? parsed.totals.costPerKg.toFixed(2) : "-"}`
    );
  }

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
    p_budgets: allRows,
  });

  if (error) {
    throw new Error(`Falha ao gravar Orçamento 2027 no Supabase: ${error.message}`);
  }

  console.log("Carga 2027 concluída com sucesso no Supabase:", data);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
