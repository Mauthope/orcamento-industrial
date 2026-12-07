export type ExecutiveGroupKey =
  | "big_bag"
  | "implamerica"
  | "curitiba"
  | "xaxim"
  | "areas_apoio";

export type ExecutiveMetricMode = "tonelada" | "funcionario" | "none";

export type ExecutiveCardScope = "unit" | "global" | "group_consolidated";

export interface ExecutiveManualCardRecord {
  id: string;
  group_key: ExecutiveGroupKey;
  slug: string;
  name: string;
  metric_mode: ExecutiveMetricMode;
  card_scope?: ExecutiveCardScope;
  manual_override?: boolean;
  budget_2027: number;
  budget_2026: number;
  support_areas_2027?: number;
  support_areas_2026?: number;
  reclamatoria_2027?: number;
  reclamatoria_2026?: number;
  depreciation_2027: number;
  depreciation_2026: number;
  volume_kg_2027: number;
  volume_kg_2026: number;
  employee_cost_2027: number;
  employee_cost_2026: number;
  cost_per_kg_2026_override?: number | null;
  cost_per_kg_2027_override?: number | null;
  cost_per_kg_excl_dep_2026_override?: number | null;
  cost_per_kg_excl_dep_2027_override?: number | null;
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
  manual_override?: boolean;
  budget_2027: number;
  budget_2026: number;
  support_areas_2027?: number;
  support_areas_2026?: number;
  reclamatoria_2027?: number;
  reclamatoria_2026?: number;
  depreciation_2027: number;
  depreciation_2026: number;
  volume_kg_2027: number;
  volume_kg_2026: number;
  employee_cost_2027: number;
  employee_cost_2026: number;
  cost_per_kg_2026_override?: number | null;
  cost_per_kg_2027_override?: number | null;
  cost_per_kg_excl_dep_2026_override?: number | null;
  cost_per_kg_excl_dep_2027_override?: number | null;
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
  reclamatoria: ExecutiveDeltaPair;
  depreciation: ExecutiveDeltaPair;
  volumeKg: ExecutiveDeltaPair;
  employeeCost: ExecutiveDeltaPair;
  costPerKg: ExecutiveRatePair;
  costPerKgExclDep: ExecutiveRatePair;
  hasAnyData: boolean;
}

export interface ExecutiveCardBaselineSnapshot {
  slug: string;
  label: string;
  cards: ExecutiveManualCardRecord[];
  created_at: string;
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

export interface GroupVisualTheme {
  activeCard: string;
  idleIcon: string;
  consolidatedCard: string;
  consolidatedHeader: string;
  consolidatedIcon: string;
}

export const GROUP_VISUAL_THEMES: Record<ExecutiveGroupKey, GroupVisualTheme> = {
  big_bag: {
    activeCard:
      "bg-gradient-to-br from-[#0369A1]/95 via-[#0284C7]/90 to-[#06B6D4]/88 backdrop-blur-xl text-white border-[#38BDF8]/65 shadow-[0_24px_56px_-14px_rgba(2,132,199,0.45)] ring-2 ring-[#22D3EE]/50",
    idleIcon:
      "bg-gradient-to-br from-[#0284C7] to-[#22D3EE] text-white ring-2 ring-white/80 shadow-[0_8px_18px_-6px_rgba(2,132,199,0.45)]",
    consolidatedCard: "ring-1 ring-[#38BDF8]/55",
    consolidatedHeader:
      "bg-gradient-to-r from-[#0369A1] via-[#0284C7] to-[#06B6D4] border-[#7DD3FC]/40 text-white",
    consolidatedIcon:
      "bg-gradient-to-br from-[#38BDF8] to-[#0284C7] shadow-[0_8px_18px_-4px_rgba(56,189,248,0.45)]",
  },
  implamerica: {
    activeCard:
      "glass-navy text-white border-[#60A5FA]/55 ring-2 ring-[#3B82F6]/45",
    idleIcon:
      "bg-gradient-to-br from-[#07163E] to-[#1D4ED8] text-white ring-2 ring-white/80 shadow-[0_8px_18px_-6px_rgba(15,43,123,0.45)]",
    consolidatedCard: "ring-1 ring-[#60A5FA]/45",
    consolidatedHeader: "glass-navy border-[#7DD3FC]/25 text-white",
    consolidatedIcon:
      "bg-gradient-to-br from-[#00D2FF] to-[#2563EB] shadow-[0_8px_18px_-4px_rgba(0,210,255,0.45)]",
  },
  curitiba: {
    activeCard:
      "bg-gradient-to-br from-[#062E2C]/92 via-[#0F4C4A]/88 to-[#0F766E]/88 backdrop-blur-xl text-white border-[#2DD4BF]/50 shadow-[0_24px_56px_-14px_rgba(4,47,46,0.45)] ring-2 ring-[#2DD4BF]/45",
    idleIcon:
      "bg-gradient-to-br from-[#0F766E] to-[#2DD4BF] text-white ring-2 ring-white/80 shadow-[0_8px_18px_-6px_rgba(13,148,136,0.45)]",
    consolidatedCard: "ring-1 ring-[#2DD4BF]/50",
    consolidatedHeader:
      "bg-gradient-to-r from-[#062E2C] via-[#0F4C4A] to-[#0F766E] border-[#2DD4BF]/35 text-white",
    consolidatedIcon:
      "bg-gradient-to-br from-[#2DD4BF] to-[#0F766E] shadow-[0_8px_18px_-4px_rgba(45,212,191,0.45)]",
  },
  xaxim: {
    activeCard:
      "bg-gradient-to-br from-[#451A03]/94 via-[#92400E]/88 to-[#B45309]/86 backdrop-blur-xl text-white border-amber-300/55 shadow-[0_24px_56px_-14px_rgba(120,53,15,0.45)] ring-2 ring-amber-400/50",
    idleIcon:
      "bg-gradient-to-br from-[#B45309] to-[#F59E0B] text-white ring-2 ring-white/80 shadow-[0_8px_18px_-6px_rgba(180,83,9,0.45)]",
    consolidatedCard: "ring-1 ring-amber-400/50",
    consolidatedHeader:
      "bg-gradient-to-r from-[#451A03] via-[#92400E] to-[#B45309] border-amber-300/35 text-white",
    consolidatedIcon:
      "bg-gradient-to-br from-[#FBBF24] to-[#B45309] shadow-[0_8px_18px_-4px_rgba(245,158,11,0.45)]",
  },
  areas_apoio: {
    activeCard:
      "bg-gradient-to-br from-[#4C1D95]/95 via-[#6D28D9]/90 to-[#9333EA]/88 backdrop-blur-xl text-white border-purple-300/60 shadow-[0_24px_56px_-14px_rgba(109,40,217,0.48)] ring-2 ring-purple-400/50",
    idleIcon:
      "bg-gradient-to-br from-[#6D28D9] to-[#A855F7] text-white ring-2 ring-white/80 shadow-[0_8px_18px_-6px_rgba(124,58,237,0.48)]",
    consolidatedCard: "ring-1 ring-purple-400/55",
    consolidatedHeader:
      "bg-gradient-to-r from-[#4C1D95] via-[#6D28D9] to-[#9333EA] border-purple-300/40 text-white",
    consolidatedIcon:
      "bg-gradient-to-br from-[#C084FC] to-[#7C3AED] shadow-[0_8px_18px_-4px_rgba(168,85,247,0.45)]",
  },
};
