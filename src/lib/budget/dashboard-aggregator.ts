import {
  CostBasis,
  DashboardPeriodOption,
  DashboardResponse,
  EntityComparisonRow,
  EntityRecord,
  LineAllocationRecord,
  MonthlyBudgetRecord,
  MonthlyPairedPoint,
  ProductLineSummary,
  SemesterSummary,
} from "@/types/budget";
import {
  aggregateSemesterMetrics,
  classifyDelta,
  computeDeltaPct,
  computeMonthMetrics,
  createEmptySemesterSummary,
  getEquivalentBaseline,
  getPreviousBaseline,
  getSemesterMonths,
  safeDivide,
} from "@/lib/budget/calculations";
import { getMonthShort, getSemesterLabel } from "@/lib/formatters";
import { buildDashboardForecasting } from "@/lib/budget/forecasting";

interface BuildDashboardParams {
  entities: EntityRecord[];
  budgets: MonthlyBudgetRecord[];
  allocations: LineAllocationRecord[];
  targetYear: number;
  targetSemester: 1 | 2;
  entityFilter?: string;
  costBasis?: CostBasis;
}

function buildBudgetLookup(budgets: MonthlyBudgetRecord[]): Map<string, MonthlyBudgetRecord> {
  const map = new Map<string, MonthlyBudgetRecord>();
  for (const row of budgets) {
    map.set(`${row.entity_id}:${row.year}:${row.month}`, row);
  }
  return map;
}

function resolveEntityVolumeForMonth(
  entity: EntityRecord,
  year: number,
  month: number,
  lookup: Map<string, MonthlyBudgetRecord>
): number {
  const own = lookup.get(`${entity.id}:${year}:${month}`);
  if (!entity.volume_source_entity_id) {
    return own?.volume_kg ?? 0;
  }
  const source = lookup.get(`${entity.volume_source_entity_id}:${year}:${month}`);
  return source?.volume_kg ?? own?.volume_kg ?? 0;
}

function computeEntitySemester(
  entity: EntityRecord,
  year: number,
  semester: 1 | 2,
  lookup: Map<string, MonthlyBudgetRecord>,
  allocations: LineAllocationRecord[]
): SemesterSummary {
  const months = getSemesterMonths(semester);
  const computed = [];

  for (const month of months) {
    const row = lookup.get(`${entity.id}:${year}:${month}`);
    if (!row) continue;
    const resolvedVolume = resolveEntityVolumeForMonth(entity, year, month, lookup);
    computed.push(computeMonthMetrics(row, resolvedVolume, entity.pis_cofins_rate));
  }

  if (computed.length > 0) {
    return aggregateSemesterMetrics(year, semester, computed);
  }

  // Fallback para períodos com fechamento semestral consolidado sem abertura mensal (ex.: 1º Sem 2025)
  const matchingAllocs = allocations.filter(
    (a) => a.entity_id === entity.id && a.year === year && a.semester === semester
  );
  if (matchingAllocs.length === 0) {
    return createEmptySemesterSummary(year, semester);
  }

  const volumeKg = matchingAllocs.reduce((s, a) => s + a.volume_kg, 0);
  const totalExpense = matchingAllocs.reduce((s, a) => s + a.total_expense, 0);
  const unitsProduced = matchingAllocs.reduce((s, a) => s + a.units_produced, 0);
  const entryKind = matchingAllocs.some((a) => a.entry_kind === "budgeted") ? "budgeted" : "realized";

  return {
    year,
    semester,
    entryKind,
    monthsCount: 6,
    isConsolidatedOnly: true,
    volumeKg,
    totalExpense,
    depreciationExpense: 0,
    rentExpense: 0,
    investmentExpense: 0,
    improvementExpense: 0,
    expenseExclDep: totalExpense,
    expenseExclRent: totalExpense,
    expenseExclDepAndRent: totalExpense,
    unitsProduced,
    industrializationCost: 0,
    pisCofinsDiscount: 0,
    netIndustrialization: 0,
    costPerKg: safeDivide(totalExpense, volumeKg),
    costPerKgExclDep: safeDivide(totalExpense, volumeKg),
    costPerKgExclDepAndRent: safeDivide(totalExpense, volumeKg),
    costPerUnit: safeDivide(totalExpense, unitsProduced),
    industrializationPerUnit: null,
  };
}

