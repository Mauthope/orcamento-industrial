import {
  CostBasis,
  DashboardPeriodOption,
  DashboardResponse,
  EntityComparisonRow,
  EntityRecord,
  LineAllocationRecord,
  MonthlyBudgetRecord,
  MonthlyPairedPoint,
  PeriodScope,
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
import { buildDashboardForecasting, defaultForecastProvider } from "@/lib/budget/forecasting";
import { getMonthShort, getSemesterLabel } from "@/lib/formatters";

interface BuildDashboardParams {
  entities: EntityRecord[];
  budgets: MonthlyBudgetRecord[];
  allocations: LineAllocationRecord[];
  targetYear: number;
  targetSemester: PeriodScope;
  entityFilter?: string;
  costBasis?: CostBasis;
}

function getPeriodLabels(year: number, scope: PeriodScope): { label: string; shortLabel: string } {
  if (scope === 0) {
    return { label: `Ano ${year}`, shortLabel: String(year) };
  }
  const semLabel = getSemesterLabel(year, scope);
  return { label: semLabel, shortLabel: semLabel };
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

function augmentWithProjectedFutureSemesters(
  entities: EntityRecord[],
  budgets: MonthlyBudgetRecord[],
  allocations: LineAllocationRecord[],
  yearsToEnsure: number[]
): {
  effectiveBudgets: MonthlyBudgetRecord[];
  effectiveAllocations: LineAllocationRecord[];
  projectedSemesterKeys: Set<string>;
} {
  const effectiveBudgets = [...budgets];
  const effectiveAllocations = [...allocations];
  const projectedSemesterKeys = new Set<string>();

  // Ordena para projetar fábricas próprias antes de entidades de apoio com volume herdado
  const orderedEntities = [...entities].sort((a, b) => {
    const aHasSrc = a.volume_source_entity_id ? 1 : 0;
    const bHasSrc = b.volume_source_entity_id ? 1 : 0;
    return aHasSrc - bHasSrc;
  });

  const sortedYears = [...new Set(yearsToEnsure)].filter((y) => y >= 2027).sort((a, b) => a - b);

  for (const yr of sortedYears) {
    for (const sem of [1, 2] as const) {
      const semMonths = getSemesterMonths(sem);
      for (const entity of orderedEntities) {
        const hasSavedMonthly = effectiveBudgets.some(
          (b) =>
            b.entity_id === entity.id &&
            b.year === yr &&
            semMonths.includes(b.month) &&
            (b.total_expense > 0 || b.volume_kg > 0 || b.units_produced > 0)
        );
        const hasSavedAlloc = effectiveAllocations.some(
          (a) =>
            a.entity_id === entity.id &&
            a.year === yr &&
            a.semester === sem &&
            (a.total_expense > 0 || a.volume_kg > 0)
        );

        if (!hasSavedMonthly && !hasSavedAlloc) {
          const suggestion = defaultForecastProvider.generateSemesterSuggestion({
            entity,
            targetYear: yr,
            targetSemester: sem,
            allBudgets: effectiveBudgets,
            allAllocations: effectiveAllocations,
          });

          if (suggestion.suggestionMeta.historicalMonthsUsed > 0) {
            for (const sRow of suggestion.suggestedRows) {
              const existingIdx = effectiveBudgets.findIndex(
                (b) => b.entity_id === entity.id && b.year === yr && b.month === sRow.month
              );
              if (existingIdx >= 0) {
                effectiveBudgets[existingIdx] = sRow;
              } else {
                effectiveBudgets.push(sRow);
              }
            }
            for (const sAlloc of suggestion.suggestedAllocations) {
              effectiveAllocations.push(sAlloc);
            }
            projectedSemesterKeys.add(`${entity.id}:${yr}:${sem}`);
          }
        }
      }
    }
  }

  return { effectiveBudgets, effectiveAllocations, projectedSemesterKeys };
}

function computeEntitySingleSemester(
  entity: EntityRecord,
  year: number,
  semester: 1 | 2,
  lookup: Map<string, MonthlyBudgetRecord>,
  allocations: LineAllocationRecord[],
  projectedSemesterKeys: Set<string>
): SemesterSummary {
  const months = getSemesterMonths(semester);
  const computed = [];
  const isProjected = projectedSemesterKeys.has(`${entity.id}:${year}:${semester}`);

  for (const month of months) {
    const row = lookup.get(`${entity.id}:${year}:${month}`);
    if (!row) continue;
    if (row.total_expense === 0 && row.volume_kg === 0 && row.units_produced === 0 && !entity.volume_source_entity_id) {
      continue;
    }
    const resolvedVolume = resolveEntityVolumeForMonth(entity, year, month, lookup);
    if (row.total_expense === 0 && resolvedVolume === 0 && row.units_produced === 0) {
      continue;
    }
    computed.push(computeMonthMetrics(row, resolvedVolume, entity.pis_cofins_rate));
  }

  if (computed.length > 0) {
    const agg = aggregateSemesterMetrics(year, semester, computed);
    return {
      ...agg,
      expectedMonths: 6,
      isProjected,
    };
  }

  // Fallback para períodos com fechamento semestral consolidado sem abertura mensal (ex.: 1º Sem 2025)
  const matchingAllocs = allocations.filter(
    (a) => a.entity_id === entity.id && a.year === year && a.semester === semester
  );
  if (matchingAllocs.length === 0) {
    return { ...createEmptySemesterSummary(year, semester), expectedMonths: 6 };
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
    expectedMonths: 6,
    isConsolidatedOnly: true,
    isProjected,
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

function combineSemestersToAnnual(
  year: number,
  s1: SemesterSummary,
  s2: SemesterSummary
): SemesterSummary {
  const monthsCount = s1.monthsCount + s2.monthsCount;
  const volumeKg = s1.volumeKg + s2.volumeKg;
  const totalExpense = s1.totalExpense + s2.totalExpense;
  const depreciationExpense = s1.depreciationExpense + s2.depreciationExpense;
  const rentExpense = s1.rentExpense + s2.rentExpense;
  const investmentExpense = s1.investmentExpense + s2.investmentExpense;
  const improvementExpense = s1.improvementExpense + s2.improvementExpense;
  const expenseExclDep = totalExpense - depreciationExpense;
  const expenseExclRent = totalExpense - rentExpense;
  const expenseExclDepAndRent = totalExpense - depreciationExpense - rentExpense;
  const unitsProduced = s1.unitsProduced + s2.unitsProduced;
  const industrializationCost = s1.industrializationCost + s2.industrializationCost;
  const pisCofinsDiscount = s1.pisCofinsDiscount + s2.pisCofinsDiscount;
  const netIndustrialization = industrializationCost - pisCofinsDiscount;

  const entryKind =
    s1.entryKind === "budgeted" || s2.entryKind === "budgeted" ? "budgeted" : "realized";
  const isProjected = Boolean(s1.isProjected || s2.isProjected);
  const isConsolidatedOnly = Boolean(
    monthsCount > 0 &&
      (s1.monthsCount === 0 || s1.isConsolidatedOnly) &&
      (s2.monthsCount === 0 || s2.isConsolidatedOnly)
  );

  return {
    year,
    semester: 0,
    entryKind,
    monthsCount,
    expectedMonths: 12,
    isConsolidatedOnly,
    isProjected,
    volumeKg,
    totalExpense,
    depreciationExpense,
    rentExpense,
    investmentExpense,
    improvementExpense,
    expenseExclDep,
    expenseExclRent,
    expenseExclDepAndRent,
    unitsProduced,
    industrializationCost,
    pisCofinsDiscount,
    netIndustrialization,
    costPerKg: safeDivide(totalExpense, volumeKg),
    costPerKgExclDep: safeDivide(expenseExclDep, volumeKg),
    costPerKgExclDepAndRent: safeDivide(expenseExclDepAndRent, volumeKg),
    costPerUnit: safeDivide(totalExpense, unitsProduced),
    industrializationPerUnit: safeDivide(industrializationCost, unitsProduced),
  };
}

function computeEntityPeriod(
  entity: EntityRecord,
  year: number,
  scope: PeriodScope,
  lookup: Map<string, MonthlyBudgetRecord>,
  allocations: LineAllocationRecord[],
  projectedSemesterKeys: Set<string>
): SemesterSummary {
  if (scope === 0) {
    const s1 = computeEntitySingleSemester(entity, year, 1, lookup, allocations, projectedSemesterKeys);
    const s2 = computeEntitySingleSemester(entity, year, 2, lookup, allocations, projectedSemesterKeys);
    return combineSemestersToAnnual(year, s1, s2);
  }
  return computeEntitySingleSemester(entity, year, scope, lookup, allocations, projectedSemesterKeys);
}

function buildComparisonRow(
  entity: EntityRecord,
  target: { year: number; semester: PeriodScope },
  equivalent: { year: number; semester: PeriodScope },
  previous: { year: number; semester: PeriodScope },
  lookup: Map<string, MonthlyBudgetRecord>,
  allocations: LineAllocationRecord[],
  projectedSemesterKeys: Set<string>
): EntityComparisonRow {
  const curr = computeEntityPeriod(
    entity,
    target.year,
    target.semester,
    lookup,
    allocations,
    projectedSemesterKeys
  );
  const eq = computeEntityPeriod(
    entity,
    equivalent.year,
    equivalent.semester,
    lookup,
    allocations,
    projectedSemesterKeys
  );
  const prev = computeEntityPeriod(
    entity,
    previous.year,
    previous.semester,
    lookup,
    allocations,
    projectedSemesterKeys
  );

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

function buildGroupConsolidationRow(params: {
  id: string;
  slug: string;
  name: string;
  entityType: EntityRecord["entity_type"];
  productLine: EntityRecord["product_line"];
  rows: EntityComparisonRow[];
  scopedEntities: EntityRecord[];
  sharedFactoryRow?: EntityComparisonRow;
  target: { year: number; semester: PeriodScope };
  equivalent: { year: number; semester: PeriodScope };
  previous: { year: number; semester: PeriodScope };
}): EntityComparisonRow {
  const {
    id,
    slug,
    name,
    entityType,
    productLine,
    rows,
    scopedEntities,
    sharedFactoryRow,
    target,
    equivalent,
    previous,
  } = params;

  const expectedMonths = target.semester === 0 ? 12 : 6;
  const uniqueVolumeSources = new Set(
    scopedEntities.map((e) => e.volume_source_entity_id || e.id)
  );
  const allShareSingleSource = uniqueVolumeSources.size === 1 && rows.length > 1;
  const anyTracksUnits = rows.some((r) => r.tracksUnits);

  const sumPeriod = (
    pick: (r: EntityComparisonRow) => SemesterSummary,
    year: number,
    semester: PeriodScope
  ): SemesterSummary => {
    if (rows.length === 0) {
      return {
        ...createEmptySemesterSummary(year, semester === 0 ? 2 : semester),
        semester,
        expectedMonths,
      };
    }

    const totalExpense = rows.reduce((s, r) => s + pick(r).totalExpense, 0);
    const dep = rows.reduce((s, r) => s + pick(r).depreciationExpense, 0);
    const rent = rows.reduce((s, r) => s + pick(r).rentExpense, 0);
    const inv = rows.reduce((s, r) => s + pick(r).investmentExpense, 0);
    const imp = rows.reduce((s, r) => s + pick(r).improvementExpense, 0);
    const units = rows.reduce((s, r) => s + pick(r).unitsProduced, 0);
    const ind = rows.reduce((s, r) => s + pick(r).industrializationCost, 0);
    const pis = rows.reduce((s, r) => s + pick(r).pisCofinsDiscount, 0);

    const exDep = totalExpense - dep;
    const exRent = totalExpense - rent;
    const exDepRent = totalExpense - dep - rent;

    // Soma volume apenas de entidades com volume próprio (não duplica centros de apoio que herdam volume)
    let volumeKg = 0;
    if (sharedFactoryRow) {
      volumeKg = pick(sharedFactoryRow).volumeKg;
    } else if (allShareSingleSource) {
      volumeKg = pick(rows[0]).volumeKg;
    } else {
      for (const r of rows) {
        const ent = scopedEntities.find((e) => e.id === r.entityId);
        if (!ent?.volume_source_entity_id) {
          volumeKg += pick(r).volumeKg;
        }
      }
      if (volumeKg === 0 && rows[0]) {
        volumeKg = pick(rows[0]).volumeKg;
      }
    }

    const monthsCount = Math.max(...rows.map((r) => pick(r).monthsCount), 0);
    const isProjected = rows.some((r) => Boolean(pick(r).isProjected));

    return {
      year,
      semester,
      entryKind: rows.some((r) => pick(r).entryKind === "budgeted") ? "budgeted" : "realized",
      monthsCount,
      expectedMonths,
      isProjected,
      volumeKg,
      totalExpense,
      depreciationExpense: dep,
      rentExpense: rent,
      investmentExpense: inv,
      improvementExpense: imp,
      expenseExclDep: exDep,
      expenseExclRent: exRent,
      expenseExclDepAndRent: exDepRent,
      unitsProduced: units,
      industrializationCost: ind,
      pisCofinsDiscount: pis,
      netIndustrialization: ind - pis,
      costPerKg: safeDivide(totalExpense, volumeKg),
      costPerKgExclDep: safeDivide(exDep, volumeKg),
      costPerKgExclDepAndRent: safeDivide(exDepRent, volumeKg),
      costPerUnit: anyTracksUnits ? safeDivide(totalExpense, units) : null,
      industrializationPerUnit: anyTracksUnits ? safeDivide(ind, units) : null,
    };
  };

  const curr = sumPeriod((r) => r.current, target.year, target.semester);
  const eq = sumPeriod((r) => r.equivalent, equivalent.year, equivalent.semester);
  const prev = sumPeriod((r) => r.previous, previous.year, previous.semester);

  return {
    entityId: id,
    slug,
    name,
    entityType,
    productLine,
    tracksUnits: anyTracksUnits,
    tracksIndustrialization: rows.some((r) => r.tracksIndustrialization),
    industrializationLabel: "Industrialização",
    tracksRent: rows.some((r) => r.tracksRent),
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

function sumSingleSemesterProductLine(
  line: "bb_fertilizante" | "bb_especial",
  year: number,
  semester: 1 | 2,
  entities: EntityRecord[],
  allocations: LineAllocationRecord[],
  lookup: Map<string, MonthlyBudgetRecord>,
  projectedSemesterKeys: Set<string>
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

    const alloc = allocatedByEntity.get(entity.id);
    if (alloc) {
      volumeKg += alloc.volume_kg;
      totalExpense += alloc.total_expense;
      unitsProduced += alloc.units_produced;
      continue;
    }

    if (entity.product_line === line) {
      const summary = computeEntitySingleSemester(
        entity,
        year,
        semester,
        lookup,
        allocations,
        projectedSemesterKeys
      );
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

function sumProductLinePeriod(
  line: "bb_fertilizante" | "bb_especial",
  year: number,
  scope: PeriodScope,
  entities: EntityRecord[],
  allocations: LineAllocationRecord[],
  lookup: Map<string, MonthlyBudgetRecord>,
  projectedSemesterKeys: Set<string>
) {
  if (scope === 0) {
    const s1 = sumSingleSemesterProductLine(
      line,
      year,
      1,
      entities,
      allocations,
      lookup,
      projectedSemesterKeys
    );
    const s2 = sumSingleSemesterProductLine(
      line,
      year,
      2,
      entities,
      allocations,
      lookup,
      projectedSemesterKeys
    );
    const volumeKg = s1.volumeKg + s2.volumeKg;
    const totalExpense = s1.totalExpense + s2.totalExpense;
    const unitsProduced = s1.unitsProduced + s2.unitsProduced;
    return {
      volumeKg,
      totalExpense,
      unitsProduced,
      costPerKg: safeDivide(totalExpense, volumeKg),
      costPerUnit: safeDivide(totalExpense, unitsProduced),
    };
  }
  return sumSingleSemesterProductLine(
    line,
    year,
    scope,
    entities,
    allocations,
    lookup,
    projectedSemesterKeys
  );
}

function buildProductLineSummaries(
  entities: EntityRecord[],
  allocations: LineAllocationRecord[],
  lookup: Map<string, MonthlyBudgetRecord>,
  projectedSemesterKeys: Set<string>,
  target: { year: number; semester: PeriodScope },
  equivalent: { year: number; semester: PeriodScope },
  previous: { year: number; semester: PeriodScope }
): ProductLineSummary[] {
  const buildOne = (
    key: "bb_fertilizante" | "bb_especial",
    title: string,
    subtitle: string
  ): ProductLineSummary => {
    const curr = sumProductLinePeriod(
      key,
      target.year,
      target.semester,
      entities,
      allocations,
      lookup,
      projectedSemesterKeys
    );
    const eq = sumProductLinePeriod(
      key,
      equivalent.year,
      equivalent.semester,
      entities,
      allocations,
      lookup,
      projectedSemesterKeys
    );
    const prev = sumProductLinePeriod(
      key,
      previous.year,
      previous.semester,
      entities,
      allocations,
      lookup,
      projectedSemesterKeys
    );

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
  target: { year: number; semester: PeriodScope },
  equivalent: { year: number; semester: PeriodScope },
  lookup: Map<string, MonthlyBudgetRecord>,
  costBasis: CostBasis
): MonthlyPairedPoint[] {
  const months =
    target.semester === 0
      ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
      : getSemesterMonths(target.semester);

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

  const targetLabels = getPeriodLabels(targetYear, targetSemester);
  const target = { year: targetYear, semester: targetSemester, ...targetLabels };

  const eqBase =
    targetSemester === 0
      ? { year: targetYear - 1, semester: 0 as PeriodScope }
      : getEquivalentBaseline(targetYear, targetSemester);
  const prevBase =
    targetSemester === 0
      ? { year: targetYear - 1, semester: 0 as PeriodScope }
      : getPreviousBaseline(targetYear, targetSemester);

  const equivalent = { ...eqBase, ...getPeriodLabels(eqBase.year, eqBase.semester) };
  const previous = { ...prevBase, ...getPeriodLabels(prevBase.year, prevBase.semester) };

  const { effectiveBudgets, effectiveAllocations, projectedSemesterKeys } =
    augmentWithProjectedFutureSemesters(entities, budgets, allocations, [
      eqBase.year,
      targetYear,
    ]);

  const lookup = buildBudgetLookup(effectiveBudgets);
  const entityRows = entities.map((entity) =>
    buildComparisonRow(
      entity,
      target,
      equivalent,
      previous,
      lookup,
      effectiveAllocations,
      projectedSemesterKeys
    )
  );

  const factoryRow = entityRows.find((r) => r.slug === "fabrica-02" || r.entityType === "factory");
  const logisticsEntities = entities.filter((e) => e.product_line === "logistica");
  const logisticsRows = entityRows.filter((r) => r.productLine === "logistica");

  const logisticsConsolidated = buildGroupConsolidationRow({
    id: "virtual:geral-logistica",
    slug: "geral-logistica",
    name: "Geral Logística (Consolidado)",
    entityType: "support",
    productLine: "logistica",
    rows: logisticsRows,
    scopedEntities: logisticsEntities,
    sharedFactoryRow: factoryRow,
    target,
    equivalent,
    previous,
  });

  const productLines = buildProductLineSummaries(
    entities,
    effectiveAllocations,
    lookup,
    projectedSemesterKeys,
    target,
    equivalent,
    previous
  );

  const isSingleOrSupportFilter = entityFilter !== "all";
  const scopedEntities = isSingleOrSupportFilter
    ? selectScopeEntities(entities, entityFilter)
    : entities.filter((e) => e.entity_type === "factory" || e.entity_type === "big_bag");

  const monthlySeries = buildMonthlySeries(scopedEntities, target, equivalent, lookup, costBasis);

  const kpiRows =
    entityFilter === "all"
      ? entityRows.filter((r) => r.entityType === "factory" || r.entityType === "big_bag")
      : entityFilter === "group:logistica"
        ? [logisticsConsolidated]
        : entityRows.filter((r) => scopedEntities.some((se) => se.id === r.entityId));

  const filterLabelMap: Record<string, string> = {
    all: "Visão Geral Consolidada (Todas as Unidades Produtivas)",
    "group:factory": "Consolidado Fábricas Próprias",
    "group:bb_fertilizante": "Consolidado Big Bag Fertilizante",
    "group:bb_especial": "Consolidado Big Bag Especiais",
    "group:logistica": "Geral Logística (Consolidado)",
    "group:support": "Consolidado Centros de Apoio e Logística",
  };

  const selectedEntityLabel =
    filterLabelMap[entityFilter] ??
    (scopedEntities.length === 1 ? scopedEntities[0].name : "Grupo Selecionado");

  const consolidatedOverviewRow =
    entityFilter === "group:logistica"
      ? logisticsConsolidated
      : buildGroupConsolidationRow({
          id: "virtual:consolidado-escopo",
          slug: "consolidado-escopo",
          name: selectedEntityLabel,
          entityType: "factory",
          productLine: "geral",
          rows: kpiRows,
          scopedEntities,
          target,
          equivalent,
          previous,
        });

  const pickExpense = (s: SemesterSummary) =>
    costBasis === "excl_depreciation" ? s.expenseExclDep : s.totalExpense;

  const currExpTotal = pickExpense(consolidatedOverviewRow.current);
  const eqExpTotal = pickExpense(consolidatedOverviewRow.equivalent);
  const currExclDepTotal = consolidatedOverviewRow.current.expenseExclDep;
  const eqExclDepTotal = consolidatedOverviewRow.equivalent.expenseExclDep;
  const currVolTotal = consolidatedOverviewRow.current.volumeKg;
  const eqVolTotal = consolidatedOverviewRow.equivalent.volumeKg;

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

  const forecasting = buildDashboardForecasting({
    entities,
    scopedEntities,
    entityRows,
    budgets: effectiveBudgets,
    allocations: effectiveAllocations,
    rawBudgets: budgets,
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
    consolidatedOverviewRow,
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
