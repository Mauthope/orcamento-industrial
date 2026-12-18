import { describe, expect, it } from "vitest";
import {
  aggregateExecutiveCards,
  computeExecutiveCardMetrics,
  computeGlobalTotalsFromUnitCards,
  computeNumericSavepointVariance,
  computeRateSavepointVariance,
  isUnitExecutiveCard,
  normalizeExecutiveCardRecord,
  parseExcelTabBlock,
  parsePtBrClipboardNumber,
  resolveGlobalConsolidatedCard,
  resolveGroupConsolidatedCard,
} from "../src/lib/budget/executive-cards";
import {
  canEditResumoUnitGroup,
  RESUMO_EDITING_ENABLED,
} from "../src/lib/budget/editing-flags";
import {
  ExecutiveManualCardRecord,
  TRABALHISTA_CARD_SLUG,
} from "../src/types/executive-cards";

function makeCard(
  overrides: Partial<ExecutiveManualCardRecord> & { id: string; name: string }
): ExecutiveManualCardRecord {
  return {
    group_key: "big_bag",
    slug: overrides.id,
    metric_mode: "tonelada",
    budget_2027: 0,
    budget_2026: 0,
    depreciation_2027: 0,
    depreciation_2026: 0,
    volume_kg_2027: 0,
    volume_kg_2026: 0,
    employee_cost_2027: 0,
    employee_cost_2026: 0,
    badge_2027: "2027: Orçado",
    badge_2026: "2026: Real. + Proj.",
    notes: null,
    sort_order: 10,
    is_active: true,
    ...overrides,
  };
}

