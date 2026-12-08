import { CostBasis } from "@/types/budget";
import {
  EXECUTIVE_GROUPS,
  ExecutiveCardComputedMetrics,
  ExecutiveCardScope,
  ExecutiveDeltaPair,
  ExecutiveGroupKey,
  ExecutiveManualCardRecord,
  ExecutiveMetricMode,
  ExecutiveRatePair,
  isTrabalhistaCard,
} from "@/types/executive-cards";

function safeRatio(numerator: number, denominator: number): number | null {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    return null;
  }
  return numerator / denominator;
}

function buildDeltaPair(
  v2027: number,
  v2026: number,
  favorableDirection: "higher" | "lower"
): ExecutiveDeltaPair {
  const diff = v2027 - v2026;
  const pct = v2026 > 0 ? diff / v2026 : null;

  let sentiment: "positive" | "negative" | "neutral" = "neutral";
  if (pct !== null && Math.abs(pct) >= 0.0005) {
    if (favorableDirection === "higher") {
      sentiment = pct > 0 ? "positive" : "negative";
    } else {
      sentiment = pct < 0 ? "positive" : "negative";
    }
  }

  return { v2027, v2026, diff, pct, sentiment };
}

function buildRatePair(
  v2027: number | null,
  v2026: number | null
): ExecutiveRatePair {
  if (v2027 === null || v2026 === null) {
    return { v2027, v2026, diff: null, pct: null, sentiment: "neutral" };
  }
  const diff = v2027 - v2026;
  const pct = v2026 > 0 ? diff / v2026 : null;
  let sentiment: "positive" | "negative" | "neutral" = "neutral";
  if (pct !== null && Math.abs(pct) >= 0.0005) {
    sentiment = pct < 0 ? "positive" : "negative";
  }
  return { v2027, v2026, diff, pct, sentiment };
}

