export type UserRole = "director" | "operator";

export type EntityType = "factory" | "big_bag" | "support";

export type ProductLine =
  | "geral"
  | "bb_especial"
  | "bb_fertilizante"
  | "bb_misto"
  | "logistica"
  | "clicheria";

export type EntryKind = "realized" | "projected" | "budgeted";

export type ComparisonMode = "year_over_year" | "closing_vs_budget";

export type PeriodScope = 0 | 1 | 2; // 0 = Ano Completo (12m), 1 = 1º Semestre, 2 = 2º Semestre

export type CostBasis = "total" | "excl_depreciation";

export interface SessionUser {
  userId: string;
  username: string;
  displayName: string;
  role: UserRole;
}

export interface AppUserRecord {
  id: string;
  username: string;
  display_name: string;
  role: UserRole;
  password_hash: string;
  is_active: boolean;
  session_version: number;
}

export interface EntityRecord {
  id: string;
  slug: string;
  name: string;
  entity_type: EntityType;
  product_line: ProductLine;
  volume_source_entity_id: string | null;
  tracks_units: boolean;
  tracks_industrialization: boolean;
  industrialization_label: string;
  pis_cofins_rate: number;
  tracks_rent: boolean;
  tracks_investment: boolean;
  tracks_employee_cost?: boolean;
  sort_order: number;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface MonthlyBudgetRecord {
  id?: string;
  entity_id: string;
  year: number;
  month: number;
  semester?: number;
  entry_kind: EntryKind;
  volume_kg: number;
  total_expense: number;
  depreciation_expense: number;
  rent_expense: number;
  investment_expense: number;
  improvement_expense: number;
  units_produced: number;
  industrialization_cost: number;
  budgeted_reference_expense?: number;
  budgeted_reference_volume_kg?: number;
  employee_cost?: number;
  budgeted_reference_employee_cost?: number;
  is_projected?: boolean;
  notes?: string | null;
}

export interface LineAllocationRecord {
  id?: string;
  entity_id: string;
  year: number;
  semester: 1 | 2;
  product_line: "bb_especial" | "bb_fertilizante";
  entry_kind: EntryKind;
  volume_kg: number;
  total_expense: number;
  units_produced: number;
}

export interface ComputedMonthMetrics {
  month: number;
  entryKind: EntryKind;
  volumeKg: number;
  totalExpense: number;
  depreciationExpense: number;
  rentExpense: number;
  investmentExpense: number;
  improvementExpense: number;
  unitsProduced: number;
  industrializationCost: number;
  expenseExclDep: number;
  expenseExclRent: number;
  expenseExclDepAndRent: number;
  costPerKg: number | null;
  costPerKgExclDep: number | null;
  costPerKgExclDepAndRent: number | null;
  costPerUnit: number | null;
  industrializationPerUnit: number | null;
  pisCofinsDiscount: number;
  netIndustrialization: number;
  budgetedReferenceExpense: number;
  budgetedReferenceVolumeKg: number;
  employeeCost: number;
  budgetedReferenceEmployeeCost: number;
}

export interface SemesterSummary {
  year: number;
  semester: PeriodScope;
  entryKind: EntryKind;
  monthsCount: number;
  monthsWithVolumeCount?: number;
  realizedMonthsCount?: number;
  projectedMonthsCount?: number;
  budgetedMonthsCount?: number;
  expectedMonths?: number;
  isConsolidatedOnly?: boolean;
  isProjected?: boolean;
  volumeKg: number;
  totalExpense: number;
  expenseWithVolume?: number;
  expenseExclDepWithVolume?: number;
  realizedExpense?: number;
  realizedExpenseExclDep?: number;
  projectedExpense?: number;
  projectedExpenseExclDep?: number;
  budgetedReferenceExpense?: number;
  employeeCostAvg?: number | null;
  employeeCostMonthsCount?: number;
  depreciationExpense: number;
  rentExpense: number;
  investmentExpense: number;
  improvementExpense: number;
  expenseExclDep: number;
  expenseExclRent: number;
  expenseExclDepAndRent: number;
  unitsProduced: number;
  industrializationCost: number;
  pisCofinsDiscount: number;
  netIndustrialization: number;
  costPerKg: number | null;
  costPerKgExclDep: number | null;
  costPerKgExclDepAndRent: number | null;
  costPerUnit: number | null;
  industrializationPerUnit: number | null;
}

export interface DeltaMetric {
  delta: number | null;
  sentiment: "positive" | "negative" | "neutral";
}

export interface EntityComparisonRow {
  entityId: string;
  slug: string;
  name: string;
  entityType: EntityType;
  productLine: ProductLine;
  tracksUnits: boolean;
  tracksIndustrialization: boolean;
  industrializationLabel: string;
  tracksRent: boolean;
  tracksEmployeeCost?: boolean;
  isVirtualConsolidation?: boolean;
  current: SemesterSummary;
  equivalent: SemesterSummary;
  previous: SemesterSummary;
  deltasVsEquivalent: {
    volumeKg: DeltaMetric;
    totalExpense: DeltaMetric;
    expenseExclDep: DeltaMetric;
    costPerKg: DeltaMetric;
    costPerKgExclDep: DeltaMetric;
    unitsProduced: DeltaMetric;
    costPerUnit: DeltaMetric;
    employeeCost?: DeltaMetric;
  };
  deltasVsPrevious: {
    volumeKg: DeltaMetric;
    totalExpense: DeltaMetric;
    costPerKg: DeltaMetric;
    costPerUnit: DeltaMetric;
  };
}

export interface MonthlyPairedPoint {
  slotIndex: number;
  currentMonth: number;
  equivalentMonth: number;
  labelCurrent: string;
  labelEquivalent: string;
  currentCostPerKg: number | null;
  equivalentCostPerKg: number | null;
  currentExpense: number;
  equivalentExpense: number;
  currentVolumeKg: number;
  equivalentVolumeKg: number;
  currentUnits: number;
  equivalentUnits: number;
  costPerKgDeltaPct: number | null;
  expenseDeltaPct?: number | null;
  currentStatus?: EntryKind;
  equivalentStatus?: EntryKind;
}

export interface ProductLineSummary {
  key: "bb_fertilizante" | "bb_especial" | "bb_total";
  title: string;
  subtitle: string;
  current: {
    volumeKg: number;
    totalExpense: number;
    unitsProduced: number;
    costPerKg: number | null;
    costPerUnit: number | null;
  };
  equivalent: {
    volumeKg: number;
    totalExpense: number;
    unitsProduced: number;
    costPerKg: number | null;
    costPerUnit: number | null;
  };
  previous: {
    volumeKg: number;
    totalExpense: number;
    unitsProduced: number;
    costPerKg: number | null;
    costPerUnit: number | null;
  };
  deltaCostPerKgVsEquivalent: DeltaMetric;
  deltaCostPerUnitVsEquivalent: DeltaMetric;
  deltaExpenseVsEquivalent: DeltaMetric;
  deltaCostPerKgVsPrevious: DeltaMetric;
  deltaCostPerUnitVsPrevious: DeltaMetric;
}

export interface DashboardPeriodOption {
  year: number;
  semester: 1 | 2;
  label: string;
  hasData: boolean;
}

export interface QuantileBand {
  p10: number;
  p50: number;
  p90: number;
}

export interface DeviationAlert {
  id: string;
  entityId: string;
  entityName: string;
  metric: "costPerKg" | "volumeKg" | "totalExpense";
  metricLabel: string;
  actual: number;
  band: QuantileBand;
  direction: "above_p90" | "below_p10";
  severity: "high" | "moderate";
  deltaFromTrendPct: number;
}

export interface MonthForecastPoint {
  month: number;
  label: string;
  status: "realized" | "projected";
  hasBudgetedReference: boolean;
  actualOrBudgetedExpense: number;
  projectedExpense: number;
  actualOrBudgetedVolumeKg: number;
  projectedVolumeKg: number;
  actualOrBudgetedCostPerKg: number | null;
  projectedCostPerKg: number | null;
}

export interface EntityForecastProfile {
  entityId: string;
  entityName: string;
  entityType: EntityType;
  productLine: ProductLine;
  tracksUnits: boolean;
  volumeSourceEntityId: string | null;
  hasHistoryBaseline: boolean;
  realizedMonthsCount: number;
  budgetedMonthsCount: number;
  historicalMonthsUsed: number;
  trendPct: number;
  bands: {
    costPerKg: QuantileBand;
    volumeKg: QuantileBand;
    totalExpense: QuantileBand;
  };
  currentReference: {
    volumeKg: number;
    expense: number;
    unitsProduced: number;
    costPerKg: number | null;
  };
  projectedClosing: {
    volumeKg: number;
    totalExpense: number;
    unitsProduced: number;
    costPerKg: number | null;
    costPerUnit: number | null;
    overrunVsBudgetExpense: number;
    overrunVsBudgetPct: number | null;
  };
  covariateWeights: {
    variableShare: number;
    energyShare: number;
    contractShare: number;
    rawMaterialShare: number;
  };
  monthlyForecast: MonthForecastPoint[];
}

export interface SemesterClosingSummary {
  realizedMonthsCount: number;
  remainingMonthsCount: number;
  realizedExpenseSoFar: number;
  projectedRemainingExpense: number;
  projectedTotalExpense: number;
  budgetedTotalExpense: number;
  projectedOverrunExpense: number;
  projectedOverrunPct: number | null;
  projectedTotalVolumeKg: number;
  projectedCostPerKg: number | null;
  budgetedCostPerKg: number | null;
  monthlyBreakdown: MonthForecastPoint[];
}

export interface ForecastOverview {
  providerName: string;
  disclaimer: string;
  targetLabel: string;
  closingProjection: SemesterClosingSummary;
  entityProfiles: EntityForecastProfile[];
  deviationAlerts: DeviationAlert[];
}

export interface ScenarioSimulationInput {
  volumeChangePct: number;
  energyChangePct: number;
  contractChangePct: number;
  rawMaterialChangePct: number;
}

export interface ScenarioSimulationEntityRow {
  entityId: string;
  entityName: string;
  tracksUnits: boolean;
  baseExpense: number;
  projectedExpense: number;
  deltaExpense: number;
  deltaExpensePct: number | null;
  baseVolumeKg: number;
  projectedVolumeKg: number;
  baseUnits: number;
  projectedUnits: number;
  baseCostPerKg: number | null;
  projectedCostPerKg: number | null;
  deltaCostPerKgPct: number | null;
  projectedCostPerUnit: number | null;
}

export interface ScenarioSimulationResult {
  baseTotalExpense: number;
  projectedTotalExpense: number;
  deltaExpense: number;
  deltaExpensePct: number | null;
  baseTotalVolumeKg: number;
  projectedTotalVolumeKg: number;
  deltaVolumePct: number | null;
  baseCostPerKg: number | null;
  projectedCostPerKg: number | null;
  deltaCostPerKgPct: number | null;
  baseCostPerUnit: number | null;
  projectedCostPerUnit: number | null;
  deltaCostPerUnitPct: number | null;
  entities: ScenarioSimulationEntityRow[];
}

export interface DashboardResponse {
  comparisonMode?: ComparisonMode;
  target: { year: number; semester: PeriodScope; label: string; shortLabel: string };
  equivalent: { year: number; semester: PeriodScope; label: string; shortLabel: string };
  previous: { year: number; semester: PeriodScope; label: string; shortLabel: string };
  availablePeriods: DashboardPeriodOption[];
  availableYears: number[];
  activeFilter: string;
  consolidatedOverviewRow: EntityComparisonRow;
  entities: EntityComparisonRow[];
  logisticsConsolidated: EntityComparisonRow;
  productLines: ProductLineSummary[];
  monthlySeries: MonthlyPairedPoint[];
  selectedEntityLabel: string;
  forecasting: ForecastOverview;
  kpis: {
    avgCostPerKg: { current: number | null; equivalent: number | null; delta: DeltaMetric };
    totalExpense: { current: number; equivalent: number; delta: DeltaMetric };
    totalVolumeKg: { current: number; equivalent: number; delta: DeltaMetric };
    avgBigBagUnitCost: { current: number | null; equivalent: number | null; delta: DeltaMetric };
    avgCostExclDep: { current: number | null; equivalent: number | null; delta: DeltaMetric };
  };
}

export type AsyncState<TData, TError = string> =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; data: TData }
  | { status: "error"; error: TError };
