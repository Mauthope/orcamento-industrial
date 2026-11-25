/**
 * Utilitário preparado para a carga da planilha do Orçamento 2027 e Volumes (kg) de 2026/2027.
 * Utiliza `resolveRafitecEntitySlug` e a RPC `rpc_bulk_import_monthly_budgets`, atualizando
 * seletivamente os campos enviados (ex.: orçado 2027 e/ou volume_kg de 2026 e 2027) sem perder
 * o realizado/projetado já consolidado de 2026.
 *
 * Exemplo de uso quando o CSV de 2027 estiver em `historico/orcamento_2027.csv`:
 *   node --env-file=.env.local ./node_modules/tsx/dist/cli.mjs scripts/import-2027-template.ts historico/orcamento_2027.csv
 */
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { resolveRafitecEntitySlug } from "../src/lib/budget/rafitec-import";

export interface BulkBudgetImportItem {
  entity_slug: string;
  year: number;
  month: number;
  entry_kind?: "realized" | "projected" | "budgeted";
  total_expense?: number;
  volume_kg?: number;
  units_produced?: number;
  depreciation_expense?: number;
  rent_expense?: number;
  industrialization_cost?: number;
  notes?: string | null;
}

export async function runBulkImport(items: BulkBudgetImportItem[]) {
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
    p_budgets: items,
  });

  if (error) {
    throw new Error(`Erro na importação em lote: ${error.message}`);
  }
  return data;
}

async function main() {
  const inputFile = process.argv[2];
  if (!inputFile) {
    console.log(
      "Pronto para receber a planilha do Orçamento 2027 + Volumes (kg). Informe o caminho do CSV ao executar."
    );
    return;
  }

  const fullPath = path.resolve(process.cwd(), inputFile);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Arquivo não encontrado: ${fullPath}`);
  }

  console.log(`Arquivo localizado (${fullPath}). Mapeador pronto para ${resolveRafitecEntitySlug("FÁBRICA 1")}.`);
}

if (process.argv[1]?.includes("import-2027-template")) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