export function computeExecutiveCardMetrics(
  card: Pick<
    ExecutiveManualCardRecord,
    | "budget_2027"
    | "budget_2026"
    | "support_areas_2027"
    | "support_areas_2026"
    | "reclamatoria_2027"
    | "reclamatoria_2026"
    | "depreciation_2027"
    | "depreciation_2026"
    | "volume_kg_2027"
    | "volume_kg_2026"
    | "employee_cost_2027"
    | "employee_cost_2026"
    | "cost_per_kg_2026_override"
    | "cost_per_kg_2027_override"
    | "cost_per_kg_excl_dep_2026_override"
    | "cost_per_kg_excl_dep_2027_override"
  >,
  costBasis: CostBasis = "total"
): ExecutiveCardComputedMetrics {
  const effBudget2027 =
    costBasis === "excl_depreciation"
      ? Math.max(0, card.budget_2027 - card.depreciation_2027)
      : card.budget_2027;
  const effBudget2026 =
    costBasis === "excl_depreciation"
      ? Math.max(0, card.budget_2026 - card.depreciation_2026)
      : card.budget_2026;

  const budget = buildDeltaPair(effBudget2027, effBudget2026, "lower");
  const supportAreas = buildDeltaPair(
    card.support_areas_2027 ?? 0,
    card.support_areas_2026 ?? 0,
    "lower"
  );
  const reclamatoria = buildDeltaPair(
    card.reclamatoria_2027 ?? 0,
    card.reclamatoria_2026 ?? 0,
    "lower"
  );
  const depreciation = buildDeltaPair(
    card.depreciation_2027,
    card.depreciation_2026,
    "lower"
  );
  const volumeKg = buildDeltaPair(card.volume_kg_2027, card.volume_kg_2026, "higher");
  const employeeCost = buildDeltaPair(
    card.employee_cost_2027,
    card.employee_cost_2026,
    "lower"
  );

  const autoCpk2027 = safeRatio(effBudget2027, card.volume_kg_2027);
  const autoCpk2026 = safeRatio(effBudget2026, card.volume_kg_2026);
  const autoCpkExclDep2027 = safeRatio(
    Math.max(0, card.budget_2027 - card.depreciation_2027),
    card.volume_kg_2027
  );
  const autoCpkExclDep2026 = safeRatio(
    Math.max(0, card.budget_2026 - card.depreciation_2026),
    card.volume_kg_2026
  );

  const cpkExclDep2027 =
    card.cost_per_kg_excl_dep_2027_override ?? autoCpkExclDep2027;
  const cpkExclDep2026 =
    card.cost_per_kg_excl_dep_2026_override ?? autoCpkExclDep2026;

  const cpk2027 =
    costBasis === "excl_depreciation"
      ? card.cost_per_kg_excl_dep_2027_override ?? autoCpk2027
      : card.cost_per_kg_2027_override ?? autoCpk2027;
  const cpk2026 =
    costBasis === "excl_depreciation"
      ? card.cost_per_kg_excl_dep_2026_override ?? autoCpk2026
      : card.cost_per_kg_2026_override ?? autoCpk2026;

  const costPerKg = buildRatePair(cpk2027, cpk2026);
  const costPerKgExclDep = buildRatePair(cpkExclDep2027, cpkExclDep2026);

  const hasAnyData =
    card.budget_2027 > 0 ||
    card.budget_2026 > 0 ||
    (card.support_areas_2027 ?? 0) > 0 ||
    (card.support_areas_2026 ?? 0) > 0 ||
    (card.reclamatoria_2027 ?? 0) > 0 ||
    (card.reclamatoria_2026 ?? 0) > 0 ||
    card.depreciation_2027 > 0 ||
    card.depreciation_2026 > 0 ||
    card.volume_kg_2027 > 0 ||
    card.volume_kg_2026 > 0 ||
    card.employee_cost_2027 > 0 ||
    card.employee_cost_2026 > 0 ||
    card.cost_per_kg_2027_override != null ||
    card.cost_per_kg_2026_override != null ||
    card.cost_per_kg_excl_dep_2027_override != null ||
    card.cost_per_kg_excl_dep_2026_override != null;

  return {
    budget,
    supportAreas,
    reclamatoria,
    depreciation,
    volumeKg,
    employeeCost,
    costPerKg,
    costPerKgExclDep,
    hasAnyData,
  };
}

export function aggregateExecutiveCards(
  cards: ExecutiveManualCardRecord[],
  options: {
    id: string;
    groupKey: ExecutiveGroupKey;
    name: string;
    metricMode: ExecutiveMetricMode;
    badge2027?: string;
    badge2026?: string;
    includeTrabalhista?: boolean;
  }
): ExecutiveManualCardRecord {
  const includeTrabalhista = options.includeTrabalhista ?? false;
  let budget2027 = 0;
  let budget2026 = 0;
  let dep2027 = 0;
  let dep2026 = 0;
  let vol2027 = 0;
  let vol2026 = 0;
  let emp2027Sum = 0;
  let emp2027Count = 0;
  let emp2026Sum = 0;
  let emp2026Count = 0;

  for (const c of cards) {
    if (!c.is_active) continue;
    if (!includeTrabalhista && isTrabalhistaCard(c)) continue;
    budget2027 += c.budget_2027 + (c.support_areas_2027 ?? 0) + (c.reclamatoria_2027 ?? 0);
    budget2026 += c.budget_2026 + (c.support_areas_2026 ?? 0) + (c.reclamatoria_2026 ?? 0);
    dep2027 += c.depreciation_2027;
    dep2026 += c.depreciation_2026;
    if (c.metric_mode === "tonelada") {
      vol2027 += c.volume_kg_2027;
      vol2026 += c.volume_kg_2026;
    }
    if (c.metric_mode === "funcionario") {
      if (c.employee_cost_2027 > 0) {
        emp2027Sum += c.employee_cost_2027;
        emp2027Count += 1;
      }
      if (c.employee_cost_2026 > 0) {
        emp2026Sum += c.employee_cost_2026;
        emp2026Count += 1;
      }
    }
  }

  return {
    id: options.id,
    group_key: options.groupKey,
    slug: options.id,
    name: options.name,
    metric_mode: options.metricMode,
    budget_2027: Math.round(budget2027 * 100) / 100,
    budget_2026: Math.round(budget2026 * 100) / 100,
    depreciation_2027: Math.round(dep2027 * 100) / 100,
    depreciation_2026: Math.round(dep2026 * 100) / 100,
    volume_kg_2027: Math.round(vol2027 * 100) / 100,
    volume_kg_2026: Math.round(vol2026 * 100) / 100,
    employee_cost_2027:
      emp2027Count > 0 ? Math.round((emp2027Sum / emp2027Count) * 100) / 100 : 0,
    employee_cost_2026:
      emp2026Count > 0 ? Math.round((emp2026Sum / emp2026Count) * 100) / 100 : 0,
    badge_2027: options.badge2027 ?? "2027: Consolidado",
    badge_2026: options.badge2026 ?? "2026: Consolidado",
    notes: null,
    sort_order: 0,
    card_scope: "unit",
    is_active: true,
  };
}

