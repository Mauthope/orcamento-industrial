import { describe, expect, it } from "vitest";
import { buildDashboardPayload } from "../src/lib/budget/dashboard-aggregator";
import {
  computeScopedClosingSummary,
  defaultForecastProvider,
  simulateScenarioWithCovariates,
} from "../src/lib/budget/forecasting";
import { EntityRecord, LineAllocationRecord, MonthlyBudgetRecord } from "../src/types/budget";

const syntheticFactory: EntityRecord = {
  id: "11111111-1111-4111-8111-111111111111",
  slug: "unidade-sintetica-a",
  name: "Unidade Sintética A",
  entity_type: "factory",
  product_line: "geral",
  volume_source_entity_id: null,
  tracks_units: false,
  tracks_industrialization: false,
  industrialization_label: "Industrialização",
  pis_cofins_rate: 0.0925,
  tracks_rent: false,
  tracks_investment: true,
  sort_order: 10,
  is_active: true,
};

const syntheticMixedBag: EntityRecord = {
  id: "22222222-2222-4222-8222-222222222222",
  slug: "unidade-mista-sintetica",
  name: "Unidade Mista Sintética",
  entity_type: "big_bag",
  product_line: "bb_misto",
  volume_source_entity_id: null,
  tracks_units: true,
  tracks_industrialization: true,
  industrialization_label: "Industrialização Big Bag",
  pis_cofins_rate: 0.0925,
  tracks_rent: false,
  tracks_investment: false,
  sort_order: 20,
  is_active: true,
};

function makeSyntheticHistory(): MonthlyBudgetRecord[] {
  const rows: MonthlyBudgetRecord[] = [];
  // 12 meses realizados sintéticos: Jul/2025..Dez/2025 e Jan/2026..Jun/2026
  for (const m of [7, 8, 9, 10, 11, 12]) {
    rows.push({
      entity_id: syntheticFactory.id,
      year: 2025,
      month: m,
      entry_kind: "realized",
      volume_kg: 1_000_000,
      total_expense: 2_000_000,
      depreciation_expense: 150_000,
      rent_expense: 0,
      investment_expense: 20_000,
      improvement_expense: 5_000,
      units_produced: 0,
      industrialization_cost: 0,
      notes: null,
    });
    rows.push({
      entity_id: syntheticMixedBag.id,
      year: 2025,
      month: m,
      entry_kind: "realized",
      volume_kg: 300_000,
      total_expense: 1_200_000,
      depreciation_expense: 40_000,
      rent_expense: 0,
      investment_expense: 0,
      improvement_expense: 0,
      units_produced: 100_000,
      industrialization_cost: 300_000,
      notes: null,
    });
  }

  for (const m of [1, 2, 3, 4, 5, 6]) {
    rows.push({
      entity_id: syntheticFactory.id,
      year: 2026,
      month: m,
      entry_kind: "realized",
      volume_kg: 1_020_000,
      total_expense: 2_060_000,
      depreciation_expense: 150_000,
      rent_expense: 0,
      investment_expense: 20_000,
      improvement_expense: 5_000,
      units_produced: 0,
      industrialization_cost: 0,
      notes: null,
    });
    rows.push({
      entity_id: syntheticMixedBag.id,
      year: 2026,
      month: m,
      entry_kind: "realized",
      volume_kg: 310_000,
      total_expense: 1_250_000,
      depreciation_expense: 40_000,
      rent_expense: 0,
      investment_expense: 0,
      improvement_expense: 0,
      units_produced: 102_000,
      industrialization_cost: 310_000,
      notes: null,
    });
  }

  return rows;
}

