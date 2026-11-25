import { describe, expect, it } from "vitest";
import {
  aggregateSemesterMetrics,
  classifyDelta,
  computeMonthMetrics,
  getEquivalentBaseline,
  getPreviousBaseline,
} from "../src/lib/budget/calculations";
import { buildDashboardPayload } from "../src/lib/budget/dashboard-aggregator";
import { EntityRecord, LineAllocationRecord, MonthlyBudgetRecord } from "../src/types/budget";

describe("Motor de cálculos de orçamento industrial", () => {
  it("calcula corretamente R$/kg, R$/un, custos líquidos e PIS/COFINS de 9,25%", () => {
    const row: MonthlyBudgetRecord = {
      entity_id: "ent-1",
      year: 2026,
      month: 7,
      entry_kind: "budgeted",
      volume_kg: 100000,
      total_expense: 300000,
      depreciation_expense: 20000,
      rent_expense: 10000,
      investment_expense: 0,
      improvement_expense: 0,
      units_produced: 50000,
      industrialization_cost: 100000,
    };

    const m = computeMonthMetrics(row, undefined, 0.0925);

    expect(m.costPerKg).toBeCloseTo(3.0, 6);
    expect(m.expenseExclDep).toBeCloseTo(280000, 6);
    expect(m.costPerKgExclDep).toBeCloseTo(2.8, 6);
    expect(m.expenseExclDepAndRent).toBeCloseTo(270000, 6);
    expect(m.costPerKgExclDepAndRent).toBeCloseTo(2.7, 6);
    expect(m.costPerUnit).toBeCloseTo(6.0, 6);
    expect(m.industrializationPerUnit).toBeCloseTo(2.0, 6);
    expect(m.pisCofinsDiscount).toBeCloseTo(9250, 6);
    expect(m.netIndustrialization).toBeCloseTo(90750, 6);
  });

  it("retorna semestre equivalente do ano anterior e semestre sequencial anterior corretamente", () => {
    expect(getEquivalentBaseline(2026, 2)).toEqual({ year: 2025, semester: 2 });
    expect(getEquivalentBaseline(2026, 1)).toEqual({ year: 2025, semester: 1 });
    expect(getPreviousBaseline(2026, 2)).toEqual({ year: 2026, semester: 1 });
    expect(getPreviousBaseline(2026, 1)).toEqual({ year: 2025, semester: 2 });
  });

  it("classifica queda de custo como positiva e alta de custo como negativa", () => {
    const costDown = classifyDelta(2.7, 3.0, false);
    expect(costDown.delta).toBeCloseTo(-0.1, 6);
    expect(costDown.sentiment).toBe("positive");

    const costUp = classifyDelta(3.3, 3.0, false);
    expect(costUp.delta).toBeCloseTo(0.1, 6);
    expect(costUp.sentiment).toBe("negative");

    const volUp = classifyDelta(1100, 1000, true);
    expect(volUp.sentiment).toBe("positive");
  });

  it("consolida logística e compara semestre equivalente no agregador do dashboard", () => {
    const entities: EntityRecord[] = [
      {
        id: "fac-1",
        slug: "fabrica-02",
        name: "Fábrica Demo",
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
      },
      {
        id: "log-1",
        slug: "log-a",
        name: "Logística A",
        entity_type: "support",
        product_line: "logistica",
        volume_source_entity_id: "fac-1",
        tracks_units: false,
        tracks_industrialization: false,
        industrialization_label: "Industrialização",
        pis_cofins_rate: 0.0925,
        tracks_rent: true,
        tracks_investment: false,
        sort_order: 20,
        is_active: true,
      },
      {
        id: "log-2",
        slug: "log-b",
        name: "Expedição B",
        entity_type: "support",
        product_line: "logistica",
        volume_source_entity_id: "fac-1",
        tracks_units: false,
        tracks_industrialization: false,
        industrialization_label: "Industrialização",
        pis_cofins_rate: 0.0925,
        tracks_rent: true,
        tracks_investment: false,
        sort_order: 30,
        is_active: true,
      },
    ];

    const budgets: MonthlyBudgetRecord[] = [
      {
        entity_id: "fac-1",
        year: 2025,
        month: 7,
        entry_kind: "realized",
        volume_kg: 100000,
        total_expense: 200000,
        depreciation_expense: 20000,
        rent_expense: 0,
        investment_expense: 0,
        improvement_expense: 0,
        units_produced: 0,
        industrialization_cost: 0,
      },
      {
        entity_id: "fac-1",
        year: 2026,
        month: 7,
        entry_kind: "budgeted",
        volume_kg: 100000,
        total_expense: 180000,
        depreciation_expense: 20000,
        rent_expense: 0,
        investment_expense: 0,
        improvement_expense: 0,
        units_produced: 0,
        industrialization_cost: 0,
      },
      {
        entity_id: "log-1",
        year: 2026,
        month: 7,
        entry_kind: "budgeted",
        volume_kg: 0,
        total_expense: 30000,
        depreciation_expense: 5000,
        rent_expense: 2000,
        investment_expense: 0,
        improvement_expense: 0,
        units_produced: 0,
        industrialization_cost: 0,
      },
      {
        entity_id: "log-2",
        year: 2026,
        month: 7,
        entry_kind: "budgeted",
        volume_kg: 0,
        total_expense: 20000,
        depreciation_expense: 1000,
        rent_expense: 3000,
        investment_expense: 0,
        improvement_expense: 0,
        units_produced: 0,
        industrialization_cost: 0,
      },
    ];

    const payload = buildDashboardPayload({
      entities,
      budgets,
      allocations: [],
      targetYear: 2026,
      targetSemester: 2,
    });

    expect(payload.target.label).toBe("2º Sem 2026");
    expect(payload.equivalent.label).toBe("2º Sem 2025");
    expect(payload.kpis.avgCostPerKg.current).toBeCloseTo(1.8, 6);
    expect(payload.kpis.avgCostPerKg.equivalent).toBeCloseTo(2.0, 6);
    expect(payload.kpis.avgCostPerKg.delta.delta).toBeCloseTo(-0.1, 6);
    expect(payload.kpis.avgCostPerKg.delta.sentiment).toBe("positive");

    // Geral Logística consolida 30k + 20k = 50k sobre volume herdado de 100k kg -> R$ 0,50/kg
    expect(payload.logisticsConsolidated.current.totalExpense).toBeCloseTo(50000, 6);
    expect(payload.logisticsConsolidated.current.volumeKg).toBeCloseTo(100000, 6);
    expect(payload.logisticsConsolidated.current.costPerKg).toBeCloseTo(0.5, 6);

    const semAgg = aggregateSemesterMetrics(
      2026,
      2,
      [computeMonthMetrics(budgets[1], undefined, 0.0925)]
    );
    expect(semAgg.costPerKg).toBeCloseTo(1.8, 6);
  });

  it("usa fallback de fechamento consolidado no 1º Semestre quando não há detalhe mensal", () => {
    const entities: EntityRecord[] = [
      {
        id: "bb-1",
        slug: "bb-demo",
        name: "Big Bag Demo",
        entity_type: "big_bag",
        product_line: "bb_fertilizante",
        volume_source_entity_id: null,
        tracks_units: true,
        tracks_industrialization: true,
        industrialization_label: "Industrialização",
        pis_cofins_rate: 0.0925,
        tracks_rent: false,
        tracks_investment: false,
        sort_order: 10,
        is_active: true,
      },
    ];

    const budgets: MonthlyBudgetRecord[] = [
      {
        entity_id: "bb-1",
        year: 2026,
        month: 1,
        entry_kind: "realized",
        volume_kg: 120000,
        total_expense: 360000,
        depreciation_expense: 12000,
        rent_expense: 0,
        investment_expense: 0,
        improvement_expense: 0,
        units_produced: 60000,
        industrialization_cost: 300000,
      },
    ];

    const allocations: LineAllocationRecord[] = [
      {
        entity_id: "bb-1",
        year: 2025,
        semester: 1,
        product_line: "bb_fertilizante",
        entry_kind: "realized",
        volume_kg: 100000,
        total_expense: 350000,
        units_produced: 50000,
      },
    ];

    const payload = buildDashboardPayload({
      entities,
      budgets,
      allocations,
      targetYear: 2026,
      targetSemester: 1,
      entityFilter: "bb-1",
    });

    expect(payload.target.label).toBe("1º Sem 2026");
    expect(payload.equivalent.label).toBe("1º Sem 2025");
    expect(payload.availableYears).toEqual([2027, 2026]);
    expect(payload.activeFilter).toBe("bb-1");
    expect(payload.entities[0]?.equivalent.isConsolidatedOnly).toBe(true);
    expect(payload.entities[0]?.equivalent.costPerKg).toBeCloseTo(3.5, 6);
    expect(payload.entities[0]?.current.costPerKg).toBeCloseTo(3.0, 6);
    expect(payload.kpis.avgCostPerKg.delta.sentiment).toBe("positive");
  });

  it("opera ciclo exclusivo 2026/2027 com meses projetados (Nov/Dez) e comparativo vs Orçado 2026", () => {
    const entities: EntityRecord[] = [
      {
        id: "fac-cur",
        slug: "fabrica-curitiba",
        name: "Fábrica Curitiba",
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
      },
    ];

    const budgets: MonthlyBudgetRecord[] = [];
    for (let m = 1; m <= 12; m++) {
      const isProj = m >= 11;
      budgets.push({
        entity_id: "fac-cur",
        year: 2026,
        month: m,
        entry_kind: isProj ? "projected" : "realized",
        is_projected: isProj,
        volume_kg: 0,
        total_expense: 5_000_000,
        depreciation_expense: 0,
        rent_expense: 0,
        investment_expense: 0,
        improvement_expense: 0,
        units_produced: 0,
        industrialization_cost: 0,
        budgeted_reference_expense: 5_200_000,
      });
    }

    const closing2026 = buildDashboardPayload({
      entities,
      budgets,
      allocations: [],
      targetYear: 2026,
      targetSemester: 0,
    });

    expect(closing2026.comparisonMode).toBe("closing_vs_budget");
    expect(closing2026.target.shortLabel).toBe("2026");
    expect(closing2026.equivalent.shortLabel).toBe("Orç. 2026");
    expect(closing2026.consolidatedOverviewRow.current.realizedMonthsCount).toBe(10);
    expect(closing2026.consolidatedOverviewRow.current.projectedMonthsCount).toBe(2);
    expect(closing2026.consolidatedOverviewRow.current.realizedExpense).toBeCloseTo(50_000_000, 2);
    expect(closing2026.consolidatedOverviewRow.current.projectedExpense).toBeCloseTo(10_000_000, 2);
    expect(closing2026.consolidatedOverviewRow.current.totalExpense).toBeCloseTo(60_000_000, 2);
    expect(closing2026.consolidatedOverviewRow.equivalent.totalExpense).toBeCloseTo(62_400_000, 2);
    expect(closing2026.kpis.totalExpense.delta.sentiment).toBe("positive");
  });
});
