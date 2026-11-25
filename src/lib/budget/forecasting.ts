import {
  CostBasis,
  DeviationAlert,
  EntityComparisonRow,
  EntityForecastProfile,
  EntityRecord,
  ForecastOverview,
  LineAllocationRecord,
  MonthlyBudgetRecord,
  MonthForecastPoint,
  PeriodScope,
  QuantileBand,
  ScenarioSimulationInput,
  ScenarioSimulationResult,
  SemesterClosingSummary,
} from "@/types/budget";
import { getSemesterMonths, safeDivide } from "@/lib/budget/calculations";
import { getMonthShort, getSemesterLabel } from "@/lib/formatters";

export const FORECAST_DISCLAIMER =
  "Valores em destaque violeta são projeções e simulações estatísticas de caráter estritamente estimativo e assistencial, não substituindo o orçamento corporativo aprovado.";

export interface SemesterSuggestionOutput {
  isUninitializedSemester: boolean;
  suggestedRows: MonthlyBudgetRecord[];
  suggestedAllocations: LineAllocationRecord[];
  suggestionMeta: {
    providerName: string;
    historicalMonthsUsed: number;
    trendPct: number;
    basisDescription: string;
  };
}

export interface ForecastProvider {
  readonly name: string;
  generateSemesterSuggestion(params: {
    entity: EntityRecord;
    targetYear: number;
    targetSemester: 1 | 2;
    allBudgets: MonthlyBudgetRecord[];
    allAllocations: LineAllocationRecord[];
  }): SemesterSuggestionOutput;
}

const Z_80 = 1.2816; // Quantis P10 e P90 da distribuição normal padrão

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function round2(val: number): number {
  if (!Number.isFinite(val) || val <= 0) return 0;
  return Math.round(val * 100) / 100;
}

function ymIndex(year: number, month: number): number {
  return year * 12 + (month - 1);
}

function computeMean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((s, v) => s + v, 0) / values.length;
}

function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function computeRelativeCv(values: number[], floor = 0.07, ceiling = 0.26): number {
  const positive = values.filter((v) => Number.isFinite(v) && v > 0);
  if (positive.length < 3) return 0.12;
  const mean = computeMean(positive);
  if (mean <= 0) return 0.12;
  const variance =
    positive.reduce((acc, v) => acc + (v - mean) ** 2, 0) / Math.max(1, positive.length - 1);
  const stdDev = Math.sqrt(variance);
  return clamp(stdDev / mean, floor, ceiling);
}

function weightedRecentAverage(values: number[]): number {
  if (values.length === 0) return 0;
  const slice = values.slice(-6);
  let weightSum = 0;
  let total = 0;
  slice.forEach((v, idx) => {
    const w = idx + 1;
    total += v * w;
    weightSum += w;
  });
  return weightSum > 0 ? total / weightSum : 0;
}

function buildBand(p50: number, cv: number, sampleCount: number): QuantileBand {
  const safeP50 = Math.max(0, p50);
  const sampleAdjustment = sampleCount > 0 ? Math.sqrt(1 + 1 / sampleCount) : 1.15;
  const halfWidth = clamp(Z_80 * cv * 0.72 * sampleAdjustment, 0.08, 0.26);
  return {
    p10: round2(safeP50 * (1 - halfWidth)),
    p50: round2(safeP50),
    p90: round2(safeP50 * (1 + halfWidth)),
  };
}

function computeDampedTrend(priorRows: MonthlyBudgetRecord[]): number {
  const active = priorRows.filter((r) => r.total_expense > 0 || r.volume_kg > 0);
  if (active.length < 6) return 0;

  // Seleciona métrica estável: custo/kg quando há volume, senão despesa mensal
  const metricSeries = active
    .map((r) => (r.volume_kg > 0 ? r.total_expense / r.volume_kg : r.total_expense))
    .filter((v) => Number.isFinite(v) && v > 0);

  if (metricSeries.length < 6) return 0;

  const recent = computeMean(metricSeries.slice(-6));
  const older = computeMean(metricSeries.slice(-12, -6));
  if (older <= 0 || recent <= 0) return 0;

  const rawGrowth = (recent - older) / older;
  // Amortecimento de 50% (Holt damped trend) limitado a [-15%, +20%]
  return clamp(rawGrowth * 0.5, -0.15, 0.2);
}

function getDefaultCovariateWeights(
  entity: EntityRecord,
  fixedFloorRatio: number
): EntityForecastProfile["covariateWeights"] {
  const opShare = clamp(1 - fixedFloorRatio, 0.35, 1);

  if (entity.entity_type === "factory") {
    return {
      variableShare: Number((0.62 * opShare).toFixed(4)),
      energyShare: Number((0.14 * opShare).toFixed(4)),
      contractShare: Number((0.28 * opShare).toFixed(4)),
      rawMaterialShare: Number((0.42 * opShare).toFixed(4)),
    };
  }

  if (entity.entity_type === "big_bag") {
    return {
      variableShare: Number((0.72 * opShare).toFixed(4)),
      energyShare: Number((0.07 * opShare).toFixed(4)),
      contractShare: Number((0.52 * opShare).toFixed(4)),
      rawMaterialShare: Number((0.28 * opShare).toFixed(4)),
    };
  }

  return {
    variableShare: Number((0.38 * opShare).toFixed(4)),
    energyShare: Number((0.05 * opShare).toFixed(4)),
    contractShare: Number((0.58 * opShare).toFixed(4)),
    rawMaterialShare: Number((0.15 * opShare).toFixed(4)),
  };
}