function buildComparisonRow(
  entity: EntityRecord,
  target: { year: number; semester: 1 | 2 },
  equivalent: { year: number; semester: 1 | 2 },
  previous: { year: number; semester: 1 | 2 },
  lookup: Map<string, MonthlyBudgetRecord>,
  allocations: LineAllocationRecord[]
): EntityComparisonRow {
  const curr = computeEntitySemester(entity, target.year, target.semester, lookup, allocations);
  const eq = computeEntitySemester(entity, equivalent.year, equivalent.semester, lookup, allocations);
  const prev = computeEntitySemester(entity, previous.year, previous.semester, lookup, allocations);

  return {
    entityId: entity.id,
    slug: entity.slug,
    name: entity.name,
    entityType: entity.entity_type,
    productLine: entity.product_line,
    tracksUnits: entity.tracks_units,
    tracksIndustrialization: entity.tracks_industrialization,
    industrializationLabel: entity.industrialization_label,
    tracksRent: entity.tracks_rent,
    current: curr,
    equivalent: eq,
    previous: prev,
    deltasVsEquivalent: {
      volumeKg: classifyDelta(curr.volumeKg, eq.volumeKg, true),
      totalExpense: classifyDelta(curr.totalExpense, eq.totalExpense, false),
      expenseExclDep: classifyDelta(curr.expenseExclDep, eq.expenseExclDep, false),
      costPerKg: classifyDelta(curr.costPerKg, eq.costPerKg, false),
      costPerKgExclDep: classifyDelta(curr.costPerKgExclDep, eq.costPerKgExclDep, false),
      unitsProduced: classifyDelta(curr.unitsProduced, eq.unitsProduced, true),
      costPerUnit: classifyDelta(curr.costPerUnit, eq.costPerUnit, false),
    },
    deltasVsPrevious: {
      volumeKg: classifyDelta(curr.volumeKg, prev.volumeKg, true),
      totalExpense: classifyDelta(curr.totalExpense, prev.totalExpense, false),
      costPerKg: classifyDelta(curr.costPerKg, prev.costPerKg, false),
      costPerUnit: classifyDelta(curr.costPerUnit, prev.costPerUnit, false),
    },
  };
}

