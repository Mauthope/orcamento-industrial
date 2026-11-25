import {
  ComputedMonthMetrics,
  DeltaMetric,
  EntryKind,
  MonthlyBudgetRecord,
  SemesterSummary,
} from "@/types/budget";

export function safeDivide(numerator: number, denominator: number): number | null {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    return null;
  }
  return numerator / denominator;
}

export function getSemesterMonths(semester: 1 | 2): number[] {
  return semester === 1 ? [1, 2, 3, 4, 5, 6] : [7, 8, 9, 10, 11, 12];
}

export function getEquivalentBaseline(year: number, semester: 1 | 2): { year: number; semester: 1 | 2 } {
  return { year: year - 1, semester };
}

export function getPreviousBaseline(year: number, semester: 1 | 2): { year: number; semester: 1 | 2 } {
  if (semester === 2) return { year, semester: 1 };
  return { year: year - 1, semester: 2 };
}

export function computeMonthMetrics(
  row: MonthlyBudgetRecord,
  resolvedVolumeKg?: number,
  pisCofinsRate = 0.0925
): ComputedMonthMetrics {
  const volumeKg = resolvedVolumeKg !== undefined ? resolvedVolumeKg : row.volume_kg;
  const expenseExclDep = row.total_expense - row.depreciation_expense;
  const expenseExclRent = row.total_expense - row.rent_expense;
  const expenseExclDepAndRent = row.total_expense - row.depreciation_expense - row.rent_expense;
  const pisCofinsDiscount = row.industrialization_cost * pisCofinsRate;
  const netIndustrialization = row.industrialization_cost - pisCofinsDiscount;
  const budgetedReferenceExpense = row.budgeted_reference_expense ?? 0;
  const budgetedReferenceVolumeKg = row.budgeted_reference_volume_kg ?? 0;
  const employeeCost = row.employee_cost ?? 0;
  const budgetedReferenceEmployeeCost = row.budgeted_reference_employee_cost ?? 0;

  return {
    month: row.month,
    entryKind: row.entry_kind,
    volumeKg,
    totalExpense: row.total_expense,
    depreciationExpense: row.depreciation_expense,
    rentExpense: row.rent_expense,
    investmentExpense: row.investment_expense,
    improvementExpense: row.improvement_expense,
    unitsProduced: row.units_produced,
    industrializationCost: row.industrialization_cost,
    expenseExclDep,
    expenseExclRent,
    expenseExclDepAndRent,
    costPerKg: safeDivide(row.total_expense, volumeKg),
    costPerKgExclDep: safeDivide(expenseExclDep, volumeKg),
    costPerKgExclDepAndRent: safeDivide(expenseExclDepAndRent, volumeKg),
    costPerUnit: safeDivide(row.total_expense, row.units_produced),
    industrializationPerUnit: safeDivide(row.industrialization_cost, row.units_produced),
    pisCofinsDiscount,
    netIndustrialization,
    budgetedReferenceExpense,
    budgetedReferenceVolumeKg,
    employeeCost,
    budgetedReferenceEmployeeCost,
  };
}

export function createEmptySemesterSummary(year: number, semester: 1 | 2): SemesterSummary {
  return {
    year,
    semester,
    entryKind: "realized",
    monthsCount: 0,
    monthsWithVolumeCount: 0,
    realizedMonthsCount: 0,
    projectedMonthsCount: 0,
    budgetedMonthsCount: 0,
    volumeKg: 0,
    totalExpense: 0,
    expenseWithVolume: 0,
    expenseExclDepWithVolume: 0,
    realizedExpense: 0,
    realizedExpenseExclDep: 0,
    projectedExpense: 0,
    projectedExpenseExclDep: 0,
    budgetedReferenceExpense: 0,
    employeeCostAvg: null,
    employeeCostMonthsCount: 0,
    depreciationExpense: 0,
    rentExpense: 0,
    investmentExpense: 0,
    improvementExpense: 0,
    expenseExclDep: 0,
    expenseExclRent: 0,
    expenseExclDepAndRent: 0,
    unitsProduced: 0,
    industrializationCost: 0,
    pisCofinsDiscount: 0,
    netIndustrialization: 0,
    costPerKg: null,
    costPerKgExclDep: null,
    costPerKgExclDepAndRent: null,
    costPerUnit: null,
    industrializationPerUnit: null,
  };
}