export class StatisticalForecastProvider implements ForecastProvider {
  public readonly name = "Statistical Engine TS v1 (Holt-Seasonal + Quantis P10-P90)";

  public generateSemesterSuggestion(params: {
    entity: EntityRecord;
    targetYear: number;
    targetSemester: 1 | 2;
    allBudgets: MonthlyBudgetRecord[];
    allAllocations: LineAllocationRecord[];
  }): SemesterSuggestionOutput {
    const { entity, targetYear, targetSemester, allBudgets, allAllocations } = params;
    const months = getSemesterMonths(targetSemester);
    const targetStartYm = ymIndex(targetYear, months[0]);

    const existingTarget = allBudgets.filter(
      (b) => b.entity_id === entity.id && b.year === targetYear && months.includes(b.month)
    );
    const isUninitializedSemester =
      existingTarget.length === 0 ||
      existingTarget.every((r) => r.total_expense === 0 && r.volume_kg === 0 && r.units_produced === 0);

    const entityHistory = allBudgets
      .filter(
        (b) =>
          b.entity_id === entity.id &&
          ymIndex(b.year, b.month) < targetStartYm &&
          (b.total_expense > 0 || b.volume_kg > 0 || b.units_produced > 0)
      )
      .sort((a, b) => ymIndex(a.year, a.month) - ymIndex(b.year, b.month));

    const realizedHistory = entityHistory.filter(
      (b) => b.entry_kind === "realized" || b.entry_kind === "projected"
    );
    const primaryHistory = realizedHistory.length >= 6 ? realizedHistory : entityHistory;

    const sourceEntityId = entity.volume_source_entity_id;
    const sourceHistory = sourceEntityId
      ? allBudgets
          .filter(
            (b) =>
              b.entity_id === sourceEntityId &&
              ymIndex(b.year, b.month) < targetStartYm &&
              b.volume_kg > 0
          )
          .sort((a, b) => ymIndex(a.year, a.month) - ymIndex(b.year, b.month))
      : [];

    const trendPct = computeDampedTrend(primaryHistory);
    const expenseMultiplier = 1 + trendPct;
    const volumeTrendPct = clamp(trendPct * 0.4, -0.1, 0.12);
    const volumeMultiplier = 1 + volumeTrendPct;

    // Fallback consolidado semestral caso mês equivalente não tenha abertura mensal
    const eqAllocations = allAllocations.filter(
      (a) =>
        a.entity_id === entity.id &&
        a.year === targetYear - 1 &&
        a.semester === targetSemester
    );
    const eqAllocMonthlyVol =
      eqAllocations.length > 0
        ? eqAllocations.reduce((s, a) => s + a.volume_kg, 0) / 6
        : 0;
    const eqAllocMonthlyExp =
      eqAllocations.length > 0
        ? eqAllocations.reduce((s, a) => s + a.total_expense, 0) / 6
        : 0;
    const eqAllocMonthlyUnits =
      eqAllocations.length > 0
        ? eqAllocations.reduce((s, a) => s + a.units_produced, 0) / 6
        : 0;

    const recentVolAvg = weightedRecentAverage(entityHistory.map((r) => r.volume_kg));
    const recentExpAvg = weightedRecentAverage(entityHistory.map((r) => r.total_expense));
    const recentUnitsAvg = weightedRecentAverage(entityHistory.map((r) => r.units_produced));
    const recentIndAvg = weightedRecentAverage(entityHistory.map((r) => r.industrialization_cost));
    const recentEmpAvg = weightedRecentAverage(
      entityHistory.map((r) => r.employee_cost ?? 0).filter((v) => v > 0)
    );

    // Contas fixas (depreciação e aluguel) herdam o patamar mensal recente
    const lastDep =
      [...entityHistory].reverse().find((r) => r.depreciation_expense > 0)?.depreciation_expense ?? 0;
    const lastRent =
      [...entityHistory].reverse().find((r) => r.rent_expense > 0)?.rent_expense ?? 0;
    const medianInv = computeMedian(
      entityHistory.map((r) => r.investment_expense).filter((v) => v > 0)
    );
    const medianImp = computeMedian(
      entityHistory.map((r) => r.improvement_expense).filter((v) => v > 0)
    );

    const suggestedRows: MonthlyBudgetRecord[] = months.map((month) => {
      const eqRow =
        entityHistory.find((r) => r.year === targetYear - 1 && r.month === month) ??
        entityHistory.find((r) => r.year === targetYear - 2 && r.month === month);

      // Se o mês equivalente histórico teve despesa mas produção nula (anulada), mantém volume 0
      const baseVol =
        entity.volume_source_entity_id || entity.tracks_employee_cost
          ? 0
          : eqRow
            ? eqRow.volume_kg
            : eqAllocMonthlyVol > 0
              ? eqAllocMonthlyVol
              : recentVolAvg;

      const baseExp =
        eqRow && eqRow.total_expense > 0
          ? eqRow.total_expense
          : eqAllocMonthlyExp > 0
            ? eqAllocMonthlyExp
            : recentExpAvg;

      const baseUnits = entity.tracks_units
        ? eqRow && eqRow.units_produced > 0
          ? eqRow.units_produced
          : eqAllocMonthlyUnits > 0
            ? eqAllocMonthlyUnits
            : recentUnitsAvg
        : 0;

      const baseInd = entity.tracks_industrialization
        ? eqRow && eqRow.industrialization_cost > 0
          ? eqRow.industrialization_cost
          : recentIndAvg
        : 0;

      const baseEmp = entity.tracks_employee_cost
        ? eqRow && (eqRow.employee_cost ?? 0) > 0
          ? (eqRow.employee_cost ?? 0)
          : recentEmpAvg
        : 0;

      return {
        entity_id: entity.id,
        year: targetYear,
        month,
        entry_kind: "budgeted",
        volume_kg:
          entity.volume_source_entity_id || entity.tracks_employee_cost
            ? 0
            : round2(baseVol * volumeMultiplier),
        total_expense: round2(baseExp * expenseMultiplier),
        depreciation_expense: round2(eqRow?.depreciation_expense || lastDep),
        rent_expense: entity.tracks_rent ? round2(eqRow?.rent_expense || lastRent) : 0,
        investment_expense: entity.tracks_investment ? round2(medianInv) : 0,
        improvement_expense: entity.tracks_investment ? round2(medianImp) : 0,
        units_produced: entity.tracks_units ? Math.round(baseUnits * volumeMultiplier) : 0,
        industrialization_cost: entity.tracks_industrialization
          ? round2(baseInd * expenseMultiplier)
          : 0,
        employee_cost: entity.tracks_employee_cost ? round2(baseEmp * expenseMultiplier) : 0,
        notes: null,
      };
    });

    let suggestedAllocations: LineAllocationRecord[] = [];
    if (entity.product_line === "bb_misto") {
      const priorAllocs = allAllocations.filter(
        (a) =>
          a.entity_id === entity.id &&
          (a.year < targetYear || (a.year === targetYear && a.semester < targetSemester))
      );
      const fertAllocs = priorAllocs.filter((a) => a.product_line === "bb_fertilizante");
      const espAllocs = priorAllocs.filter((a) => a.product_line === "bb_especial");

      const fertExpSum = fertAllocs.reduce((s, a) => s + a.total_expense, 0);
      const espExpSum = espAllocs.reduce((s, a) => s + a.total_expense, 0);
      const totalPriorExp = fertExpSum + espExpSum;
      const fertShare = totalPriorExp > 0 ? clamp(fertExpSum / totalPriorExp, 0.05, 0.95) : 0.5;
      const espShare = 1 - fertShare;

      const semVol = suggestedRows.reduce((s, r) => s + r.volume_kg, 0);
      const semExp = suggestedRows.reduce((s, r) => s + r.total_expense, 0);
      const semUnits = suggestedRows.reduce((s, r) => s + r.units_produced, 0);

      suggestedAllocations = [
        {
          entity_id: entity.id,
          year: targetYear,
          semester: targetSemester,
          product_line: "bb_fertilizante",
          entry_kind: "budgeted",
          volume_kg: round2(semVol * fertShare),
          total_expense: round2(semExp * fertShare),
          units_produced: Math.round(semUnits * fertShare),
        },
        {
          entity_id: entity.id,
          year: targetYear,
          semester: targetSemester,
          product_line: "bb_especial",
          entry_kind: "budgeted",
          volume_kg: round2(semVol * espShare),
          total_expense: round2(semExp * espShare),
          units_produced: Math.round(semUnits * espShare),
        },
      ];
    }

    const monthsUsed = Math.max(entityHistory.length, sourceHistory.length);
    const basisDescription =
      monthsUsed > 0
        ? `Projeção calculada sobre ${monthsUsed} meses históricos de ${entity.name} (âncora sazonal equivalente + tendência amortecida de ${(trendPct * 100).toFixed(1).replace(".", ",")}%).`
        : `Sem histórico anterior suficiente para ${entity.name}; preencha manualmente o primeiro semestre base.`;

    return {
      isUninitializedSemester,
      suggestedRows,
      suggestedAllocations,
      suggestionMeta: {
        providerName: this.name,
        historicalMonthsUsed: monthsUsed,
        trendPct,
        basisDescription,
      },
    };
  }
}