function buildLogisticsConsolidation(
  logisticsRows: EntityComparisonRow[],
  factoryRow: EntityComparisonRow | undefined,
  target: { year: number; semester: 1 | 2 },
  equivalent: { year: number; semester: 1 | 2 },
  previous: { year: number; semester: 1 | 2 }
): EntityComparisonRow {
  const sumPeriod = (
    pick: (r: EntityComparisonRow) => SemesterSummary,
    year: number,
    semester: 1 | 2
  ): SemesterSummary => {
    if (logisticsRows.length === 0) return createEmptySemesterSummary(year, semester);
    const factoryVol = factoryRow ? pick(factoryRow).volumeKg : 0;
    const totalExpense = logisticsRows.reduce((s, r) => s + pick(r).totalExpense, 0);
    const dep = logisticsRows.reduce((s, r) => s + pick(r).depreciationExpense, 0);
    const rent = logisticsRows.reduce((s, r) => s + pick(r).rentExpense, 0);
    const exDep = totalExpense - dep;
    const exRent = totalExpense - rent;
    const exDepRent = totalExpense - dep - rent;
    const volumeKg = factoryVol > 0 ? factoryVol : logisticsRows[0] ? pick(logisticsRows[0]).volumeKg : 0;
    const monthsCount = Math.max(...logisticsRows.map((r) => pick(r).monthsCount), 0);

    return {
      year,
      semester,
      entryKind: logisticsRows.some((r) => pick(r).entryKind === "budgeted") ? "budgeted" : "realized",
      monthsCount,
      volumeKg,
      totalExpense,
      depreciationExpense: dep,
      rentExpense: rent,
      investmentExpense: 0,
      improvementExpense: 0,
      expenseExclDep: exDep,
      expenseExclRent: exRent,
      expenseExclDepAndRent: exDepRent,
      unitsProduced: 0,
      industrializationCost: 0,
      pisCofinsDiscount: 0,
      netIndustrialization: 0,
      costPerKg: safeDivide(totalExpense, volumeKg),
      costPerKgExclDep: safeDivide(exDep, volumeKg),
      costPerKgExclDepAndRent: safeDivide(exDepRent, volumeKg),
      costPerUnit: null,
      industrializationPerUnit: null,
    };
  };

  const curr = sumPeriod((r) => r.current, target.year, target.semester);
  const eq = sumPeriod((r) => r.equivalent, equivalent.year, equivalent.semester);
  const prev = sumPeriod((r) => r.previous, previous.year, previous.semester);

  return {
    entityId: "virtual:geral-logistica",
    slug: "geral-logistica",
    name: "Geral Logística (Consolidado)",
    entityType: "support",
    productLine: "logistica",
    tracksUnits: false,
    tracksIndustrialization: false,
    industrializationLabel: "Industrialização",
    tracksRent: true,
    isVirtualConsolidation: true,
    current: curr,
    equivalent: eq,
    previous: prev,
    deltasVsEquivalent: {
      volumeKg: classifyDelta(curr.volumeKg, eq.volumeKg, true),
      totalExpense: classifyDelta(curr.totalExpense, eq.totalExpense, false),
      expenseExclDep: classifyDelta(curr.expenseExclDep, eq.expenseExclDep, false),
      costPerKg: classifyDelta(curr.costPerKg, eq.costPerKg, false),
      costPerKgExclDep: classifyDelta(curr.costPerKgExclDep, eq.costPerKgExclDep, false),
      unitsProduced: { delta: null, sentiment: "neutral" },
      costPerUnit: { delta: null, sentiment: "neutral" },
    },
    deltasVsPrevious: {
      volumeKg: classifyDelta(curr.volumeKg, prev.volumeKg, true),
      totalExpense: classifyDelta(curr.totalExpense, prev.totalExpense, false),
      costPerKg: classifyDelta(curr.costPerKg, prev.costPerKg, false),
      costPerUnit: { delta: null, sentiment: "neutral" },
    },
  };
}

function sumProductLinePeriod(
  line: "bb_fertilizante" | "bb_especial",
  year: number,
  semester: 1 | 2,
  entities: EntityRecord[],
  allocations: LineAllocationRecord[],
  entityRows: EntityComparisonRow[]
) {
  const allocatedByEntity = new Map<string, LineAllocationRecord>();
  for (const alloc of allocations) {
    if (alloc.year === year && alloc.semester === semester && alloc.product_line === line) {
      allocatedByEntity.set(alloc.entity_id, alloc);
    }
  }

  let volumeKg = 0;
  let totalExpense = 0;
  let unitsProduced = 0;

  for (const entity of entities) {
    if (entity.entity_type !== "big_bag") continue;

    // Rateio explícito tem prioridade (cobre Esplanada misto e histórico 1S/2025)
    const alloc = allocatedByEntity.get(entity.id);
    if (alloc) {
      volumeKg += alloc.volume_kg;
      totalExpense += alloc.total_expense;
      unitsProduced += alloc.units_produced;
      continue;
    }

    if (entity.product_line === line) {
      const row = entityRows.find((r) => r.entityId === entity.id);
      if (!row) continue;
      const summary =
        row.current.year === year && row.current.semester === semester
          ? row.current
          : row.equivalent.year === year && row.equivalent.semester === semester
            ? row.equivalent
            : row.previous;

      if (summary.monthsCount > 0) {
        volumeKg += summary.volumeKg;
        totalExpense += summary.totalExpense;
        unitsProduced += summary.unitsProduced;
      }
    }
  }

  return {
    volumeKg,
    totalExpense,
    unitsProduced,
    costPerKg: safeDivide(totalExpense, volumeKg),
    costPerUnit: safeDivide(totalExpense, unitsProduced),
  };
}