/**
 * Calcula os totais automáticos do Consolidado Geral a partir de todos os cards ativos das 5 frentes.
 * Áreas de apoio não somam depreciação no consolidado industrial.
 */
export function computeGlobalTotalsFromUnitCards(
  unitCards: ExecutiveManualCardRecord[],
  options?: { includeTrabalhista?: boolean }
): {
  budget2027: number;
  budget2026: number;
  depreciation2027: number;
  depreciation2026: number;
} {
  const includeTrabalhista = options?.includeTrabalhista ?? false;
  let budget2027 = 0;
  let budget2026 = 0;
  let depreciation2027 = 0;
  let depreciation2026 = 0;

  for (const c of unitCards) {
    if (!c.is_active) continue;
    if (!includeTrabalhista && isTrabalhistaCard(c)) continue;
    budget2027 += c.budget_2027 + (c.support_areas_2027 ?? 0) + (c.reclamatoria_2027 ?? 0);
    budget2026 += c.budget_2026 + (c.support_areas_2026 ?? 0) + (c.reclamatoria_2026 ?? 0);
    if (c.group_key !== "areas_apoio") {
      depreciation2027 += c.depreciation_2027;
      depreciation2026 += c.depreciation_2026;
    }
  }

  return {
    budget2027: Math.round(budget2027 * 100) / 100,
    budget2026: Math.round(budget2026 * 100) / 100,
    depreciation2027: Math.round(depreciation2027 * 100) / 100,
    depreciation2026: Math.round(depreciation2026 * 100) / 100,
  };
}

/**
 * Converte texto digitado ou colado do Excel/Power BI (PT-BR ou EN-US) em número não-negativo.
 * Exemplos aceitos: "R$ 25.352.751,29", "25352751.29", "12.498.744", "9.764.063 kg", "-".
 */
