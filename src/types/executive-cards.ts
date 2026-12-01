export type ExecutiveGroupKey =
  | "big_bag"
  | "implamerica"
  | "curitiba"
  | "xaxim"
  | "areas_apoio";

export type ExecutiveMetricMode = "tonelada" | "funcionario" | "none";

export type ExecutiveCardScope = "unit" | "global";

export interface ExecutiveManualCardRecord {
  id: string;
  group_key: ExecutiveGroupKey;
  slug: string;
  name: string;
  metric_mode: ExecutiveMetricMode;
  card_scope?: ExecutiveCardScope;
  budget_2027: number;
  budget_2026: number;
  support_areas_2027?: number;
  support_areas_2026?: number;
  depreciation_2027: number;
  depreciation_2026: number;
  volume_kg_2027: number;
  volume_kg_2026: number;
  employee_cost_2027: number;
  employee_cost_2026: number;
  badge_2027: string;
  badge_2026: string;
  notes: string | null;
  sort_order: number;
  is_active: boolean;
  updated_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface ExecutiveManualCardUpsertInput {
  id?: string;
  group_key: ExecutiveGroupKey;
  slug?: string;
  name: string;
  metric_mode: ExecutiveMetricMode;
  card_scope?: ExecutiveCardScope;
  budget_2027: number;
  budget_2026: number;
  support_areas_2027?: number;
  support_areas_2026?: number;
  depreciation_2027: number;
  depreciation_2026: number;
  volume_kg_2027: number;
  volume_kg_2026: number;
  employee_cost_2027: number;
  employee_cost_2026: number;
  badge_2027?: string;
  badge_2026?: string;
  notes?: string | null;
  sort_order?: number;
  is_active?: boolean;
}

export interface ExecutiveDeltaPair {
  v2027: number;
  v2026: number;
  diff: number;
  pct: number | null;
  sentiment: "positive" | "negative" | "neutral";
}

export interface ExecutiveRatePair {
  v2027: number | null;
  v2026: number | null;
  diff: number | null;
  pct: number | null;
  sentiment: "positive" | "negative" | "neutral";
}

export interface ExecutiveCardComputedMetrics {
  budget: ExecutiveDeltaPair;
  supportAreas: ExecutiveDeltaPair;
  depreciation: ExecutiveDeltaPair;
  volumeKg: ExecutiveDeltaPair;
  employeeCost: ExecutiveDeltaPair;
  costPerKg: ExecutiveRatePair;
  costPerKgExclDep: ExecutiveRatePair;
  hasAnyData: boolean;
}

export interface ExecutiveGroupMeta {
  key: ExecutiveGroupKey;
  label: string;
  shortSubtitle: string;
  accent: "sky" | "indigo" | "emerald" | "amber" | "violet";
  defaultMetricMode: ExecutiveMetricMode;
}

export const TRABALHISTA_CARD_SLUG = "orcamento-melhoria-reclamatoria-trabalhista";

export function isTrabalhistaCard(
  card: Pick<ExecutiveManualCardRecord, "slug" | "name">
): boolean {
  return card.slug === TRABALHISTA_CARD_SLUG;
}

export const EXECUTIVE_GROUPS: ExecutiveGroupMeta[] = [
  {
    key: "big_bag",
    label: "Big Bag",
    shortSubtitle: "Beltrão · Piraquara · Esplanada · Terceiros",
    accent: "sky",
    defaultMetricMode: "tonelada",
  },
  {
    key: "implamerica",
    label: "Implamerica",
    shortSubtitle: "Unidade Manaus (validada)",
    accent: "indigo",
    defaultMetricMode: "tonelada",
  },
  {
    key: "curitiba",
    label: "Curitiba",
    shortSubtitle: "Grass · Agro · Tecido",
    accent: "emerald",
    defaultMetricMode: "tonelada",
  },
  {
    key: "xaxim",
    label: "Xaxim",
    shortSubtitle: "Fábrica 1/3 · Fábrica 2",
    accent: "amber",
    defaultMetricMode: "tonelada",
  },
  {
    key: "areas_apoio",
    label: "Áreas de apoio",
    shortSubtitle: "Logística · Expedição · Apontamento · PCP · Clicheria · Lean · Gerais 1,2,3 · Reclamatória Trabalhista",
    accent: "violet",
    defaultMetricMode: "funcionario",
  },
];
