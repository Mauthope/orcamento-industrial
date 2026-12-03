import { CostBasis } from "@/types/budget";
import {
  ExecutiveCardComputedMetrics,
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