export function parsePtBrClipboardNumber(raw: string | number | null | undefined): number {
  if (typeof raw === "number") {
    return Number.isFinite(raw) && raw > 0 ? Math.round(raw * 100) / 100 : 0;
  }
  if (!raw) return 0;
  const cleaned = String(raw)
    .replace(/R\$/gi, "")
    .replace(/\bkg\b/gi, "")
    .replace(/\s+/g, "")
    .trim();

  if (!cleaned || cleaned === "-" || cleaned === "—") return 0;

  const hasComma = cleaned.includes(",");
  const hasDot = cleaned.includes(".");
  let normalized = cleaned;

  if (hasComma && hasDot) {
    // Decide pelo último separador qual é decimal
    if (cleaned.lastIndexOf(",") > cleaned.lastIndexOf(".")) {
      normalized = cleaned.replace(/\./g, "").replace(",", ".");
    } else {
      normalized = cleaned.replace(/,/g, "");
    }
  } else if (hasComma) {
    // Ex.: "1234,56" -> "1234.56" ou "12,498,744" (múltiplas vírgulas de milhar EN-US)
    const parts = cleaned.split(",");
    if (parts.length > 2) {
      normalized = cleaned.replace(/,/g, "");
    } else if (parts[1] && parts[1].length === 3 && parts[0].length <= 3) {
      // Ambíguo tipo "9,764" — se só 1 vírgula com 3 dígitos, trata como milhar se >= 4 dígitos totais?
      // No Brasil vírgula é decimal; para segurança em planilhas BR, vírgula única = decimal,
      // exceto se houver 2+ vírgulas (já tratado acima).
      normalized = cleaned.replace(",", ".");
    } else {
      normalized = cleaned.replace(",", ".");
    }
  } else if (hasDot) {
    // Ex.: "12.498.744" (múltiplos pontos de milhar) ou "12.498" (3 dígitos após ponto = milhar BR)
    const parts = cleaned.split(".");
    if (parts.length > 2) {
      normalized = cleaned.replace(/\./g, "");
    } else if (parts[1] && parts[1].length === 3 && parts[0].length <= 3) {
      normalized = cleaned.replace(/\./g, "");
    }
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.round(parsed * 100) / 100;
}

/**
 * Converte bloco colado do Excel (linhas separadas por \n e colunas por \t) em matriz de números.
 */
export function parseExcelTabBlock(clipboardText: string): number[][] {
  return clipboardText
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .filter((line) => line.trim().length > 0)
    .map((line) => line.split("\t").map((cell) => parsePtBrClipboardNumber(cell)));
}

export function slugifyCardName(name: string, groupKey: ExecutiveGroupKey): string {
  const base = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base || `${groupKey}-card`;
}

export function normalizeExecutiveCardRecord(
  raw: Record<string, unknown>
): ExecutiveManualCardRecord {
  const rawMode = String(raw.metric_mode ?? "tonelada");
  const metricMode: ExecutiveMetricMode =
    rawMode === "funcionario" ? "funcionario" : rawMode === "none" ? "none" : "tonelada";
  const slug = String(raw.slug ?? "");
  const rawScope = String(raw.card_scope ?? "");
  const cardScope: ExecutiveCardScope =
    rawScope === "global" || slug === "consolidado-geral"
      ? "global"
      : rawScope === "group_consolidated" || slug.startsWith("consolidated-")
        ? "group_consolidated"
        : "unit";

  const parseOptNum = (v: unknown): number | null =>
    v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v)) ? Number(v) : null;

  return {
    id: String(raw.id ?? ""),
    group_key: String(raw.group_key ?? "implamerica") as ExecutiveGroupKey,
    slug,
    name: String(raw.name ?? ""),
    metric_mode: metricMode,
    card_scope: cardScope,
    manual_override: Boolean(raw.manual_override ?? false),
    budget_2027: Number(raw.budget_2027 ?? 0),
    budget_2026: Number(raw.budget_2026 ?? 0),
    support_areas_2027: Number(raw.support_areas_2027 ?? 0),
    support_areas_2026: Number(raw.support_areas_2026 ?? 0),
    reclamatoria_2027: Number(raw.reclamatoria_2027 ?? 0),
    reclamatoria_2026: Number(raw.reclamatoria_2026 ?? 0),
    depreciation_2027: Number(raw.depreciation_2027 ?? 0),
    depreciation_2026: Number(raw.depreciation_2026 ?? 0),
    volume_kg_2027: Number(raw.volume_kg_2027 ?? 0),
    volume_kg_2026: Number(raw.volume_kg_2026 ?? 0),
    employee_cost_2027: Number(raw.employee_cost_2027 ?? 0),
    employee_cost_2026: Number(raw.employee_cost_2026 ?? 0),
    cost_per_kg_2026_override: parseOptNum(raw.cost_per_kg_2026_override),
    cost_per_kg_2027_override: parseOptNum(raw.cost_per_kg_2027_override),
    cost_per_kg_excl_dep_2026_override: parseOptNum(raw.cost_per_kg_excl_dep_2026_override),
    cost_per_kg_excl_dep_2027_override: parseOptNum(raw.cost_per_kg_excl_dep_2027_override),
    badge_2027: String(raw.badge_2027 ?? "2027: Orçado"),
    badge_2026: String(raw.badge_2026 ?? "2026: Real. + Proj."),
    notes: raw.notes ? String(raw.notes) : null,
    sort_order: Number(raw.sort_order ?? 100),
    is_active: Boolean(raw.is_active ?? true),
    updated_by: raw.updated_by ? String(raw.updated_by) : null,
    created_at: raw.created_at ? String(raw.created_at) : undefined,
    updated_at: raw.updated_at ? String(raw.updated_at) : undefined,
  };
}