describe("Painel Simplificado Diretoria (/resumo — executive_manual_cards)", () => {
  it("calcula corretamente Implamerica com e sem depreciação", () => {
    const impl = makeCard({
      id: "implamerica",
      group_key: "implamerica",
      name: "Implamerica",
      budget_2027: 29_702_981.24,
      budget_2026: 21_451_072.57,
      depreciation_2027: 4_075_419.48,
      depreciation_2026: 0,
      volume_kg_2027: 12_498_744,
      volume_kg_2026: 9_764_063,
    });

    const withDep = computeExecutiveCardMetrics(impl, "total");
    expect(withDep.budget.v2027).toBeCloseTo(29_702_981.24, 2);
    expect(withDep.depreciation.v2027).toBeCloseTo(4_075_419.48, 2);
    expect(withDep.volumeKg.pct! * 100).toBeCloseTo(28.0, 1);
    expect(withDep.costPerKg.v2027!).toBeCloseTo(2.3765, 3);
    expect(withDep.costPerKg.v2026!).toBeCloseTo(2.1969, 3);
    expect(withDep.costPerKgExclDep.v2027!).toBeCloseTo(2.0504, 3);
    expect(withDep.costPerKgExclDep.v2026!).toBeCloseTo(2.1969, 3);
    expect(withDep.costPerKgExclDep.sentiment).toBe("positive");

    const noDep = computeExecutiveCardMetrics(impl, "excl_depreciation");
    expect(noDep.budget.v2027).toBeCloseTo(25_627_561.76, 2);
    expect(noDep.costPerKg.v2027!).toBeCloseTo(2.0504, 3);
    expect(noDep.costPerKg.sentiment).toBe("positive");
  });

  it("consolida corretamente múltiplos cards de um grupo (Big Bag)", () => {
    const c1 = makeCard({
      id: "beltrao",
      name: "Beltrão",
      budget_2027: 10_000_000,
      budget_2026: 8_000_000,
      depreciation_2027: 1_000_000,
      depreciation_2026: 900_000,
      volume_kg_2027: 4_000_000,
      volume_kg_2026: 3_500_000,
    });
    const c2 = makeCard({
      id: "esplanada",
      name: "Esplanada",
      budget_2027: 5_000_000,
      budget_2026: 4_000_000,
      depreciation_2027: 500_000,
      depreciation_2026: 400_000,
      volume_kg_2027: 2_000_000,
      volume_kg_2026: 1_500_000,
    });

    const consolidated = aggregateExecutiveCards([c1, c2], {
      id: "cons-big-bag",
      groupKey: "big_bag",
      name: "Consolidado — Big Bag",
      metricMode: "tonelada",
    });

    expect(consolidated.budget_2027).toBe(15_000_000);
    expect(consolidated.budget_2026).toBe(12_000_000);
    expect(consolidated.depreciation_2027).toBe(1_500_000);
    expect(consolidated.volume_kg_2027).toBe(6_000_000);
    expect(consolidated.volume_kg_2026).toBe(5_000_000);

    const m = computeExecutiveCardMetrics(consolidated, "total");
    expect(m.costPerKg.v2027).toBeCloseTo(2.5, 4);
    expect(m.costPerKg.v2026).toBeCloseTo(2.4, 4);
  });

  it("interpreta corretamente valores PT-BR, EN-US e blocos TSV colados do Excel", () => {
    expect(parsePtBrClipboardNumber("R$ 25.352.751,29")).toBe(25_352_751.29);
    expect(parsePtBrClipboardNumber("12.498.744 kg")).toBe(12_498_744);
    expect(parsePtBrClipboardNumber("25352751.29")).toBe(25_352_751.29);
    expect(parsePtBrClipboardNumber("-")).toBe(0);

    const block = parseExcelTabBlock(
      "R$ 10.000.000,50\tR$ 8.500.000,00\t500.000,00\nR$ 5.200.000,00\tR$ 4.800.000,00\t250.000,00"
    );
    expect(block).toEqual([
      [10_000_000.5, 8_500_000, 500_000],
      [5_200_000, 4_800_000, 250_000],
    ]);
  });

  it("soma automaticamente orçamento 2026 e 2027 de todos os setores ativos para o Consolidado Geral", () => {
    const prod = makeCard({
      id: "fabrica-2",
      group_key: "xaxim",
      name: "Fábrica 2",
      budget_2027: 70_000_000.5,
      budget_2026: 60_000_000.25,
      depreciation_2027: 10_000_000,
      depreciation_2026: 12_000_000,
    });
    const apoio = makeCard({
      id: "logistica",
      group_key: "areas_apoio",
      name: "Logística",
      metric_mode: "funcionario",
      budget_2027: 3_500_000,
      budget_2026: 2_800_000.75,
      depreciation_2027: 500_000,
      depreciation_2026: 400_000,
    });
    const inativo = makeCard({
      id: "geral-fabrica-2",
      group_key: "areas_apoio",
      name: "Geral de fábrica 2",
      budget_2027: 4_900_000,
      budget_2026: 4_900_000,
      is_active: false,
    });

    const totals = computeGlobalTotalsFromUnitCards([prod, apoio, inativo]);
    expect(totals.budget2027).toBe(73_500_000.5);
    expect(totals.budget2026).toBe(62_800_001);
    expect(totals.depreciation2027).toBe(10_000_000);
    expect(totals.depreciation2026).toBe(12_000_000);
  });

  it("contabiliza Áreas de apoio de Esplanada nos totalizadores mantendo R$/kg individual de Esplanada apenas sobre Orçamento", () => {
    const esplanada = makeCard({
      id: "esplanada",
      group_key: "big_bag",
      name: "Esplanada",
      budget_2027: 40_000_000,
      budget_2026: 35_000_000,
      support_areas_2027: 2_000_000,
      support_areas_2026: 1_500_000,
      depreciation_2027: 1_000_000,
      depreciation_2026: 1_000_000,
      volume_kg_2027: 8_000_000,
      volume_kg_2026: 7_000_000,
    });
    const beltrao = makeCard({
      id: "beltrao",
      group_key: "big_bag",
      name: "Beltrão",
      budget_2027: 10_000_000,
      budget_2026: 8_000_000,
      volume_kg_2027: 2_000_000,
      volume_kg_2026: 2_000_000,
    });

    // Individual de Esplanada mantém R$/kg apenas sobre budget (40M / 8M = 5,00)
    const espMetrics = computeExecutiveCardMetrics(esplanada, "total");
    expect(espMetrics.supportAreas.v2027).toBe(2_000_000);
    expect(espMetrics.supportAreas.v2026).toBe(1_500_000);
    expect(espMetrics.costPerKg.v2027).toBeCloseTo(5.0, 4);
    expect(espMetrics.costPerKg.v2026).toBeCloseTo(5.0, 4);

    // Consolidado Big Bag inclui Áreas de apoio nos totais (40M + 2M + 10M = 52M)
    const bigBag = aggregateExecutiveCards([beltrao, esplanada], {
      id: "consolidated-big_bag",
      groupKey: "big_bag",
      name: "Consolidado — Big Bag",
      metricMode: "tonelada",
    });
    expect(bigBag.budget_2027).toBe(52_000_000);
    expect(bigBag.budget_2026).toBe(44_500_000);

    // Consolidado Geral também inclui Áreas de apoio nos totais
    const global = computeGlobalTotalsFromUnitCards([beltrao, esplanada]);
    expect(global.budget2027).toBe(52_000_000);
    expect(global.budget2026).toBe(44_500_000);
  });

  it("só contabiliza Orçamento e melhoria/Reclamatória Trabalhista nos totalizadores quando c/trabalhista estiver ativo", () => {
    const logistica = makeCard({
      id: "logistica",
      group_key: "areas_apoio",
      name: "Logística",
      metric_mode: "funcionario",
      budget_2027: 3_000_000,
      budget_2026: 2_500_000,
      employee_cost_2027: 100_000,
      employee_cost_2026: 90_000,
    });
    const trabalhista = makeCard({
      id: TRABALHISTA_CARD_SLUG,
      slug: TRABALHISTA_CARD_SLUG,
      group_key: "areas_apoio",
      name: "Investimento e melhoria/Reclamatória Trabalhista",
      metric_mode: "none",
      budget_2027: 1_200_000,
      budget_2026: 800_000,
      reclamatoria_2027: 450_000,
      reclamatoria_2026: 300_000,
    });

    // Padrão (sem trabalhista): não soma nem Orçamento nem Reclamatória nos totais
    const apoioSem = aggregateExecutiveCards([logistica, trabalhista], {
      id: "consolidated-areas_apoio",
      groupKey: "areas_apoio",
      name: "Consolidado — Áreas de apoio",
      metricMode: "funcionario",
      includeTrabalhista: false,
    });
    expect(apoioSem.budget_2027).toBe(3_000_000);
    expect(apoioSem.budget_2026).toBe(2_500_000);
    expect(apoioSem.employee_cost_2027).toBe(100_000);

    const globalSem = computeGlobalTotalsFromUnitCards([logistica, trabalhista], {
      includeTrabalhista: false,
    });
    expect(globalSem.budget2027).toBe(3_000_000);
    expect(globalSem.budget2026).toBe(2_500_000);

    // Com c/trabalhista ativo: soma Orçamento + Reclamatória nos dois totalizadores sem distorcer custo funcionário
    const apoioCom = aggregateExecutiveCards([logistica, trabalhista], {
      id: "consolidated-areas_apoio",
      groupKey: "areas_apoio",
      name: "Consolidado — Áreas de apoio",
      metricMode: "funcionario",
      includeTrabalhista: true,
    });
    expect(apoioCom.budget_2027).toBe(4_650_000);
    expect(apoioCom.budget_2026).toBe(3_600_000);
    expect(apoioCom.employee_cost_2027).toBe(100_000);

    const globalCom = computeGlobalTotalsFromUnitCards([logistica, trabalhista], {
      includeTrabalhista: true,
    });
    expect(globalCom.budget2027).toBe(4_650_000);
    expect(globalCom.budget2026).toBe(3_600_000);
  });

  it("permite sobrescrever R$/kg e R$/kg S/depre mantendo cálculo automático quando nulo", () => {
    const base = makeCard({
      id: "consolidado-geral",
      card_scope: "global",
      name: "Consolidado Geral",
      budget_2027: 10_000_000,
      budget_2026: 8_000_000,
      depreciation_2027: 1_000_000,
      depreciation_2026: 800_000,
      volume_kg_2027: 5_000_000,
      volume_kg_2026: 4_000_000,
      cost_per_kg_2027_override: 2.35,
      cost_per_kg_2026_override: null,
      cost_per_kg_excl_dep_2027_override: 1.95,
      cost_per_kg_excl_dep_2026_override: null,
    });

    const totalBasis = computeExecutiveCardMetrics(base, "total");
    expect(totalBasis.costPerKg.v2027).toBe(2.35);
    expect(totalBasis.costPerKg.v2026).toBeCloseTo(2.0, 4);
    expect(totalBasis.costPerKgExclDep.v2027).toBe(1.95);
    expect(totalBasis.costPerKgExclDep.v2026).toBeCloseTo(1.8, 4);

    const noDepBasis = computeExecutiveCardMetrics(base, "excl_depreciation");
    expect(noDepBasis.costPerKg.v2027).toBe(1.95);
    expect(noDepBasis.costPerKg.v2026).toBeCloseTo(1.8, 4);
  });

  it("normaliza snapshot JSONB e resolve consolidados igualmente entre Savepoint e cards ao vivo", () => {
    const rawUnit1 = normalizeExecutiveCardRecord({
      id: "u1",
      group_key: "big_bag",
      slug: "beltrao-unit",
      name: "Beltrão",
      metric_mode: "tonelada",
      card_scope: "unit",
      budget_2027: "12000000",
      budget_2026: 10000000,
      depreciation_2027: "600000",
      depreciation_2026: 500000,
      volume_kg_2027: 4000000,
      volume_kg_2026: 3500000,
      cost_per_kg_2027_override: "3.25",
    });
    const rawUnit2 = normalizeExecutiveCardRecord({
      id: "u2",
      group_key: "big_bag",
      slug: "marialva-unit",
      name: "Marialva",
      metric_mode: "tonelada",
      budget_2027: 8000000,
      budget_2026: 7000000,
      volume_kg_2027: 2000000,
      volume_kg_2026: 1800000,
    });
    const savedGroup = normalizeExecutiveCardRecord({
      id: "g-bb",
      group_key: "big_bag",
      slug: "consolidated-big_bag",
      name: "Consolidado — Big Bag",
      card_scope: "group_consolidated",
      manual_override: false,
      cost_per_kg_2027_override: 3.4,
    });
    const savedGlobal = normalizeExecutiveCardRecord({
      id: "global-1",
      group_key: "implamerica",
      slug: "consolidado-geral",
      name: "Consolidado Geral (Todos os 5 Grupos)",
      card_scope: "global",
      manual_override: true,
      budget_2027: 25000000,
      budget_2026: 20000000,
      volume_kg_2027: 6000000,
      volume_kg_2026: 5300000,
    });

    const snapshotCards = [rawUnit1, rawUnit2, savedGroup, savedGlobal];
    const snapshotUnits = snapshotCards.filter(isUnitExecutiveCard);
    expect(snapshotUnits.map((c) => c.slug)).toEqual(["beltrao-unit", "marialva-unit"]);

    const resolvedGroup = resolveGroupConsolidatedCard(
      "big_bag",
      snapshotUnits,
      savedGroup,
      false
    );
    expect(resolvedGroup.effectiveCard?.budget_2027).toBe(20000000);
    expect(resolvedGroup.effectiveCard?.cost_per_kg_2027_override).toBe(3.4);
    expect(
      computeExecutiveCardMetrics(resolvedGroup.effectiveCard!, "total").costPerKg.v2027
    ).toBe(3.4);

    // Sem alteração no Savepoint ao editar valores ao vivo separados
    const liveUnits = [
      { ...rawUnit1, budget_2027: 15000000 },
      rawUnit2,
    ];
    const resolvedLiveGroup = resolveGroupConsolidatedCard(
      "big_bag",
      liveUnits,
      savedGroup,
      false
    );
    expect(resolvedLiveGroup.effectiveCard?.budget_2027).toBe(23000000);
    expect(resolvedGroup.effectiveCard?.budget_2027).toBe(20000000);

    const resolvedGlobal = resolveGlobalConsolidatedCard(snapshotUnits, savedGlobal, false);
    expect(resolvedGlobal.globalCard.budget_2027).toBe(25000000);
    expect(resolvedGlobal.autoTotals.budget2027).toBe(20000000);

    // Grupo de unidade única (ex.: Implamerica) não gera card consolidado separado
    const singleGroup = resolveGroupConsolidatedCard(
      "implamerica",
      [{ ...rawUnit1, group_key: "implamerica", slug: "implamerica", name: "Implamerica" }],
      null,
      false
    );
    expect(singleGroup.autoCard).toBeNull();
    expect(singleGroup.effectiveCard).toBeNull();
  });

  it("calcula corretamente Savepoint − Atual e variação % para consolidados", () => {
    const geralBudget = computeNumericSavepointVariance(383460479.88, 401260420.06, "lower");
    expect(geralBudget.diff).toBeCloseTo(17799940.18, 2);
    expect(geralBudget.pct).toBeCloseTo(17799940.18 / 401260420.06, 6);
    expect(geralBudget.sentiment).toBe("positive");

    const bigBagBudget = computeNumericSavepointVariance(94608799.78, 99488337.76, "lower");
    expect(bigBagBudget.diff).toBeCloseTo(4879537.98, 2);
    expect(bigBagBudget.pct).toBeCloseTo(4879537.98 / 99488337.76, 6);
    expect(bigBagBudget.sentiment).toBe("positive");

    const overrun = computeNumericSavepointVariance(102000000, 99488337.76, "lower");
    expect(overrun.diff).toBeCloseTo(-2511662.24, 2);
    expect(overrun.pct).toBeLessThan(0);
    expect(overrun.sentiment).toBe("negative");

    const volumeEqual = computeNumericSavepointVariance(22926960, 22926960, "higher");
    expect(volumeEqual).toEqual({ diff: 0, pct: 0, sentiment: "neutral" });

    const volumeUp = computeNumericSavepointVariance(23500000, 22926960, "higher");
    expect(volumeUp.diff).toBe(-573040);
    expect(volumeUp.sentiment).toBe("positive");

    const volumeDown = computeNumericSavepointVariance(21000000, 22926960, "higher");
    expect(volumeDown.diff).toBe(1926960);
    expect(volumeDown.sentiment).toBe("negative");

    const zeroBaseline = computeNumericSavepointVariance(1000, 0, "lower");
    expect(zeroBaseline).toEqual({ diff: -1000, pct: null, sentiment: "negative" });

    expect(computeNumericSavepointVariance(Number.NaN, 100, "lower")).toEqual({
      diff: null,
      pct: null,
      sentiment: "neutral",
    });

    const bigBagRate = computeRateSavepointVariance(4.1265, 4.3394);
    expect(bigBagRate.diff).toBeCloseTo(0.2129, 4);
    expect(bigBagRate.pct).toBeCloseTo(0.2129 / 4.3394, 5);
    expect(bigBagRate.sentiment).toBe("positive");

    expect(computeRateSavepointVariance(4.5, 4.34).sentiment).toBe("negative");
    expect(computeRateSavepointVariance(4.34, 4.34)).toEqual({
      diff: 0,
      pct: 0,
      sentiment: "neutral",
    });
    expect(computeRateSavepointVariance(null, 4.34)).toEqual({
      diff: null,
      pct: null,
      sentiment: "neutral",
    });
  });

  it("libera edição no Resumo apenas para os quadros de unidade de Curitiba", () => {
    expect(RESUMO_EDITING_ENABLED).toBe(false);
    expect(canEditResumoUnitGroup("curitiba")).toBe(true);
    expect(canEditResumoUnitGroup("big_bag")).toBe(false);
    expect(canEditResumoUnitGroup("implamerica")).toBe(false);
    expect(canEditResumoUnitGroup("xaxim")).toBe(false);
    expect(canEditResumoUnitGroup("areas_apoio")).toBe(false);
  });
});