function buildProductLineSummaries(
  entities: EntityRecord[],
  allocations: LineAllocationRecord[],
  entityRows: EntityComparisonRow[],
  target: { year: number; semester: 1 | 2 },
  equivalent: { year: number; semester: 1 | 2 },
  previous: { year: number; semester: 1 | 2 }
): ProductLineSummary[] {
  const buildOne = (
    key: "bb_fertilizante" | "bb_especial",
    title: string,
    subtitle: string
  ): ProductLineSummary => {
    const curr = sumProductLinePeriod(key, target.year, target.semester, entities, allocations, entityRows);
    const eq = sumProductLinePeriod(key, equivalent.year, equivalent.semester, entities, allocations, entityRows);
    const prev = sumProductLinePeriod(key, previous.year, previous.semester, entities, allocations, entityRows);

    return {
      key,
      title,
      subtitle,
      current: curr,
      equivalent: eq,
      previous: prev,
      deltaCostPerKgVsEquivalent: classifyDelta(curr.costPerKg, eq.costPerKg, false),
      deltaCostPerUnitVsEquivalent: classifyDelta(curr.costPerUnit, eq.costPerUnit, false),
      deltaExpenseVsEquivalent: classifyDelta(curr.totalExpense, eq.totalExpense, false),
      deltaCostPerKgVsPrevious: classifyDelta(curr.costPerKg, prev.costPerKg, false),
      deltaCostPerUnitVsPrevious: classifyDelta(curr.costPerUnit, prev.costPerUnit, false),
    };
  };

  const fert = buildOne("bb_fertilizante", "Big Bag Fertilizante", "SG + Meka + Beltrão + Rateio Esplanada");
  const esp = buildOne("bb_especial", "Big Bag Especiais", "Paulibag + Fábrica 3 + AB Tec + Rateio Esplanada");

  const combine = (
    a: ProductLineSummary["current"],
    b: ProductLineSummary["current"]
  ): ProductLineSummary["current"] => {
    const volumeKg = a.volumeKg + b.volumeKg;
    const totalExpense = a.totalExpense + b.totalExpense;
    const unitsProduced = a.unitsProduced + b.unitsProduced;
    return {
      volumeKg,
      totalExpense,
      unitsProduced,
      costPerKg: safeDivide(totalExpense, volumeKg),
      costPerUnit: safeDivide(totalExpense, unitsProduced),
    };
  };

  const currTotal = combine(fert.current, esp.current);
  const eqTotal = combine(fert.equivalent, esp.equivalent);
  const prevTotal = combine(fert.previous, esp.previous);

  const totalLine: ProductLineSummary = {
    key: "bb_total",
    title: "Total Geral Big Bags",
    subtitle: "Consolidado Fertilizante + Especiais",
    current: currTotal,
    equivalent: eqTotal,
    previous: prevTotal,
    deltaCostPerKgVsEquivalent: classifyDelta(currTotal.costPerKg, eqTotal.costPerKg, false),
    deltaCostPerUnitVsEquivalent: classifyDelta(currTotal.costPerUnit, eqTotal.costPerUnit, false),
    deltaExpenseVsEquivalent: classifyDelta(currTotal.totalExpense, eqTotal.totalExpense, false),
    deltaCostPerKgVsPrevious: classifyDelta(currTotal.costPerKg, prevTotal.costPerKg, false),
    deltaCostPerUnitVsPrevious: classifyDelta(currTotal.costPerUnit, prevTotal.costPerUnit, false),
  };

  return [fert, esp, totalLine];
}