describe("Motor Estatístico Puro TypeScript (Pré-preenchimento, P10-P90, Fechamento e Covariáveis)", () => {
  it("pré-preenche automaticamente semestres futuros vazios (ex.: 1º Sem 2027) e rateio misto", () => {
    const history = makeSyntheticHistory();
    const allocations: LineAllocationRecord[] = [
      {
        entity_id: syntheticMixedBag.id,
        year: 2026,
        semester: 1,
        product_line: "bb_fertilizante",
        entry_kind: "realized",
        volume_kg: 1_116_000,
        total_expense: 4_500_000,
        units_produced: 367_200,
      },
      {
        entity_id: syntheticMixedBag.id,
        year: 2026,
        semester: 1,
        product_line: "bb_especial",
        entry_kind: "realized",
        volume_kg: 744_000,
        total_expense: 3_000_000,
        units_produced: 244_800,
      },
    ];

    const suggestion = defaultForecastProvider.generateSemesterSuggestion({
      entity: syntheticMixedBag,
      targetYear: 2027,
      targetSemester: 1,
      allBudgets: history,
      allAllocations: allocations,
    });

    expect(suggestion.isUninitializedSemester).toBe(true);
    expect(suggestion.suggestedRows).toHaveLength(6);
    expect(suggestion.suggestedRows.every((r) => r.total_expense > 0 && r.volume_kg > 0)).toBe(true);
    expect(suggestion.suggestedAllocations).toHaveLength(2);
    expect(suggestion.suggestionMeta.historicalMonthsUsed).toBe(12);
  });

  it("dispara alerta P10-P90 quando o orçamento de uma entidade estoura a banda estatística esperada", () => {
    const budgets = makeSyntheticHistory();
    // 2º Sem 2026: Unidade Sintética A dentro da banda; Unidade Mista Sintética com salto anormal de +65% no gasto
    for (const m of [7, 8, 9, 10, 11, 12]) {
      budgets.push({
        entity_id: syntheticFactory.id,
        year: 2026,
        month: m,
        entry_kind: "budgeted",
        volume_kg: 1_010_000,
        total_expense: 2_050_000,
        depreciation_expense: 150_000,
        rent_expense: 0,
        investment_expense: 20_000,
        improvement_expense: 5_000,
        units_produced: 0,
        industrialization_cost: 0,
        notes: null,
      });
      budgets.push({
        entity_id: syntheticMixedBag.id,
        year: 2026,
        month: m,
        entry_kind: "budgeted",
        volume_kg: 300_000,
        total_expense: 2_050_000, // +70% acima do histórico (~1.2M)
        depreciation_expense: 40_000,
        rent_expense: 0,
        investment_expense: 0,
        improvement_expense: 0,
        units_produced: 100_000,
        industrialization_cost: 450_000,
        notes: null,
      });
    }

    const dashboard = buildDashboardPayload({
      entities: [syntheticFactory, syntheticMixedBag],
      budgets,
      allocations: [],
      targetYear: 2026,
      targetSemester: 2,
      entityFilter: "all",
      costBasis: "total",
    });

    const bagAlerts = dashboard.forecasting.deviationAlerts.filter(
      (a) => a.entityId === syntheticMixedBag.id && a.direction === "above_p90"
    );
    expect(bagAlerts.length).toBeGreaterThanOrEqual(2); // R$/kg e Gasto Total acima de P90

    const factoryAlerts = dashboard.forecasting.deviationAlerts.filter(
      (a) => a.entityId === syntheticFactory.id
    );
    expect(factoryAlerts).toHaveLength(0);
  });

  it("projeta o fechamento do semestre com 3 meses realizados em ritmo acima da curva", () => {
    const budgets = makeSyntheticHistory();
    // 3 meses realizados 20% mais caros + 3 meses ainda orçados na linha base
    for (const m of [7, 8, 9, 10, 11, 12]) {
      const isReal = m <= 9;
      budgets.push({
        entity_id: syntheticFactory.id,
        year: 2026,
        month: m,
        entry_kind: isReal ? "realized" : "budgeted",
        volume_kg: 1_000_000,
        total_expense: isReal ? 2_500_000 : 2_000_000,
        depreciation_expense: 150_000,
        rent_expense: 0,
        investment_expense: 0,
        improvement_expense: 0,
        units_produced: 0,
        industrialization_cost: 0,
        notes: null,
      });
    }

    const dashboard = buildDashboardPayload({
      entities: [syntheticFactory],
      budgets,
      allocations: [],
      targetYear: 2026,
      targetSemester: 2,
      entityFilter: syntheticFactory.id,
      costBasis: "total",
    });

    const closing = computeScopedClosingSummary(
      dashboard.forecasting.entityProfiles,
      2026,
      2,
      null
    );

    expect(closing.realizedMonthsCount).toBe(3);
    expect(closing.remainingMonthsCount).toBe(3);
    expect(closing.projectedTotalExpense).toBeGreaterThan(closing.budgetedTotalExpense);
    expect(closing.projectedOverrunExpense).toBeGreaterThan(0);
  });

  it("simula covariáveis diluindo R$/kg quando volume sobe e elevando gasto com choque de energia/contratos", () => {
    const budgets = makeSyntheticHistory();
    for (const m of [7, 8, 9, 10, 11, 12]) {
      budgets.push({
        entity_id: syntheticFactory.id,
        year: 2026,
        month: m,
        entry_kind: "budgeted",
        volume_kg: 1_000_000,
        total_expense: 2_000_000,
        depreciation_expense: 250_000,
        rent_expense: 0,
        investment_expense: 0,
        improvement_expense: 0,
        units_produced: 0,
        industrialization_cost: 0,
        notes: null,
      });
    }

    const dashboard = buildDashboardPayload({
      entities: [syntheticFactory],
      budgets,
      allocations: [],
      targetYear: 2026,
      targetSemester: 2,
      entityFilter: "all",
      costBasis: "total",
    });

    const highVol = simulateScenarioWithCovariates(dashboard.forecasting.entityProfiles, {
      volumeChangePct: 20,
      energyChangePct: 0,
      contractChangePct: 0,
      rawMaterialChangePct: 0,
    });

    expect(highVol.projectedTotalVolumeKg).toBeGreaterThan(highVol.baseTotalVolumeKg);
    expect(highVol.projectedTotalExpense).toBeGreaterThan(highVol.baseTotalExpense);
    // Diluição de custo fixo: R$/kg projetado cai quando o volume cresce sem inflação
    expect(highVol.projectedCostPerKg!).toBeLessThan(highVol.baseCostPerKg!);

    const energyShock = simulateScenarioWithCovariates(dashboard.forecasting.entityProfiles, {
      volumeChangePct: 0,
      energyChangePct: 25,
      contractChangePct: 10,
      rawMaterialChangePct: 0,
    });
    expect(energyShock.projectedTotalExpense).toBeGreaterThan(energyShock.baseTotalExpense);
    expect(energyShock.projectedCostPerKg!).toBeGreaterThan(energyShock.baseCostPerKg!);
  });

  it("consolida visão anual (12 meses) de 2027 vs 2026 com projeção automática por entidade", () => {
    const budgets = makeSyntheticHistory();
    // Completa 2º Sem 2026 orçado para fechar 12 meses de 2026
    for (const m of [7, 8, 9, 10, 11, 12]) {
      budgets.push({
        entity_id: syntheticFactory.id,
        year: 2026,
        month: m,
        entry_kind: "budgeted",
        volume_kg: 1_050_000,
        total_expense: 2_100_000,
        depreciation_expense: 150_000,
        rent_expense: 0,
        investment_expense: 20_000,
        improvement_expense: 5_000,
        units_produced: 0,
        industrialization_cost: 0,
        notes: null,
      });
    }

    const annual2027 = buildDashboardPayload({
      entities: [syntheticFactory],
      budgets,
      allocations: [],
      targetYear: 2027,
      targetSemester: 0,
      entityFilter: "all",
      costBasis: "total",
    });

    expect(annual2027.target.shortLabel).toBe("2027");
    expect(annual2027.equivalent.shortLabel).toBe("2026");
    expect(annual2027.consolidatedOverviewRow.current.monthsCount).toBe(12);
    expect(annual2027.consolidatedOverviewRow.current.isProjected).toBe(true);
    expect(annual2027.consolidatedOverviewRow.equivalent.monthsCount).toBe(12);
    expect(annual2027.monthlySeries).toHaveLength(12);
  });
});