export function aggregateSemesterMetrics(
  year: number,
  semester: 1 | 2,
  months: ComputedMonthMetrics[]
): SemesterSummary {
  if (months.length === 0) {
    return createEmptySemesterSummary(year, semester);
  }

  let volumeKg = 0;
  let monthsWithVolumeCount = 0;
  let totalExpense = 0;
  let expenseWithVolume = 0;
  let expenseExclDepWithVolume = 0;
  let expenseExclDepAndRentWithVolume = 0;
  let realizedExpense = 0;
  let realizedExpenseExclDep = 0;
  let projectedExpense = 0;
  let projectedExpenseExclDep = 0;
  let budgetedReferenceExpense = 0;
  let employeeCostSum = 0;
  let employeeCostMonthsCount = 0;
  let depreciationExpense = 0;
  let rentExpense = 0;
  let investmentExpense = 0;
  let improvementExpense = 0;
  let unitsProduced = 0;
  let industrializationCost = 0;
  let pisCofinsDiscount = 0;
  let realizedMonthsCount = 0;
  let projectedMonthsCount = 0;
  let budgetedMonthsCount = 0;

  for (const m of months) {
    volumeKg += m.volumeKg;
    totalExpense += m.totalExpense;
    budgetedReferenceExpense += m.budgetedReferenceExpense;
    depreciationExpense += m.depreciationExpense;
    rentExpense += m.rentExpense;
    investmentExpense += m.investmentExpense;
    improvementExpense += m.improvementExpense;
    unitsProduced += m.unitsProduced;
    industrializationCost += m.industrializationCost;
    pisCofinsDiscount += m.pisCofinsDiscount;

    if (m.volumeKg > 0) {
      monthsWithVolumeCount += 1;
      expenseWithVolume += m.totalExpense;
      expenseExclDepWithVolume += m.expenseExclDep;
      expenseExclDepAndRentWithVolume += m.expenseExclDepAndRent;
    }

    if (m.employeeCost > 0) {
      employeeCostSum += m.employeeCost;
      employeeCostMonthsCount += 1;
    }

    if (m.entryKind === "budgeted") {
      budgetedMonthsCount += 1;
    } else if (m.entryKind === "projected") {
      projectedMonthsCount += 1;
      projectedExpense += m.totalExpense;
      projectedExpenseExclDep += m.expenseExclDep;
    } else {
      realizedMonthsCount += 1;
      realizedExpense += m.totalExpense;
      realizedExpenseExclDep += m.expenseExclDep;
    }
  }

  const expenseExclDep = totalExpense - depreciationExpense;
  const expenseExclRent = totalExpense - rentExpense;
  const expenseExclDepAndRent = totalExpense - depreciationExpense - rentExpense;

  let entryKind: EntryKind = "realized";
  if (budgetedMonthsCount > 0 && realizedMonthsCount === 0 && projectedMonthsCount === 0) {
    entryKind = "budgeted";
  } else if (projectedMonthsCount > 0 && realizedMonthsCount === 0 && budgetedMonthsCount === 0) {
    entryKind = "projected";
  } else if (budgetedMonthsCount > 0 && realizedMonthsCount === 0) {
    entryKind = "budgeted";
  }

  return {
    year,
    semester,
    entryKind,
    monthsCount: months.length,
    monthsWithVolumeCount,
    realizedMonthsCount,
    projectedMonthsCount,
    budgetedMonthsCount,
    volumeKg,
    totalExpense,
    expenseWithVolume,
    expenseExclDepWithVolume,
    realizedExpense,
    realizedExpenseExclDep,
    projectedExpense,
    projectedExpenseExclDep,
    budgetedReferenceExpense,
    employeeCostAvg: safeDivide(employeeCostSum, employeeCostMonthsCount),
    employeeCostMonthsCount,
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
    netIndustrialization: industrializationCost - pisCofinsDiscount,
    // Desconsidera meses com volume nulo (anulado) no cálculo de R$/kg para evitar distorção
    costPerKg: safeDivide(expenseWithVolume, volumeKg),
    costPerKgExclDep: safeDivide(expenseExclDepWithVolume, volumeKg),
    costPerKgExclDepAndRent: safeDivide(expenseExclDepAndRentWithVolume, volumeKg),
    costPerUnit: safeDivide(totalExpense, unitsProduced),
    industrializationPerUnit: safeDivide(industrializationCost, unitsProduced),
  };
}

export function computeDeltaPct(current: number | null, baseline: number | null): number | null {
  if (current === null || baseline === null) return null;
  if (!Number.isFinite(current) || !Number.isFinite(baseline) || baseline === 0) return null;
  return (current - baseline) / Math.abs(baseline);
}

export function classifyDelta(
  current: number | null,
  baseline: number | null,
  higherIsBetter: boolean
): DeltaMetric {
  const delta = computeDeltaPct(current, baseline);
  if (delta === null) return { delta: null, sentiment: "neutral" };
  if (Math.abs(delta) < 0.0005) return { delta, sentiment: "neutral" };

  const isPositive = higherIsBetter ? delta > 0 : delta < 0;
  return {
    delta,
    sentiment: isPositive ? "positive" : "negative",
  };
}