function selectScopeEntities(entities: EntityRecord[], entityFilter: string): EntityRecord[] {
  if (!entityFilter || entityFilter === "all") {
    // Na visão geral, o KPI global segue o agregado produtivo (Fábrica 02 ou todas fábricas+big_bag sem duplicar apoio)
    return entities.filter((e) => e.entity_type === "factory" || e.entity_type === "big_bag");
  }
  if (entityFilter === "group:factory") return entities.filter((e) => e.entity_type === "factory");
  if (entityFilter === "group:bb_fertilizante") {
    return entities.filter((e) => e.product_line === "bb_fertilizante" || e.product_line === "bb_misto");
  }
  if (entityFilter === "group:bb_especial") {
    return entities.filter((e) => e.product_line === "bb_especial" || e.product_line === "bb_misto");
  }
  if (entityFilter === "group:logistica") return entities.filter((e) => e.product_line === "logistica");
  if (entityFilter === "group:support") return entities.filter((e) => e.entity_type === "support");

  const match = entities.filter((e) => e.id === entityFilter || e.slug === entityFilter);
  return match.length > 0 ? match : entities;
}

function buildMonthlySeries(
  scopedEntities: EntityRecord[],
  target: { year: number; semester: 1 | 2 },
  equivalent: { year: number; semester: 1 | 2 },
  lookup: Map<string, MonthlyBudgetRecord>,
  costBasis: CostBasis
): MonthlyPairedPoint[] {
  const months = getSemesterMonths(target.semester);

  return months.map((month, index) => {
    let currExp = 0;
    let currVol = 0;
    let currUnits = 0;
    let eqExp = 0;
    let eqVol = 0;
    let eqUnits = 0;

    for (const entity of scopedEntities) {
      const currRow = lookup.get(`${entity.id}:${target.year}:${month}`);
      if (currRow) {
        const exp =
          costBasis === "excl_depreciation"
            ? currRow.total_expense - currRow.depreciation_expense
            : currRow.total_expense;
        currExp += exp;
        currVol += resolveEntityVolumeForMonth(entity, target.year, month, lookup);
        currUnits += currRow.units_produced;
      }

      const eqRow = lookup.get(`${entity.id}:${equivalent.year}:${month}`);
      if (eqRow) {
        const exp =
          costBasis === "excl_depreciation"
            ? eqRow.total_expense - eqRow.depreciation_expense
            : eqRow.total_expense;
        eqExp += exp;
        eqVol += resolveEntityVolumeForMonth(entity, equivalent.year, month, lookup);
        eqUnits += eqRow.units_produced;
      }
    }

    // Se todas as entidades no escopo compartilham a mesma fonte de volume, não somar volume repetido
    const uniqueVolumeSources = new Set(scopedEntities.map((e) => e.volume_source_entity_id || e.id));
    if (uniqueVolumeSources.size === 1 && scopedEntities.length > 1) {
      const refEntity = scopedEntities[0];
      currVol = resolveEntityVolumeForMonth(refEntity, target.year, month, lookup);
      eqVol = resolveEntityVolumeForMonth(refEntity, equivalent.year, month, lookup);
    }

    const currentCostPerKg = safeDivide(currExp, currVol);
    const equivalentCostPerKg = safeDivide(eqExp, eqVol);

    return {
      slotIndex: index,
      currentMonth: month,
      equivalentMonth: month,
      labelCurrent: `${getMonthShort(month)}/${String(target.year).slice(-2)}`,
      labelEquivalent: `${getMonthShort(month)}/${String(equivalent.year).slice(-2)}`,
      currentCostPerKg,
      equivalentCostPerKg,
      currentExpense: currExp,
      equivalentExpense: eqExp,
      currentVolumeKg: currVol,
      equivalentVolumeKg: eqVol,
      currentUnits: currUnits,
      equivalentUnits: eqUnits,
      costPerKgDeltaPct: computeDeltaPct(currentCostPerKg, equivalentCostPerKg),
    };
  });
}