export const defaultForecastProvider: ForecastProvider = new StatisticalForecastProvider();

export function buildDashboardForecasting(params: {
  entities: EntityRecord[];
  scopedEntities: EntityRecord[];
  entityRows: EntityComparisonRow[];
  budgets: MonthlyBudgetRecord[];
  allocations: LineAllocationRecord[];
  rawBudgets?: MonthlyBudgetRecord[];
  targetYear: number;
  targetSemester: PeriodScope;
  costBasis: CostBasis;
}): ForecastOverview {
  const {
    entities,
    scopedEntities,
    entityRows,
    budgets,
    allocations,
    rawBudgets,
    targetYear,
    targetSemester,
    costBasis,
  } = params;

  const observedBudgets = rawBudgets ?? budgets;
  const months =
    targetSemester === 0
      ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
      : getSemesterMonths(targetSemester);
  const targetStartYm = ymIndex(targetYear, months[0]);
  const periodLabel =
    targetSemester === 0 ? `Ano ${targetYear}` : getSemesterLabel(targetYear, targetSemester);

  const rawLookup = new Map<string, MonthlyBudgetRecord>();
  for (const b of observedBudgets) {
    rawLookup.set(`${b.entity_id}:${b.year}:${b.month}`, b);
  }

  const resolveRawVol = (ent: EntityRecord, y: number, m: number): number => {
    const own = rawLookup.get(`${ent.id}:${y}:${m}`);
    if (!ent.volume_source_entity_id) return own?.volume_kg ?? 0;
    const src = rawLookup.get(`${ent.volume_source_entity_id}:${y}:${m}`);
    return src?.volume_kg ?? own?.volume_kg ?? 0;
  };

  const pickRowExpense = (row: MonthlyBudgetRecord) =>
    costBasis === "excl_depreciation"
      ? Math.max(0, row.total_expense - row.depreciation_expense)
      : row.total_expense;

  const generatePeriodSuggestedRows = (ent: EntityRecord): {
    rows: MonthlyBudgetRecord[];
    trendPct: number;
  } => {
    if (targetSemester === 0) {
      const s1 = defaultForecastProvider.generateSemesterSuggestion({
        entity: ent,
        targetYear,
        targetSemester: 1,
        allBudgets: observedBudgets,
        allAllocations: allocations,
      });
      const s2 = defaultForecastProvider.generateSemesterSuggestion({
        entity: ent,
        targetYear,
        targetSemester: 2,
        allBudgets: [...observedBudgets, ...s1.suggestedRows],
        allAllocations: allocations,
      });
      return {
        rows: [...s1.suggestedRows, ...s2.suggestedRows],
        trendPct: s2.suggestionMeta.trendPct,
      };
    }

    const single = defaultForecastProvider.generateSemesterSuggestion({
      entity: ent,
      targetYear,
      targetSemester,
      allBudgets: observedBudgets,
      allAllocations: allocations,
    });
    return {
      rows: single.suggestedRows,
      trendPct: single.suggestionMeta.trendPct,
    };
  };

  const entityProfiles: EntityForecastProfile[] = [];
  const deviationAlerts: DeviationAlert[] = [];

  for (const entity of entities) {
    const compRow = entityRows.find((r) => r.entityId === entity.id);
    if (!compRow) continue;

    const generated = generatePeriodSuggestedRows(entity);

    // Histórico anterior estrito para cálculo de dispersão P10-P90
    const priorRows = observedBudgets.filter(
      (b) =>
        b.entity_id === entity.id &&
        ymIndex(b.year, b.month) < targetStartYm &&
        (b.total_expense > 0 || b.volume_kg > 0)
    );

    const priorExpenses = priorRows.map((r) => pickRowExpense(r)).filter((v) => v > 0);
    const priorVolumes = priorRows
      .map((r) => resolveRawVol(entity, r.year, r.month))
      .filter((v) => v > 0);
    const priorCostsPerKg = priorRows
      .map((r) => safeDivide(pickRowExpense(r), resolveRawVol(entity, r.year, r.month)))
      .filter((v): v is number => v !== null && v > 0);

    // Volume projetado para entidades com volume herdado (ex.: Logística <- Fábrica 02)
    let sourceSuggestionRows: MonthlyBudgetRecord[] | null = null;
    if (entity.volume_source_entity_id) {
      const srcEntity = entities.find((e) => e.id === entity.volume_source_entity_id);
      if (srcEntity) {
        sourceSuggestionRows = generatePeriodSuggestedRows(srcEntity).rows;
      }
    }

    const expectedMonthly = months.map((m, idx) => {
      const sRow = generated.rows[idx];
      const exp = sRow ? pickRowExpense(sRow) : 0;
      const vol = sourceSuggestionRows
        ? sourceSuggestionRows[idx]?.volume_kg ?? 0
        : sRow?.volume_kg ?? 0;
      const units = sRow?.units_produced ?? 0;
      return { month: m, exp, vol, units, dep: sRow?.depreciation_expense ?? 0 };
    });

    let expectedTotalExp = expectedMonthly.reduce((s, r) => s + r.exp, 0);
    let expectedTotalVol = expectedMonthly.reduce((s, r) => s + r.vol, 0);

    if (expectedTotalExp <= 0 && compRow.equivalent.monthsCount > 0) {
      expectedTotalExp =
        costBasis === "excl_depreciation"
          ? compRow.equivalent.expenseExclDep
          : compRow.equivalent.totalExpense;
    }
    if (expectedTotalVol <= 0 && compRow.equivalent.volumeKg > 0) {
      expectedTotalVol = compRow.equivalent.volumeKg;
    }

    const expectedCostPerKg = safeDivide(expectedTotalExp, expectedTotalVol) ?? 0;

    const expCv = computeRelativeCv(priorExpenses);
    const volCv = computeRelativeCv(priorVolumes);
    const costCv = computeRelativeCv(priorCostsPerKg);
    const sampleN = Math.max(priorRows.length, compRow.equivalent.monthsCount > 0 ? 6 : 0);
    const hasHistoryBaseline = expectedTotalExp > 0 && sampleN >= 6;

    const bands = {
      costPerKg: buildBand(expectedCostPerKg, costCv, sampleN),
      volumeKg: buildBand(expectedTotalVol, volCv, sampleN),
      totalExpense: buildBand(expectedTotalExp, expCv, sampleN),
    };

    let realizedMonthsCount = 0;
    let budgetedMonthsCount = 0;
    let realizedExpSum = 0;
    let expectedExpForRealizedMonths = 0;

    const rawMonthEntries = months.map((m, idx) => {
      const dbRow = rawLookup.get(`${entity.id}:${targetYear}:${m}`);
      const hasValue = Boolean(
        dbRow && (dbRow.total_expense > 0 || resolveRawVol(entity, targetYear, m) > 0)
      );
      const isRealized = Boolean(dbRow && dbRow.entry_kind === "realized" && hasValue);
      const isSavedProjected = Boolean(dbRow && dbRow.entry_kind === "projected" && hasValue);
      const isBudgeted = Boolean(
        dbRow &&
          ((dbRow.entry_kind === "budgeted" && hasValue) ||
            (dbRow.budgeted_reference_expense ?? 0) > 0)
      );
      if (isRealized) {
        realizedMonthsCount += 1;
        realizedExpSum += dbRow ? pickRowExpense(dbRow) : 0;
        expectedExpForRealizedMonths += expectedMonthly[idx].exp;
      } else if (isBudgeted) {
        budgetedMonthsCount += 1;
      }
      return {
        month: m,
        dbRow,
        hasValue,
        isRealized,
        isSavedProjected,
        isBudgeted,
        expected: expectedMonthly[idx],
      };
    });

    const runRateRatio =
      realizedMonthsCount > 0 && expectedExpForRealizedMonths > 0
        ? clamp(1 + (realizedExpSum / expectedExpForRealizedMonths - 1) * 0.65, 0.75, 1.35)
        : 1;

    const monthlyForecast: MonthForecastPoint[] = rawMonthEntries.map((item) => {
      const projExp =
        item.isRealized || item.isSavedProjected
          ? item.dbRow
            ? pickRowExpense(item.dbRow)
            : 0
          : round2(item.expected.exp * runRateRatio);
      const projVol =
        item.isRealized || item.isSavedProjected
          ? resolveRawVol(entity, targetYear, item.month)
          : round2(item.expected.vol);

      // Quando o mês possui budgeted_reference_expense (ex.: Orçado 2026 salvo), usa como referência orçada
      const hasRefBudget = Boolean(item.dbRow && (item.dbRow.budgeted_reference_expense ?? 0) > 0);
      const refBudgetExp =
        hasRefBudget && item.dbRow
          ? costBasis === "excl_depreciation"
            ? Math.max(0, (item.dbRow.budgeted_reference_expense ?? 0) - item.dbRow.depreciation_expense)
            : item.dbRow.budgeted_reference_expense ?? 0
          : null;

      const actualExp =
        refBudgetExp !== null
          ? refBudgetExp
          : item.dbRow && !item.isSavedProjected
            ? pickRowExpense(item.dbRow)
            : projExp;
      const actualVol = item.hasValue ? resolveRawVol(entity, targetYear, item.month) : projVol;

      return {
        month: item.month,
        label: `${getMonthShort(item.month)}/${String(targetYear).slice(-2)}`,
        status: item.isRealized ? "realized" : "projected",
        hasBudgetedReference: item.isBudgeted,
        actualOrBudgetedExpense: actualExp,
        projectedExpense: projExp,
        actualOrBudgetedVolumeKg: actualVol,
        projectedVolumeKg: projVol,
        actualOrBudgetedCostPerKg: safeDivide(actualExp, actualVol),
        projectedCostPerKg: safeDivide(projExp, projVol),
      };
    });

    const projTotalExp = monthlyForecast.reduce((s, m) => s + m.projectedExpense, 0);
    const projTotalVol = monthlyForecast.reduce((s, m) => s + m.projectedVolumeKg, 0);
    const projUnits = months.reduce((s, _, idx) => {
      const entry = rawMonthEntries[idx];
      if (entry.isRealized && entry.dbRow) return s + entry.dbRow.units_produced;
      return s + expectedMonthly[idx].units;
    }, 0);

    const refSemExpense =
      costBasis === "excl_depreciation"
        ? compRow.current.expenseExclDep
        : compRow.current.totalExpense;
    const budgetReference = refSemExpense > 0 ? refSemExpense : expectedTotalExp;
    const overrunExp = projTotalExp - budgetReference;
    const overrunPct = budgetReference > 0 ? overrunExp / budgetReference : null;

    const fixedAmt =
      costBasis === "excl_depreciation"
        ? compRow.current.rentExpense
        : compRow.current.depreciationExpense + compRow.current.rentExpense;
    const baseDenom = Math.max(refSemExpense, expectedTotalExp, 1);
    const fixedRatio = clamp(fixedAmt / baseDenom, 0, 0.55);

    const profile: EntityForecastProfile = {
      entityId: entity.id,
      entityName: entity.name,
      entityType: entity.entity_type,
      productLine: entity.product_line,
      tracksUnits: entity.tracks_units,
      volumeSourceEntityId: entity.volume_source_entity_id,
      hasHistoryBaseline,
      realizedMonthsCount,
      budgetedMonthsCount,
      historicalMonthsUsed: sampleN,
      trendPct: generated.trendPct,
      bands,
      currentReference: {
        volumeKg: compRow.current.volumeKg > 0 ? compRow.current.volumeKg : expectedTotalVol,
        expense: refSemExpense > 0 ? refSemExpense : expectedTotalExp,
        unitsProduced:
          compRow.current.unitsProduced > 0
            ? compRow.current.unitsProduced
            : expectedMonthly.reduce((s, m) => s + m.units, 0),
        costPerKg:
          costBasis === "excl_depreciation"
            ? compRow.current.costPerKgExclDep
            : compRow.current.costPerKg,
      },
      projectedClosing: {
        volumeKg: round2(projTotalVol),
        totalExpense: round2(projTotalExp),
        unitsProduced: Math.round(projUnits),
        costPerKg: safeDivide(projTotalExp, projTotalVol),
        costPerUnit: entity.tracks_units ? safeDivide(projTotalExp, projUnits) : null,
        overrunVsBudgetExpense: round2(Math.abs(overrunExp)) * Math.sign(overrunExp),
        overrunVsBudgetPct: overrunPct,
      },
      covariateWeights: getDefaultCovariateWeights(entity, fixedRatio),
      monthlyForecast,
    };

    entityProfiles.push(profile);

    // Geração de alertas P10–P90 apenas para lançamentos reais/orçados salvos (não auto-projeção)
    const isScoped = scopedEntities.some((se) => se.id === entity.id);
    if (
      hasHistoryBaseline &&
      compRow.current.monthsCount > 0 &&
      !compRow.current.isProjected &&
      isScoped
    ) {
      const currCostKg =
        costBasis === "excl_depreciation"
          ? compRow.current.costPerKgExclDep
          : compRow.current.costPerKg;
      const currExpense = refSemExpense;
      const currVolume = compRow.current.volumeKg;

      if (currCostKg !== null && bands.costPerKg.p50 > 0) {
        if (currCostKg > bands.costPerKg.p90) {
          deviationAlerts.push({
            id: `${entity.id}:costPerKg`,
            entityId: entity.id,
            entityName: entity.name,
            metric: "costPerKg",
            metricLabel: costBasis === "excl_depreciation" ? "R$/kg (S/ Dep.)" : "R$/kg",
            actual: currCostKg,
            band: bands.costPerKg,
            direction: "above_p90",
            severity: "high",
            deltaFromTrendPct: (currCostKg - bands.costPerKg.p50) / bands.costPerKg.p50,
          });
        } else if (currCostKg < bands.costPerKg.p10) {
          deviationAlerts.push({
            id: `${entity.id}:costPerKg`,
            entityId: entity.id,
            entityName: entity.name,
            metric: "costPerKg",
            metricLabel: costBasis === "excl_depreciation" ? "R$/kg (S/ Dep.)" : "R$/kg",
            actual: currCostKg,
            band: bands.costPerKg,
            direction: "below_p10",
            severity: "moderate",
            deltaFromTrendPct: (currCostKg - bands.costPerKg.p50) / bands.costPerKg.p50,
          });
        }
      }

      if (currExpense > 0 && bands.totalExpense.p50 > 0) {
        if (currExpense > bands.totalExpense.p90) {
          deviationAlerts.push({
            id: `${entity.id}:totalExpense`,
            entityId: entity.id,
            entityName: entity.name,
            metric: "totalExpense",
            metricLabel: costBasis === "excl_depreciation" ? "Gasto S/ Deprec." : "Gasto Total",
            actual: currExpense,
            band: bands.totalExpense,
            direction: "above_p90",
            severity: "high",
            deltaFromTrendPct: (currExpense - bands.totalExpense.p50) / bands.totalExpense.p50,
          });
        } else if (currExpense < bands.totalExpense.p10) {
          deviationAlerts.push({
            id: `${entity.id}:totalExpense`,
            entityId: entity.id,
            entityName: entity.name,
            metric: "totalExpense",
            metricLabel: costBasis === "excl_depreciation" ? "Gasto S/ Deprec." : "Gasto Total",
            actual: currExpense,
            band: bands.totalExpense,
            direction: "below_p10",
            severity: "moderate",
            deltaFromTrendPct: (currExpense - bands.totalExpense.p50) / bands.totalExpense.p50,
          });
        }
      }

      // Evita alerta duplicado de volume para entidades de apoio que apenas herdam volume da fábrica
      if (!entity.volume_source_entity_id && currVolume > 0 && bands.volumeKg.p50 > 0) {
        if (currVolume > bands.volumeKg.p90) {
          deviationAlerts.push({
            id: `${entity.id}:volumeKg`,
            entityId: entity.id,
            entityName: entity.name,
            metric: "volumeKg",
            metricLabel: "Volume",
            actual: currVolume,
            band: bands.volumeKg,
            direction: "above_p90",
            severity: "moderate",
            deltaFromTrendPct: (currVolume - bands.volumeKg.p50) / bands.volumeKg.p50,
          });
        } else if (currVolume < bands.volumeKg.p10) {
          deviationAlerts.push({
            id: `${entity.id}:volumeKg`,
            entityId: entity.id,
            entityName: entity.name,
            metric: "volumeKg",
            metricLabel: "Volume",
            actual: currVolume,
            band: bands.volumeKg,
            direction: "below_p10",
            severity: "high",
            deltaFromTrendPct: (currVolume - bands.volumeKg.p50) / bands.volumeKg.p50,
          });
        }
      }
    }
  }

  deviationAlerts.sort((a, b) => {
    if (a.severity !== b.severity) return a.severity === "high" ? -1 : 1;
    return Math.abs(b.deltaFromTrendPct) - Math.abs(a.deltaFromTrendPct);
  });

  const scopedProfiles = entityProfiles.filter((p) =>
    scopedEntities.some((se) => se.id === p.entityId)
  );

  const closingProjection = computeScopedClosingSummary(
    scopedProfiles,
    targetYear,
    targetSemester,
    null
  );

  return {
    providerName: defaultForecastProvider.name,
    disclaimer: FORECAST_DISCLAIMER,
    targetLabel: periodLabel,
    closingProjection,
    entityProfiles,
    deviationAlerts,
  };
}

