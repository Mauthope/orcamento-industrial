/**
 * Template genérico de inicialização (sem dados confidenciais reais).
 * Adapte os valores fictícios abaixo para popular um ambiente de demonstração local.
 */
import "dotenv/config";

async function main() {
  console.log("Use as migrations SQL em supabase/migrations/ e cadastre entidades pela interface /orcamento.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
