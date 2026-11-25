import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  decodeCsvBuffer,
  parseRafitec2026Csv,
  parseRafitec2026ProductionCsv,
  resolveRafitecEntitySlug,
} from "../src/lib/budget/rafitec-import";
import { parseRafitec2027Xlsx } from "../src/lib/budget/xlsx-2027-parser";

describe("Importador e Reconciliação Painel Rafitec 2026 (historico/data.csv)", () => {
  const csvPath = path.resolve(process.cwd(), "historico", "data.csv");
  const csvContent = decodeCsvBuffer(fs.readFileSync(csvPath));
  const parsed = parseRafitec2026Csv(csvContent);

  it("consolida exatamente as 16 entidades oficiais e 192 lançamentos mensais (16 x 12)", () => {
    expect(parsed.entities).toHaveLength(16);
    expect(parsed.budgets).toHaveLength(192);

    const realizedRows = parsed.budgets.filter((b) => b.entry_kind === "realized");
    const projectedRows = parsed.budgets.filter((b) => b.entry_kind === "projected");
    expect(realizedRows).toHaveLength(160);
    expect(projectedRows).toHaveLength(32);
    expect(projectedRows.every((r) => (r.month === 11 || r.month === 12) && r.is_projected)).toBe(
      true
    );
  });

  it("reconcilia ao centavo o Total Geral de Jan–Out/2026 e o Orçado 2026 da planilha", () => {
    expect(parsed.totals.realizedJanOct).toBeCloseTo(283_514_582.52, 2);
    expect(parsed.totals.budgeted2026).toBeCloseTo(343_848_279.14, 2);
    expect(parsed.totals.closing2026).toBeCloseTo(340_507_277.59, 2);
  });

  it("aplica a média apenas dos meses ativos (> R$ 1) para Big Bag Paraná, Piraquara e Manaus", () => {
    const bbParana = parsed.summaries.find((s) => s.slug === "fabrica-big-bag-parana")!;
    expect(bbParana.activeMonthsCount).toBe(5);
    expect(bbParana.projectedMonthlyAvg).toBeCloseTo(149_148.18, 2);

    const piraquara = parsed.summaries.find((s) => s.slug === "piraquara")!;
    expect(piraquara.activeMonthsCount).toBe(4);
    expect(piraquara.projectedMonthlyAvg).toBeCloseTo(117_191.99, 2);

    const manaus = parsed.summaries.find((s) => s.slug === "fabrica-implamerica")!;
    expect(manaus.activeMonthsCount).toBe(10);
    expect(manaus.projectedMonthlyAvg).toBeCloseTo(1_787_589.38, 2);

    const manausNov = parsed.budgets.find(
      (b) => b.entity_slug === "fabrica-implamerica" && b.month === 11
    )!;
    expect(manausNov.entry_kind).toBe("projected");
    expect(manausNov.total_expense).toBeCloseTo(1_787_589.38, 2);
  });

  it("resolve apelidos e variações de nomes para importação futura do orçamento 2027", () => {
    expect(resolveRafitecEntitySlug("FÁBRICA 01")).toBe("fabrica-1");
    expect(resolveRafitecEntitySlug("Fábrica Beltrão")).toBe("fabrica-beltrao");
    expect(resolveRafitecEntitySlug("FÁRBICA AGRO")).toBe("fabrica-agro");
    expect(resolveRafitecEntitySlug("PCP / CLICHERIA")).toBe("pcp-clicheria");
    expect(resolveRafitecEntitySlug("PCP/CLICHERIA")).toBe("pcp-clicheria");
    expect(resolveRafitecEntitySlug("Clicheria")).toBe("pcp-clicheria");
  });

  it("importa produção (kg) e custo funcionário de 2026 anulando meses em branco e projetando Nov/Dez", () => {
    const prodPath = path.resolve(process.cwd(), "historico", "producao_custo_2026.csv");
    const prodText = decodeCsvBuffer(fs.readFileSync(prodPath));
    const res = parseRafitec2026ProductionCsv(prodText);

    expect(res.entitiesProcessed).toHaveLength(13);
    expect(res.productionSlugs).toHaveLength(10);
    expect(res.employeeCostSlugs).toEqual(["comite-lean", "logistica", "pcp-clicheria"]);
    expect(res.rows).toHaveLength(13 * 12);

    // Fábrica Agro: Jan–Jun anulados (0), Jul preenchido, Nov/Dez = média de Jul–Out (4m)
    const agroJan = res.rows.find((r) => r.entity_slug === "fabrica-agro" && r.month === 1)!;
    const agroJul = res.rows.find((r) => r.entity_slug === "fabrica-agro" && r.month === 7)!;
    const agroNov = res.rows.find((r) => r.entity_slug === "fabrica-agro" && r.month === 11)!;
    expect(agroJan.volume_kg).toBe(0);
    expect(agroJul.volume_kg).toBeCloseTo(376_663.82, 2);
    expect(agroNov.volume_kg).toBeCloseTo((376663.82 + 292356.99 + 355431 + 502318) / 4, 2);

    // Logística: tracks_employee_cost = true, volume_kg = 0, employee_cost preenchido
    const logOut = res.rows.find((r) => r.entity_slug === "logistica" && r.month === 10)!;
    expect(logOut.tracks_employee_cost).toBe(true);
    expect(logOut.volume_kg).toBe(0);
    expect(logOut.employee_cost).toBeCloseTo(8506.48, 2);

    // Fábrica Implamerica: 12 meses completos fechando exatamente em 9.764.063 kg
    const implRows = res.rows.filter((r) => r.entity_slug === "fabrica-implamerica");
    expect(implRows).toHaveLength(12);
    const implTotalKg = implRows.reduce((acc, r) => acc + r.volume_kg, 0);
    expect(implTotalKg).toBeCloseTo(9_764_063, 2);
  });

  it("extrai corretamente os 12 meses do Orçamento 2027 de implamerica.xlsx (desconsiderando volume da Recuperadora)", () => {
    const xlsxPath = path.resolve(process.cwd(), "historico", "orcamento_2027", "implamerica.xlsx");
    const parsed2027 = parseRafitec2027Xlsx(fs.readFileSync(xlsxPath), "implamerica.xlsx");

    expect(parsed2027.entitySlug).toBe("fabrica-implamerica");
    expect(parsed2027.costCentersCount).toBe(18);
    expect(parsed2027.rows).toHaveLength(12);
    expect(parsed2027.rows.every((r) => r.year === 2027 && r.entry_kind === "budgeted" && !r.is_projected)).toBe(
      true
    );
    expect(parsed2027.totals.totalExpense).toBeCloseTo(29_702_981.24, 2);
    expect(parsed2027.totals.depreciationExpense).toBeCloseTo(4_075_419.48, 2);
    expect(parsed2027.totals.rentExpense).toBeCloseTo(406_602.0, 2);
    expect(parsed2027.totals.volumeKg).toBeCloseTo(12_498_744.0, 2);
    expect(parsed2027.totals.costPerKg!).toBeCloseTo(2.3765, 3);
  });
});