export function isUnitExecutiveCard(card: ExecutiveManualCardRecord): boolean {
  return (
    card.card_scope !== "global" &&
    card.card_scope !== "group_consolidated" &&
    card.slug !== "consolidado-geral" &&
    !card.slug.startsWith("consolidated-")
  );
}

/**
 * Resolve o card Consolidado de um grupo (soma automática das unidades ou override manual salvo).
 */
export function resolveGroupConsolidatedCard(
  groupKey: ExecutiveGroupKey,
  groupUnitCards: ExecutiveManualCardRecord[],
  savedGroupCard: ExecutiveManualCardRecord | null,
  includeTrabalhista: boolean
): {
  autoCard: ExecutiveManualCardRecord | null;
  effectiveCard: ExecutiveManualCardRecord | null;
} {
  const includedCards = groupUnitCards.filter(
    (c) => includeTrabalhista || !isTrabalhistaCard(c)
  );
  if (includedCards.length <= 1) {
    return { autoCard: null, effectiveCard: null };
  }

  const groupLabel =
    EXECUTIVE_GROUPS.find((g) => g.key === groupKey)?.label ?? groupKey;
  const hasEmp = includedCards.some((c) => c.metric_mode === "funcionario");
  const hasTon = includedCards.some((c) => c.metric_mode === "tonelada");

  const autoCard = aggregateExecutiveCards(includedCards, {
    id: `consolidated-${groupKey}`,
    groupKey,
    name: `Consolidado — ${groupLabel}`,
    metricMode: hasTon ? "tonelada" : hasEmp ? "funcionario" : "none",
    badge2027: `2027: ${includedCards.length} unidades`,
    badge2026: "2026: Consolidado",
    includeTrabalhista,
  });

  if (savedGroupCard?.manual_override) {
    return { autoCard, effectiveCard: savedGroupCard };
  }

  if (savedGroupCard) {
    return {
      autoCard,
      effectiveCard: {
        ...autoCard,
        id: savedGroupCard.id,
        cost_per_kg_2026_override: savedGroupCard.cost_per_kg_2026_override ?? null,
        cost_per_kg_2027_override: savedGroupCard.cost_per_kg_2027_override ?? null,
        cost_per_kg_excl_dep_2026_override:
          savedGroupCard.cost_per_kg_excl_dep_2026_override ?? null,
        cost_per_kg_excl_dep_2027_override:
          savedGroupCard.cost_per_kg_excl_dep_2027_override ?? null,
        notes: savedGroupCard.notes,
      },
    };
  }

  return { autoCard, effectiveCard: autoCard };
}

/**
 * Resolve o card Consolidado Geral (todos os 5 grupos ou override manual salvo).
 */