/**
 * Consolida a projeção de fechamento do período (semestral 6m ou anual 12m) para o escopo selecionado.
 */
export function computeScopedClosingSummary(
  scopedProfiles: EntityForecastProfile[],
  targetYear: number,
  targetSemester: PeriodScope,
  simulatedRealizedCutoff: number | null
): SemesterClosingSummary {
  const months =
    targetSemester === 0
      ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
      : getSemesterMonths(targetSemester);
  const sharedSingleVolumeSource =
    scopedProfiles.length > 1 &&
    new Set(scopedProfiles.map((p) => p.volumeSourceEntityId || p.entityId)).size === 1;

  const monthlyBreakdown: MonthForecastPoint[] = months.map((month, slotIdx) => {
    let actualExp = 0;
    let projExp = 0;
    let actualVol = 0;
    let projVol = 0;
    let anyRealized = false;
    let anyBudgeted = false;

    scopedProfiles.forEach((profile, pIdx) => {
      const mPoint = profile.monthlyForecast[slotIdx];
      if (!mPoint) return;

      const isSlotRealized =
        simulatedRealizedCutoff !== null
          ? slotIdx < simulatedRealizedCutoff
          : mPoint.status === "realized";

      if (isSlotRealized) anyRealized = true;
      if (mPoint.hasBudgetedReference) anyBudgeted = true;

      // Quando simulando corte k na UI, recalcula o run-rate dos primeiros k meses
      let effectiveProjExp = mPoint.projectedExpense;
      let effectiveProjVol = mPoint.projectedVolumeKg;

      if (simulatedRealizedCutoff !== null) {
        if (isSlotRealized) {
          effectiveProjExp = mPoint.actualOrBudgetedExpense;
          effectiveProjVol = mPoint.actualOrBudgetedVolumeKg;
        } else {
          const obsSum = profile.monthlyForecast
            .slice(0, simulatedRealizedCutoff)
            .reduce((s, x) => s + x.actualOrBudgetedExpense, 0);
          const expSum = profile.monthlyForecast
            .slice(0, simulatedRealizedCutoff)
            .reduce((s, x) => s + x.projectedExpense, 0);
          const simRatio =
            obsSum > 0 && expSum > 0
              ? clamp(1 + (obsSum / expSum - 1) * 0.65, 0.75, 1.35)
              : 1;
          effectiveProjExp = round2(mPoint.projectedExpense * simRatio);
          effectiveProjVol = mPoint.projectedVolumeKg;
        }
      }

      actualExp += mPoint.actualOrBudgetedExpense;
      projExp += effectiveProjExp;

      if (!sharedSingleVolumeSource || pIdx === 0) {
        actualVol += mPoint.actualOrBudgetedVolumeKg;
        projVol += effectiveProjVol;
      }
    });

    const isMonthRealized =
      simulatedRealizedCutoff !== null ? slotIdx < simulatedRealizedCutoff : anyRealized;

    return {
      month,
      label: `${getMonthShort(month)}/${String(targetYear).slice(-2)}`,
      status: isMonthRealized ? "realized" : "projected",
      hasBudgetedReference: anyBudgeted,
      actualOrBudgetedExpense: round2(actualExp),
      projectedExpense: round2(projExp),
      actualOrBudgetedVolumeKg: round2(actualVol),
      projectedVolumeKg: round2(projVol),
      actualOrBudgetedCostPerKg: safeDivide(actualExp, actualVol),
      projectedCostPerKg: safeDivide(projExp, projVol),
    };
  });

  const realizedMonthsCount = monthlyBreakdown.filter((m) => m.status === "realized").length;
  const remainingMonthsCount = months.length - realizedMonthsCount;

  const realizedExpenseSoFar = monthlyBreakdown
    .filter((m) => m.status === "realized")
    .reduce((s, m) => s + m.actualOrBudgetedExpense, 0);
  const projectedRemainingExpense = monthlyBreakdown
    .filter((m) => m.status === "projected")
    .reduce((s, m) => s + m.projectedExpense, 0);

  const projectedTotalExpense = round2(realizedExpenseSoFar + projectedRemainingExpense);
  const budgetedTotalExpense = round2(
    monthlyBreakdown.reduce((s, m) => s + m.actualOrBudgetedExpense, 0)
  );

  const projectedTotalVolumeKg = round2(
    monthlyBreakdown.reduce(
      (s, m) => s + (m.status === "realized" ? m.actualOrBudgetedVolumeKg : m.projectedVolumeKg),
      0
    )
  );
  const budgetedTotalVolumeKg = round2(
    monthlyBreakdown.reduce((s, m) => s + m.actualOrBudgetedVolumeKg, 0)
  );

  const referenceExpense = budgetedTotalExpense > 0 ? budgetedTotalExpense : projectedTotalExpense;
  const overrun = projectedTotalExpense - referenceExpense;

  return {
    realizedMonthsCount,
    remainingMonthsCount,
    realizedExpenseSoFar: round2(realizedExpenseSoFar),
    projectedRemainingExpense: round2(projectedRemainingExpense),
    projectedTotalExpense,
    budgetedTotalExpense,
    projectedOverrunExpense: round2(Math.abs(overrun)) * Math.sign(overrun),
    projectedOverrunPct: referenceExpense > 0 ? overrun / referenceExpense : null,
    projectedTotalVolumeKg,
    projectedCostPerKg: safeDivide(projectedTotalExpense, projectedTotalVolumeKg),
    budgetedCostPerKg: safeDivide(budgetedTotalExpense, budgetedTotalVolumeKg),
    monthlyBreakdown,
  };
}

