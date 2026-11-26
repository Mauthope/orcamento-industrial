import { ExecutiveGroupKey } from "@/types/executive-cards";

export type ComparativeEditableRowKey =
  | "toneladas"
  | "beneficio"
  | "energia"
  | "manutencao"
  | "materiais"
  | "salarios"
  | "depreciacao";

export type ComparativeRowKey = ComparativeEditableRowKey | "total" | "custo_kg";

export type ComparativeJustifications = Partial<Record<ComparativeRowKey, string>>;

export type JustificationRowUnit = "currency" | "quantity";

export interface JustificationRowItem {
  id: string;
  label: string;
  unit: JustificationRowUnit;
  value: number;
  justification: string;
}

export interface ComparativeCardRecord {
  id: string;
  group_key: ExecutiveGroupKey;
  slug: string;
  name: string;
  toneladas_2026: number;
  toneladas_2027: number;
  beneficio_2026: number;
  beneficio_2027: number;
  energia_2026: number;
  energia_2027: number;
  manutencao_2026: number;
  manutencao_2027: number;
  materiais_2026: number;
  materiais_2027: number;
  salarios_2026: number;
  salarios_2027: number;
  depreciacao_2026: number;
  depreciacao_2027: number;
  justifications: ComparativeJustifications;
  custom_rows: JustificationRowItem[];
  sort_order: number;
  is_active: boolean;
  updated_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface ComparativeCardUpsertInput {
  id?: string;
  group_key: ExecutiveGroupKey;
  slug?: string;
  name: string;
  toneladas_2026?: number;
  toneladas_2027?: number;
  beneficio_2026?: number;
  beneficio_2027?: number;
  energia_2026?: number;
  energia_2027?: number;
  manutencao_2026?: number;
  manutencao_2027?: number;
  materiais_2026?: number;
  materiais_2027?: number;
  salarios_2026?: number;
  salarios_2027?: number;
  depreciacao_2026?: number;
  depreciacao_2027?: number;
  justifications?: ComparativeJustifications;
  custom_rows: JustificationRowItem[];
  sort_order?: number;
  is_active?: boolean;
}

export interface ComparativeLineDefinition {
  key: ComparativeRowKey;
  label: string;
  kind: "kg" | "currency" | "rate";
  editable: boolean;
  favorableDirection: "higher" | "lower";
  field2026?: keyof ComparativeCardRecord;
  field2027?: keyof ComparativeCardRecord;
}

export const COMPARATIVE_LINE_DEFINITIONS: ComparativeLineDefinition[] = [
  {
    key: "toneladas",
    label: "TONELADAS PROJETADAS",
    kind: "kg",
    editable: true,
    favorableDirection: "higher",
    field2026: "toneladas_2026",
    field2027: "toneladas_2027",
  },
  {
    key: "beneficio",
    label: "BENEFÍCIO",
    kind: "currency",
    editable: true,
    favorableDirection: "lower",
    field2026: "beneficio_2026",
    field2027: "beneficio_2027",
  },
  {
    key: "energia",
    label: "4.02.04.02 - Energia Elétrica",
    kind: "currency",
    editable: true,
    favorableDirection: "lower",
    field2026: "energia_2026",
    field2027: "energia_2027",
  },
  {
    key: "manutencao",
    label: "4.02.02.01 - Manutenção Fábrica",
    kind: "currency",
    editable: true,
    favorableDirection: "lower",
    field2026: "manutencao_2026",
    field2027: "manutencao_2027",
  },
  {
    key: "materiais",
    label: "4.02.02.03 - Materiais Intermediários da Produção",
    kind: "currency",
    editable: true,
    favorableDirection: "lower",
    field2026: "materiais_2026",
    field2027: "materiais_2027",
  },
  {
    key: "salarios",
    label: "4.02.01.01 - Salários e Ordenados",
    kind: "currency",
    editable: true,
    favorableDirection: "lower",
    field2026: "salarios_2026",
    field2027: "salarios_2027",
  },
  {
    key: "depreciacao",
    label: "DEPRECIAÇÃO",
    kind: "currency",
    editable: true,
    favorableDirection: "lower",
    field2026: "depreciacao_2026",
    field2027: "depreciacao_2027",
  },
  {
    key: "total",
    label: "TOTAL",
    kind: "currency",
    editable: false,
    favorableDirection: "lower",
  },
  {
    key: "custo_kg",
    label: "R$/KG",
    kind: "rate",
    editable: false,
    favorableDirection: "lower",
  },
];

export interface ComparativeRowMetrics {
  key: ComparativeRowKey;
  label: string;
  kind: "kg" | "currency" | "rate";
  editable: boolean;
  v2026: number | null;
  v2027: number | null;
  diff: number | null;
  pct: number | null;
  sentiment: "positive" | "negative" | "neutral";
  justification: string;
}

export interface ComparativeComputedCard {
  rows: ComparativeRowMetrics[];
  total2026: number;
  total2027: number;
  toneladas2026: number;
  toneladas2027: number;
  costPerKg2026: number | null;
  costPerKg2027: number | null;
  costPerKgExclDep2026: number | null;
  costPerKgExclDep2027: number | null;
  hasAnyData: boolean;
}