export function collectAvailablePeriods(
  budgets: MonthlyBudgetRecord[],
  allocations: LineAllocationRecord[]
): DashboardPeriodOption[] {
  const keys = new Set<string>(["2025:1", "2025:2", "2026:1", "2026:2"]);
  const hasDataSet = new Set<string>();

  for (const b of budgets) {
    const sem = b.month <= 6 ? 1 : 2;
    const key = `${b.year}:${sem}`;
    keys.add(key);
    hasDataSet.add(key);
  }
  for (const a of allocations) {
    const key = `${a.year}:${a.semester}`;
    keys.add(key);
    hasDataSet.add(key);
  }

  return Array.from(keys)
    .map((k) => {
      const [yStr, sStr] = k.split(":");
      const year = Number(yStr);
      const semester = Number(sStr) === 1 ? (1 as const) : (2 as const);
      return {
        year,
        semester,
        label: getSemesterLabel(year, semester),
        hasData: hasDataSet.has(k),
      };
    })
    .sort((a, b) => (a.year !== b.year ? b.year - a.year : b.semester - a.semester));
}

export function collectAvailableYears(
  budgets: MonthlyBudgetRecord[],
  allocations: LineAllocationRecord[]
): number[] {
  const years = new Set<number>([2025, 2026]);
  for (const b of budgets) years.add(b.year);
  for (const a of allocations) years.add(a.year);
  return Array.from(years).sort((a, b) => b - a);
}