/**
 * Simulador interativo de covariáveis externas (Volume, Energia, Reajustes Contratuais e Insumos).
 * Aplica elasticidade custo-volume (diluição de custo fixo) e pesos estruturais por tipo industrial.
 */
export function simulateScenarioWithCovariates(
  scopedProfiles: EntityForecastProfile[],
  input: ScenarioSimulationInput
): ScenarioSimulationResult {
  const volDelta = clamp(input.volumeChangePct / 100, -0.5, 1.0);
  const energyDelta = clamp(input.energyChangePct / 100, -0.5, 1.0);
  const contractDelta = clamp(input.contractChangePct / 100, -0.5, 1.0);
  const rawMaterialDelta = clamp(input.rawMaterialChangePct / 100, -0.5, 1.0);

  const sharedSingleVolumeSource =
    scopedProfiles.length > 1 &&
    new Set(scopedProfiles.map((p) => p.volumeSourceEntityId || p.entityId)).size === 1;

  const entityBreakdowns = scopedProfiles.map((profile) => {
    const baseExpense = profile.currentReference.expense;
    const baseVolumeKg = profile.currentReference.volumeKg;
    const baseUnits = profile.currentReference.unitsProduced;
    const w = profile.covariateWeights;

    const projectedVolumeKg = round2(baseVolumeKg * (1 + volDelta));
    const projectedUnits = profile.tracksUnits ? Math.round(baseUnits * (1 + volDelta)) : 0;

    // Efeito elástico de volume apenas sobre a parcela variável + choque inflacionário das covariáveis
    const volumeAdjustedBase = baseExpense * (1 + w.variableShare * volDelta);
    const covariateShockRatio =
      w.energyShare * energyDelta +
      w.contractShare * contractDelta +
      w.rawMaterialShare * rawMaterialDelta;
    const projectedExpense = round2(
      Math.max(0, volumeAdjustedBase + baseExpense * (1 + 0.5 * volDelta * w.variableShare) * covariateShockRatio)
    );

    const baseCostPerKg = safeDivide(baseExpense, baseVolumeKg);
    const projectedCostPerKg = safeDivide(projectedExpense, projectedVolumeKg);
    const deltaExpense = projectedExpense - baseExpense;

    return {
      entityId: profile.entityId,
      entityName: profile.entityName,
      tracksUnits: profile.tracksUnits,
      baseExpense: round2(baseExpense),
      projectedExpense,
      deltaExpense: round2(Math.abs(deltaExpense)) * Math.sign(deltaExpense),
      deltaExpensePct: baseExpense > 0 ? deltaExpense / baseExpense : null,
      baseVolumeKg: round2(baseVolumeKg),
      projectedVolumeKg,
      baseUnits,
      projectedUnits,
      baseCostPerKg,
      projectedCostPerKg,
      deltaCostPerKgPct:
        baseCostPerKg && projectedCostPerKg
          ? (projectedCostPerKg - baseCostPerKg) / baseCostPerKg
          : null,
      projectedCostPerUnit: profile.tracksUnits ? safeDivide(projectedExpense, projectedUnits) : null,
    };
  });

  const baseTotalExpense = round2(entityBreakdowns.reduce((s, e) => s + e.baseExpense, 0));
  const projectedTotalExpense = round2(entityBreakdowns.reduce((s, e) => s + e.projectedExpense, 0));

  const baseTotalVolumeKg = round2(
    sharedSingleVolumeSource
      ? entityBreakdowns[0]?.baseVolumeKg ?? 0
      : entityBreakdowns.reduce((s, e) => s + e.baseVolumeKg, 0)
  );
  const projectedTotalVolumeKg = round2(
    sharedSingleVolumeSource
      ? entityBreakdowns[0]?.projectedVolumeKg ?? 0
      : entityBreakdowns.reduce((s, e) => s + e.projectedVolumeKg, 0)
  );

  const unitEntities = entityBreakdowns.filter((e) => e.tracksUnits);
  const baseUnitExp = unitEntities.reduce((s, e) => s + e.baseExpense, 0);
  const projUnitExp = unitEntities.reduce((s, e) => s + e.projectedExpense, 0);
  const baseUnitsTotal = unitEntities.reduce((s, e) => s + e.baseUnits, 0);
  const projUnitsTotal = unitEntities.reduce((s, e) => s + e.projectedUnits, 0);

  const baseCostPerKg = safeDivide(baseTotalExpense, baseTotalVolumeKg);
  const projectedCostPerKg = safeDivide(projectedTotalExpense, projectedTotalVolumeKg);
  const baseCostPerUnit = safeDivide(baseUnitExp, baseUnitsTotal);
  const projectedCostPerUnit = safeDivide(projUnitExp, projUnitsTotal);

  const deltaExpense = projectedTotalExpense - baseTotalExpense;

  return {
    baseTotalExpense,
    projectedTotalExpense,
    deltaExpense: round2(Math.abs(deltaExpense)) * Math.sign(deltaExpense),
    deltaExpensePct: baseTotalExpense > 0 ? deltaExpense / baseTotalExpense : null,
    baseTotalVolumeKg,
    projectedTotalVolumeKg,
    deltaVolumePct:
      baseTotalVolumeKg > 0 ? (projectedTotalVolumeKg - baseTotalVolumeKg) / baseTotalVolumeKg : null,
    baseCostPerKg,
    projectedCostPerKg,
    deltaCostPerKgPct:
      baseCostPerKg && projectedCostPerKg
        ? (projectedCostPerKg - baseCostPerKg) / baseCostPerKg
        : null,
    baseCostPerUnit,
    projectedCostPerUnit,
    deltaCostPerUnitPct:
      baseCostPerUnit && projectedCostPerUnit
        ? (projectedCostPerUnit - baseCostPerUnit) / baseCostPerUnit
        : null,
    entities: entityBreakdowns,
  };
}
