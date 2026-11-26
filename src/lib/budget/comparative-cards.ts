import { ExecutiveGroupKey } from "@/types/executive-cards";
import {
  COMPARATIVE_LINE_DEFINITIONS,
  ComparativeCardRecord,
  ComparativeComputedCard,
  ComparativeRowMetrics,
  JustificationRowItem,
} from "@/types/comparative-cards";

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

export function computeJustificationCardTotal(rows: JustificationRowItem[]): number {
  let sum = 0;
  for (const row of rows) {
    if (row.unit !== "currency") continue;
    const v = Number(row.value);
    if (Number.isFinite(v) && v > 0) {
      sum += v;
    }
  }
  return round2(sum);
}

function safeDivide(numerator: number, denominator: number): number | null {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    return null;
  }
  return numerator / denominator;
}

function computeSentiment(
  pct: number | null,
  favorableDirection: "higher" | "lower"
): "positive" | "negative" | "neutral" {
  if (pct === null || !Number.isFinite(pct) || Math.abs(pct) < 0.0005) {
    return "neutral";
  }
  if (favorableDirection === "higher") {
    return pct > 0 ? "positive" : "negative";
  }
  return pct < 0 ? "positive" : "negative";
}

export function computeComparativeCard(card: ComparativeCardRecord): ComparativeComputedCard {
  const total2026 = round2(
    card.beneficio_2026 +
      card.energia_2026 +
      card.manutencao_2026 +
      card.materiais_2026 +
      card.salarios_2026 +
      card.depreciacao_2026
  );

  const total2027 = round2(
    card.beneficio_2027 +
      card.energia_2027 +
      card.manutencao_2027 +
      card.materiais_2027 +
      card.salarios_2027 +
      card.depreciacao_2027
  );

  const costPerKg2026 = safeDivide(total2026, card.toneladas_2026);
  const costPerKg2027 = safeDivide(total2027, card.toneladas_2027);

  const totalExclDep2026 = Math.max(0, total2026 - card.depreciacao_2026);
  const totalExclDep2027 = Math.max(0, total2027 - card.depreciacao_2027);
  const costPerKgExclDep2026 = safeDivide(totalExclDep2026, card.toneladas_2026);
  const costPerKgExclDep2027 = safeDivide(totalExclDep2027, card.toneladas_2027);

  const rows: ComparativeRowMetrics[] = COMPARATIVE_LINE_DEFINITIONS.map((def) => {
    const justification = card.justifications?.[def.key] ?? "";

    if (def.key === "total") {
      const diff = total2027 - total2026;
      const pct = total2026 > 0 ? diff / total2026 : null;
      return {
        key: def.key,
        label: def.label,
        kind: def.kind,
        editable: false,
        v2026: total2026,
        v2027: total2027,
        diff,
        pct,
        sentiment: computeSentiment(pct, def.favorableDirection),
        justification,
      };
    }

    if (def.key === "custo_kg") {
      const diff =
        costPerKg2027 !== null && costPerKg2026 !== null
          ? costPerKg2027 - costPerKg2026
          : null;
      const pct =
        diff !== null && costPerKg2026 !== null && costPerKg2026 > 0
          ? diff / costPerKg2026
          : null;
      return {
        key: def.key,
        label: def.label,
        kind: def.kind,
        editable: false,
        v2026: costPerKg2026,
        v2027: costPerKg2027,
        diff,
        pct,
        sentiment: computeSentiment(pct, def.favorableDirection),
        justification,
      };
    }

    const v2026 = def.field2026 ? Number(card[def.field2026] ?? 0) : 0;
    const v2027 = def.field2027 ? Number(card[def.field2027] ?? 0) : 0;
    const diff = v2027 - v2026;
    const pct = v2026 > 0 ? diff / v2026 : null;

    return {
      key: def.key,
      label: def.label,
      kind: def.kind,
      editable: true,
      v2026,
      v2027,
      diff,
      pct,
      sentiment: computeSentiment(pct, def.favorableDirection),
      justification,
    };
  });

  const hasAnyData =
    card.toneladas_2026 > 0 ||
    card.toneladas_2027 > 0 ||
    total2026 > 0 ||
    total2027 > 0;

  return {
    rows,
    total2026,
    total2027,
    toneladas2026: card.toneladas_2026,
    toneladas2027: card.toneladas_2027,
    costPerKg2026,
    costPerKg2027,
    costPerKgExclDep2026,
    costPerKgExclDep2027,
    hasAnyData,
  };
}

export function aggregateComparativeCards(
  cards: ComparativeCardRecord[],
  options: {
    id: string;
    groupKey: ExecutiveGroupKey;
    name: string;
  }
): ComparativeCardRecord {
  let toneladas_2026 = 0;
  let toneladas_2027 = 0;
  let beneficio_2026 = 0;
  let beneficio_2027 = 0;
  let energia_2026 = 0;
  let energia_2027 = 0;
  let manutencao_2026 = 0;
  let manutencao_2027 = 0;
  let materiais_2026 = 0;
  let materiais_2027 = 0;
  let salarios_2026 = 0;
  let salarios_2027 = 0;
  let depreciacao_2026 = 0;
  let depreciacao_2027 = 0;

  for (const c of cards) {
    if (!c.is_active) continue;
    toneladas_2026 += c.toneladas_2026;
    toneladas_2027 += c.toneladas_2027;
    beneficio_2026 += c.beneficio_2026;
    beneficio_2027 += c.beneficio_2027;
    energia_2026 += c.energia_2026;
    energia_2027 += c.energia_2027;
    manutencao_2026 += c.manutencao_2026;
    manutencao_2027 += c.manutencao_2027;
    materiais_2026 += c.materiais_2026;
    materiais_2027 += c.materiais_2027;
    salarios_2026 += c.salarios_2026;
    salarios_2027 += c.salarios_2027;
    depreciacao_2026 += c.depreciacao_2026;
    depreciacao_2027 += c.depreciacao_2027;
  }

  return {
    id: options.id,
    group_key: options.groupKey,
    slug: options.id,
    name: options.name,
    toneladas_2026: round2(toneladas_2026),
    toneladas_2027: round2(toneladas_2027),
    beneficio_2026: round2(beneficio_2026),
    beneficio_2027: round2(beneficio_2027),
    energia_2026: round2(energia_2026),
    energia_2027: round2(energia_2027),
    manutencao_2026: round2(manutencao_2026),
    manutencao_2027: round2(manutencao_2027),
    materiais_2026: round2(materiais_2026),
    materiais_2027: round2(materiais_2027),
    salarios_2026: round2(salarios_2026),
    salarios_2027: round2(salarios_2027),
    depreciacao_2026: round2(depreciacao_2026),
    depreciacao_2027: round2(depreciacao_2027),
    justifications: {},
    custom_rows: [],
    sort_order: 0,
    is_active: true,
  };
}