export function buildDashboardPayload(params: BuildDashboardParams): DashboardResponse {
  const {
    entities,
    budgets,
    allocations,
    targetYear,
    targetSemester,
    entityFilter = "all",
    costBasis = "total",
  } = params;

  const target = { year: targetYear, semester: targetSemester, label: getSemesterLabel(targetYear, targetSemester) };
  const eqBase = getEquivalentBaseline(targetYear, targetSemester);
  const prevBase = getPreviousBaseline(targetYear, targetSemester);
  const equivalent = { ...eqBase, label: getSemesterLabel(eqBase.year, eqBase.semester) };
  const previous = { ...prevBase, label: getSemesterLabel(prevBase.year, prevBase.semester) };

  const lookup = buildBudgetLookup(budgets);
  const entityRows = entities.map((entity) =>
    buildComparisonRow(entity, target, equivalent, previous, lookup, allocations)
  );

  const factoryRow = entityRows.find((r) => r.slug === "fabrica-02" || r.entityType === "factory");
  const logisticsRows = entityRows.filter((r) => r.productLine === "logistica");
  const logisticsConsolidated = buildLogisticsConsolidation(logisticsRows, factoryRow, target, equivalent, previous);

  const productLines = buildProductLineSummaries(entities, allocations, entityRows, target, equivalent, previous);

  const isSingleOrSupportFilter = entityFilter !== "all";
  const scopedEntities = isSingleOrSupportFilter
    ? selectScopeEntities(entities, entityFilter)
    : entities.filter((e) => e.entity_type === "factory" || e.entity_type === "big_bag");

  const monthlySeries = buildMonthlySeries(scopedEntities, target, equivalent, lookup, costBasis);

  // Cálculo dos 4 KPIs de destaque conforme filtro ativo
  const kpiRows =
    entityFilter === "all"
      ? entityRows.filter((r) => r.entityType === "factory" || r.entityType === "big_bag")
      : entityFilter === "group:logistica"
        ? [logisticsConsolidated]
        : entityRows.filter((r) => scopedEntities.some((se) => se.id === r.entityId));

  const pickExpense = (s: SemesterSummary) => (costBasis === "excl_depreciation" ? s.expenseExclDep : s.totalExpense);

  const currExpTotal = kpiRows.reduce((s, r) => s + pickExpense(r.current), 0);
  const eqExpTotal = kpiRows.reduce((s, r) => s + pickExpense(r.equivalent), 0);
  const currExclDepTotal = kpiRows.reduce((s, r) => s + r.current.expenseExclDep, 0);
  const eqExclDepTotal = kpiRows.reduce((s, r) => s + r.equivalent.expenseExclDep, 0);

  const uniqueSources = new Set(scopedEntities.map((e) => e.volume_source_entity_id || e.id));
  const currVolTotal =
    uniqueSources.size === 1 && kpiRows.length > 1
      ? kpiRows[0]?.current.volumeKg ?? 0
      : kpiRows.reduce((s, r) => s + r.current.volumeKg, 0);
  const eqVolTotal =
    uniqueSources.size === 1 && kpiRows.length > 1
      ? kpiRows[0]?.equivalent.volumeKg ?? 0
      : kpiRows.reduce((s, r) => s + r.equivalent.volumeKg, 0);

  const avgCostCurr = safeDivide(currExpTotal, currVolTotal);
  const avgCostEq = safeDivide(eqExpTotal, eqVolTotal);
  const avgCostExclDepCurr = safeDivide(currExclDepTotal, currVolTotal);
  const avgCostExclDepEq = safeDivide(eqExclDepTotal, eqVolTotal);

  const bigBagSummary = productLines.find((p) => p.key === "bb_total");
  const selectedUnitRows = kpiRows.filter((r) => r.tracksUnits);
  const bbCurrCostUnit =
    entityFilter === "all"
      ? bigBagSummary?.current.costPerUnit ?? null
      : safeDivide(
          selectedUnitRows.reduce((s, r) => s + pickExpense(r.current), 0),
          selectedUnitRows.reduce((s, r) => s + r.current.unitsProduced, 0)
        );
  const bbEqCostUnit =
    entityFilter === "all"
      ? bigBagSummary?.equivalent.costPerUnit ?? null
      : safeDivide(
          selectedUnitRows.reduce((s, r) => s + pickExpense(r.equivalent), 0),
          selectedUnitRows.reduce((s, r) => s + r.equivalent.unitsProduced, 0)
        );

  const filterLabelMap: Record<string, string> = {
    all: "Consolidado Geral (Fábrica 02 + Big Bags)",
    "group:factory": "Fábricas Próprias",
    "group:bb_fertilizante": "Big Bag Fertilizante",
    "group:bb_especial": "Big Bag Especiais",
    "group:logistica": "Geral Logística (Consolidado)",
    "group:support": "Centros de Apoio e Logística",
  };

  const selectedEntityLabel =
    filterLabelMap[entityFilter] ??
    (scopedEntities.length === 1 ? scopedEntities[0].name : "Grupo Selecionado");

  const forecasting = buildDashboardForecasting({
    entities,
    scopedEntities,
    entityRows,
    budgets,
    allocations,
    targetYear,
    targetSemester,
    costBasis,
  });

  return {
    target,
    equivalent,
    previous,
    availablePeriods: collectAvailablePeriods(budgets, allocations),
    availableYears: collectAvailableYears(budgets, allocations),
    activeFilter: entityFilter,
    entities: entityRows,
    logisticsConsolidated,
    productLines,
    monthlySeries,
    selectedEntityLabel,
    forecasting,
    kpis: {
      avgCostPerKg: {
        current: avgCostCurr,
        equivalent: avgCostEq,
        delta: classifyDelta(avgCostCurr, avgCostEq, false),
      },
      totalExpense: {
        current: currExpTotal,
        equivalent: eqExpTotal,
        delta: classifyDelta(currExpTotal, eqExpTotal, false),
      },
      totalVolumeKg: {
        current: currVolTotal,
        equivalent: eqVolTotal,
        delta: classifyDelta(currVolTotal, eqVolTotal, true),
      },
      avgBigBagUnitCost: {
        current: bbCurrCostUnit,
        equivalent: bbEqCostUnit,
        delta: classifyDelta(bbCurrCostUnit, bbEqCostUnit, false),
      },
      avgCostExclDep: {
        current: avgCostExclDepCurr,
        equivalent: avgCostExclDepEq,
        delta: classifyDelta(avgCostExclDepCurr, avgCostExclDepEq, false),
      },
    },
  };
}