export function resolveGlobalConsolidatedCard(
  unitCards: ExecutiveManualCardRecord[],
  savedGlobalCard: ExecutiveManualCardRecord | null,
  includeTrabalhista: boolean
): {
  autoTotals: ReturnType<typeof computeGlobalTotalsFromUnitCards>;
  globalCard: ExecutiveManualCardRecord;
} {
  const autoTotals = computeGlobalTotalsFromUnitCards(unitCards, { includeTrabalhista });

  if (savedGlobalCard) {
    if (savedGlobalCard.manual_override) {
      return { autoTotals, globalCard: savedGlobalCard };
    }
    return {
      autoTotals,
      globalCard: {
        ...savedGlobalCard,
        budget_2027: autoTotals.budget2027,
        budget_2026: autoTotals.budget2026,
        depreciation_2027: autoTotals.depreciation2027,
        depreciation_2026: autoTotals.depreciation2026,
      },
    };
  }

  return {
    autoTotals,
    globalCard: {
      id: "",
      group_key: "implamerica",
      slug: "consolidado-geral",
      name: "Consolidado Geral (Todos os 5 Grupos)",
      metric_mode: "tonelada",
      card_scope: "global",
      manual_override: false,
      budget_2027: autoTotals.budget2027,
      budget_2026: autoTotals.budget2026,
      depreciation_2027: autoTotals.depreciation2027,
      depreciation_2026: autoTotals.depreciation2026,
      volume_kg_2027: 0,
      volume_kg_2026: 0,
      employee_cost_2027: 0,
      employee_cost_2026: 0,
      badge_2027: "2027: Orçado",
      badge_2026: "2026: Real. + Proj.",
      notes: null,
      sort_order: 1,
      is_active: true,
    },
  };
}

export interface SavepointVarianceResult {
  diff: number | null;
  pct: number | null;
  sentiment: "positive" | "negative" | "neutral";
}

/**
 * Calcula a diferença Savepoint − Atual (cenário 2027) e seu percentual relativo ao Savepoint.
 */
export function computeNumericSavepointVariance(
  current2027: number,
  baseline2027: number,
  favorableWhen: "lower" | "higher" = "lower"
): SavepointVarianceResult {
  if (!Number.isFinite(current2027) || !Number.isFinite(baseline2027)) {
    return { diff: null, pct: null, sentiment: "neutral" };
  }
  const diff = baseline2027 - current2027;
  const pct = baseline2027 > 0 ? diff / baseline2027 : null;
  let sentiment: "positive" | "negative" | "neutral" = "neutral";
  if (
    (pct !== null && Math.abs(pct) >= 0.0005) ||
    (baseline2027 === 0 && Math.abs(diff) >= 0.01)
  ) {
    if (favorableWhen === "lower") {
      sentiment = diff > 0 ? "positive" : "negative";
    } else {
      sentiment = diff < 0 ? "positive" : "negative";
    }
  }
  return { diff, pct, sentiment };
}

/**
 * Calcula a diferença Savepoint − Atual (cenário 2027) para taxas (ex.: R$/kg).
 */
export function computeRateSavepointVariance(
  currentRate2027: number | null,
  baselineRate2027: number | null
): SavepointVarianceResult {
  if (
    currentRate2027 === null ||
    baselineRate2027 === null ||
    !Number.isFinite(currentRate2027) ||
    !Number.isFinite(baselineRate2027)
  ) {
    return { diff: null, pct: null, sentiment: "neutral" };
  }
  const diff = baselineRate2027 - currentRate2027;
  const pct = baselineRate2027 > 0 ? diff / baselineRate2027 : null;
  let sentiment: "positive" | "negative" | "neutral" = "neutral";
  if (
    (pct !== null && Math.abs(pct) >= 0.0005) ||
    (baselineRate2027 === 0 && Math.abs(diff) >= 0.0001)
  ) {
    sentiment = diff > 0 ? "positive" : "negative";
  }
  return { diff, pct, sentiment };
}
