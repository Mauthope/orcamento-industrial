import "server-only";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { getServerEnv } from "@/lib/env";
import { safeErrorLog } from "@/lib/security/http";
import {
  AppUserRecord,
  EntityRecord,
  LineAllocationRecord,
  MonthlyBudgetRecord,
  SessionUser,
  UserRole,
} from "@/types/budget";
import {
  ExecutiveCardScope,
  ExecutiveGroupKey,
  ExecutiveManualCardRecord,
  ExecutiveManualCardUpsertInput,
  ExecutiveMetricMode,
} from "@/types/executive-cards";
import {
  ComparativeCardRecord,
  ComparativeCardUpsertInput,
  ComparativeJustifications,
  JustificationRowItem,
} from "@/types/comparative-cards";

let cachedClient: SupabaseClient | null = null;

function getSupabaseServerClient(): { client: SupabaseClient; secret: string } {
  const env = getServerEnv();
  if (!cachedClient) {
    const apiKey = env.SUPABASE_SECRET_KEY || env.SUPABASE_PUBLISHABLE_KEY;
    cachedClient = createClient(env.SUPABASE_URL, apiKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return { client: cachedClient, secret: env.APP_DB_SECRET };
}

function normalizeEntity(raw: Record<string, unknown>): EntityRecord {
  return {
    id: String(raw.id),
    slug: String(raw.slug),
    name: String(raw.name),
    entity_type: raw.entity_type as EntityRecord["entity_type"],
    product_line: raw.product_line as EntityRecord["product_line"],
    volume_source_entity_id: raw.volume_source_entity_id ? String(raw.volume_source_entity_id) : null,
    tracks_units: Boolean(raw.tracks_units),
    tracks_industrialization: Boolean(raw.tracks_industrialization),
    industrialization_label: String(raw.industrialization_label ?? "Industrialização de Big Bag"),
    pis_cofins_rate: Number(raw.pis_cofins_rate ?? 0.0925),
    tracks_rent: Boolean(raw.tracks_rent),
    tracks_investment: Boolean(raw.tracks_investment),
    tracks_employee_cost: Boolean(raw.tracks_employee_cost),
    sort_order: Number(raw.sort_order ?? 100),
    is_active: Boolean(raw.is_active ?? true),
    created_at: raw.created_at ? String(raw.created_at) : undefined,
    updated_at: raw.updated_at ? String(raw.updated_at) : undefined,
  };
}

function normalizeBudget(raw: Record<string, unknown>): MonthlyBudgetRecord {
  const rawKind = String(raw.entry_kind ?? "realized");
  const isProjected = Boolean(raw.is_projected) || rawKind === "projected";
  const entryKind: MonthlyBudgetRecord["entry_kind"] = isProjected
    ? "projected"
    : rawKind === "budgeted"
      ? "budgeted"
      : "realized";

  return {
    id: raw.id ? String(raw.id) : undefined,
    entity_id: String(raw.entity_id),
    year: Number(raw.year),
    month: Number(raw.month),
    semester: raw.semester !== undefined ? Number(raw.semester) : undefined,
    entry_kind: entryKind,
    is_projected: isProjected,
    volume_kg: Number(raw.volume_kg ?? 0),
    total_expense: Number(raw.total_expense ?? 0),
    depreciation_expense: Number(raw.depreciation_expense ?? 0),
    rent_expense: Number(raw.rent_expense ?? 0),
    investment_expense: Number(raw.investment_expense ?? 0),
    improvement_expense: Number(raw.improvement_expense ?? 0),
    units_produced: Number(raw.units_produced ?? 0),
    industrialization_cost: Number(raw.industrialization_cost ?? 0),
    budgeted_reference_expense: Number(raw.budgeted_reference_expense ?? 0),
    budgeted_reference_volume_kg: Number(raw.budgeted_reference_volume_kg ?? 0),
    employee_cost: Number(raw.employee_cost ?? 0),
    budgeted_reference_employee_cost: Number(raw.budgeted_reference_employee_cost ?? 0),
    notes: raw.notes ? String(raw.notes) : null,
  };
}

function normalizeAllocation(raw: Record<string, unknown>): LineAllocationRecord {
  const rawKind = String(raw.entry_kind ?? "realized");
  const entryKind: LineAllocationRecord["entry_kind"] =
    rawKind === "projected" ? "projected" : rawKind === "budgeted" ? "budgeted" : "realized";

  return {
    id: raw.id ? String(raw.id) : undefined,
    entity_id: String(raw.entity_id),
    year: Number(raw.year),
    semester: Number(raw.semester) === 1 ? 1 : 2,
    product_line: raw.product_line === "bb_especial" ? "bb_especial" : "bb_fertilizante",
    entry_kind: entryKind,
    volume_kg: Number(raw.volume_kg ?? 0),
    total_expense: Number(raw.total_expense ?? 0),
    units_produced: Number(raw.units_produced ?? 0),
  };
}

export async function dbGetUserByUsername(username: string): Promise<AppUserRecord | null> {
  const { client, secret } = getSupabaseServerClient();
  const { data, error } = await client.rpc("rpc_get_user_for_login", {
    p_secret: secret,
    p_username: username,
  });

  if (error) throw new Error(`Erro ao consultar usuário: ${error.message}`);
  const row = Array.isArray(data) ? (data[0] as Record<string, unknown> | undefined) : null;
  if (!row) return null;

  return {
    id: String(row.id),
    username: String(row.username),
    display_name: String(row.display_name),
    role: row.role as UserRole,
    password_hash: String(row.password_hash),
    is_active: Boolean(row.is_active),
    session_version: Number(row.session_version ?? 1),
  };
}

export async function dbUpdateUserPassword(
  userId: string,
  passwordHash: string
): Promise<number | null> {
  const { client, secret } = getSupabaseServerClient();
  const { data, error } = await client.rpc("rpc_rotate_user_password", {
    p_secret: secret,
    p_user_id: userId,
    p_password_hash: passwordHash,
  });

  if (error) throw new Error(`Erro ao atualizar senha: ${error.message}`);
  return typeof data === "number" ? data : null;
}

export async function dbCreateSession(params: {
  jti: string;
  userId: string;
  sessionVersion: number;
  expiresAt: string;
}): Promise<void> {
  const { client, secret } = getSupabaseServerClient();
  const { error } = await client.rpc("rpc_create_session", {
    p_secret: secret,
    p_jti: params.jti,
    p_user_id: params.userId,
    p_session_version: params.sessionVersion,
    p_expires_at: params.expiresAt,
  });

  if (error) throw new Error(`Erro ao registrar sessão: ${error.message}`);
}

export async function dbValidateSession(params: {
  jti: string;
  userId: string;
  sessionVersion: number;
}): Promise<SessionUser | null> {
  const { client, secret } = getSupabaseServerClient();
  const { data, error } = await client.rpc("rpc_validate_session", {
    p_secret: secret,
    p_jti: params.jti,
    p_user_id: params.userId,
    p_session_version: params.sessionVersion,
  });

  if (error) throw new Error(`Erro ao validar sessão: ${error.message}`);
  const row = Array.isArray(data) ? (data[0] as Record<string, unknown> | undefined) : null;
  if (!row) return null;

  return {
    userId: String(row.id),
    username: String(row.username),
    displayName: String(row.display_name),
    role: row.role as UserRole,
  };
}

export async function dbRevokeSession(jti: string): Promise<void> {
  const { client, secret } = getSupabaseServerClient();
  const { error } = await client.rpc("rpc_revoke_session", {
    p_secret: secret,
    p_jti: jti,
  });

  if (error) throw new Error(`Erro ao revogar sessão: ${error.message}`);
}

export async function dbCheckRateLimit(params: {
  bucketKey: string;
  maxHits: number;
  windowSeconds: number;
}): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number }> {
  const { client, secret } = getSupabaseServerClient();
  const { data, error } = await client.rpc("rpc_check_rate_limit", {
    p_secret: secret,
    p_bucket_key: params.bucketKey,
    p_max_hits: params.maxHits,
    p_window_seconds: params.windowSeconds,
  });

  if (error) throw new Error(`Erro ao verificar limite de taxa: ${error.message}`);
  const row = Array.isArray(data) ? (data[0] as Record<string, unknown> | undefined) : null;
  if (!row) {
    return { allowed: false, remaining: 0, retryAfterSeconds: params.windowSeconds };
  }

  return {
    allowed: Boolean(row.allowed),
    remaining: Number(row.remaining ?? 0),
    retryAfterSeconds: Math.max(1, Number(row.retry_after_seconds ?? params.windowSeconds)),
  };
}

export async function dbClearRateLimit(bucketKey: string): Promise<void> {
  const { client, secret } = getSupabaseServerClient();
  const { error } = await client.rpc("rpc_clear_rate_limit", {
    p_secret: secret,
    p_bucket_key: bucketKey,
  });

  if (error) {
    safeErrorLog("clear_rate_limit", error);
  }
}

export async function dbWriteAuditLog(params: {
  actorUserId?: string | null;
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  ipHash?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    const { client, secret } = getSupabaseServerClient();
    const { error } = await client.rpc("rpc_write_audit_log", {
      p_secret: secret,
      p_actor_user_id: params.actorUserId ?? null,
      p_action: params.action,
      p_target_type: params.targetType ?? null,
      p_target_id: params.targetId ?? null,
      p_ip_hash: params.ipHash ?? null,
      p_metadata: params.metadata ?? {},
    });
    if (error) safeErrorLog("audit_log", error);
  } catch (err) {
    safeErrorLog("audit_log", err);
  }
}

export async function dbListEntities(includeInactive = false): Promise<EntityRecord[]> {
  const { client, secret } = getSupabaseServerClient();
  const { data, error } = await client.rpc("rpc_list_entities", {
    p_secret: secret,
    p_include_inactive: includeInactive,
  });

  if (error) throw new Error(`Erro ao listar entidades: ${error.message}`);
  return (Array.isArray(data) ? data : []).map((row) => normalizeEntity(row as Record<string, unknown>));
}

export interface UpsertEntityPayload {
  id?: string;
  slug?: string;
  name: string;
  entity_type: EntityRecord["entity_type"];
  product_line: EntityRecord["product_line"];
  volume_source_entity_id?: string | null;
  tracks_units: boolean;
  tracks_industrialization: boolean;
  industrialization_label?: string;
  pis_cofins_rate?: number;
  tracks_rent: boolean;
  tracks_investment: boolean;
  sort_order?: number;
  is_active?: boolean;
}

export async function dbUpsertEntity(payload: UpsertEntityPayload): Promise<EntityRecord> {
  const { client, secret } = getSupabaseServerClient();
  const { data, error } = await client.rpc("rpc_upsert_entity", {
    p_secret: secret,
    p_payload: payload,
  });

  if (error) throw new Error(`Erro ao salvar entidade: ${error.message}`);
  return normalizeEntity((data ?? {}) as Record<string, unknown>);
}

export async function dbListBudgets(years?: number[]): Promise<MonthlyBudgetRecord[]> {
  const { client, secret } = getSupabaseServerClient();
  const { data, error } = await client.rpc("rpc_list_budgets", {
    p_secret: secret,
    p_years: years && years.length > 0 ? years : null,
  });

  if (error) throw new Error(`Erro ao listar lançamentos: ${error.message}`);
  return (Array.isArray(data) ? data : []).map((row) => normalizeBudget(row as Record<string, unknown>));
}

export async function dbUpsertMonthlyBudgets(
  rows: MonthlyBudgetRecord[],
  userId: string
): Promise<MonthlyBudgetRecord[]> {
  const { client, secret } = getSupabaseServerClient();
  const { data, error } = await client.rpc("rpc_upsert_monthly_budgets", {
    p_secret: secret,
    p_rows: rows,
    p_user_id: userId,
  });

  if (error) throw new Error(`Erro ao salvar lançamentos mensais: ${error.message}`);
  return (Array.isArray(data) ? data : []).map((row) => normalizeBudget(row as Record<string, unknown>));
}

export async function dbListLineAllocations(years?: number[]): Promise<LineAllocationRecord[]> {
  const { client, secret } = getSupabaseServerClient();
  const { data, error } = await client.rpc("rpc_list_line_allocations", {
    p_secret: secret,
    p_years: years && years.length > 0 ? years : null,
  });

  if (error) throw new Error(`Erro ao listar rateios de linha: ${error.message}`);
  return (Array.isArray(data) ? data : []).map((row) => normalizeAllocation(row as Record<string, unknown>));
}

export async function dbUpsertLineAllocations(rows: LineAllocationRecord[]): Promise<LineAllocationRecord[]> {
  const { client, secret } = getSupabaseServerClient();
  const { data, error } = await client.rpc("rpc_upsert_line_allocations", {
    p_secret: secret,
    p_rows: rows,
  });

  if (error) throw new Error(`Erro ao salvar rateios de linha: ${error.message}`);
  return (Array.isArray(data) ? data : []).map((row) => normalizeAllocation(row as Record<string, unknown>));
}

function normalizeExecutiveCard(raw: Record<string, unknown>): ExecutiveManualCardRecord {
  const rawMode = String(raw.metric_mode ?? "tonelada");
  const metricMode: ExecutiveMetricMode =
    rawMode === "funcionario" ? "funcionario" : rawMode === "none" ? "none" : "tonelada";
  const slug = String(raw.slug);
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
    id: String(raw.id),
    group_key: String(raw.group_key) as ExecutiveGroupKey,
    slug,
    name: String(raw.name),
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

export async function dbListExecutiveManualCards(
  includeInactive = false
): Promise<ExecutiveManualCardRecord[]> {
  const { client, secret } = getSupabaseServerClient();
  const { data, error } = await client.rpc("rpc_list_executive_manual_cards", {
    p_secret: secret,
    p_include_inactive: includeInactive,
  });

  if (error) throw new Error(`Erro ao listar quadros manuais: ${error.message}`);
  return (Array.isArray(data) ? data : []).map((row) =>
    normalizeExecutiveCard(row as Record<string, unknown>)
  );
}

export async function dbUpsertExecutiveManualCards(
  actorUserId: string,
  cards: ExecutiveManualCardUpsertInput[]
): Promise<ExecutiveManualCardRecord[]> {
  const { client, secret } = getSupabaseServerClient();
  const { data, error } = await client.rpc("rpc_upsert_executive_manual_cards", {
    p_secret: secret,
    p_actor_user_id: actorUserId,
    p_cards: cards,
  });

  if (error) throw new Error(`Erro ao salvar quadros manuais: ${error.message}`);
  return (Array.isArray(data) ? data : []).map((row) =>
    normalizeExecutiveCard(row as Record<string, unknown>)
  );
}

function normalizeJustifications(raw: unknown): ComparativeJustifications {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const result: ComparativeJustifications = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === "string" && v.trim().length > 0) {
      (result as Record<string, string>)[k] = v;
    }
  }
  return result;
}

function normalizeCustomRows(raw: unknown): JustificationRowItem[] {
  if (!Array.isArray(raw)) return [];
  const rows: JustificationRowItem[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const rawValue = Number(rec.value ?? 0);
    rows.push({
      id: typeof rec.id === "string" && rec.id.trim() ? rec.id.trim() : `row-${i + 1}`,
      label: typeof rec.label === "string" ? rec.label : "",
      unit: rec.unit === "quantity" ? "quantity" : "currency",
      value: Number.isFinite(rawValue) && rawValue >= 0 ? rawValue : 0,
      justification: typeof rec.justification === "string" ? rec.justification : "",
    });
  }
  return rows;
}

function normalizeComparativeCard(row: Record<string, unknown>): ComparativeCardRecord {
  return {
    id: String(row.id ?? ""),
    group_key: String(row.group_key ?? "big_bag") as ExecutiveGroupKey,
    slug: String(row.slug ?? ""),
    name: String(row.name ?? ""),
    toneladas_2026: Number(row.toneladas_2026 ?? 0),
    toneladas_2027: Number(row.toneladas_2027 ?? 0),
    beneficio_2026: Number(row.beneficio_2026 ?? 0),
    beneficio_2027: Number(row.beneficio_2027 ?? 0),
    energia_2026: Number(row.energia_2026 ?? 0),
    energia_2027: Number(row.energia_2027 ?? 0),
    manutencao_2026: Number(row.manutencao_2026 ?? 0),
    manutencao_2027: Number(row.manutencao_2027 ?? 0),
    materiais_2026: Number(row.materiais_2026 ?? 0),
    materiais_2027: Number(row.materiais_2027 ?? 0),
    salarios_2026: Number(row.salarios_2026 ?? 0),
    salarios_2027: Number(row.salarios_2027 ?? 0),
    depreciacao_2026: Number(row.depreciacao_2026 ?? 0),
    depreciacao_2027: Number(row.depreciacao_2027 ?? 0),
    justifications: normalizeJustifications(row.justifications),
    custom_rows: normalizeCustomRows(row.custom_rows),
    sort_order: Number(row.sort_order ?? 100),
    is_active: Boolean(row.is_active ?? true),
    updated_by: row.updated_by ? String(row.updated_by) : null,
    created_at: row.created_at ? String(row.created_at) : undefined,
    updated_at: row.updated_at ? String(row.updated_at) : undefined,
  };
}

export async function dbListComparativeCards(
  includeInactive = false
): Promise<ComparativeCardRecord[]> {
  const { client, secret } = getSupabaseServerClient();
  const { data, error } = await client.rpc("rpc_list_comparative_cards", {
    p_secret: secret,
    p_include_inactive: includeInactive,
  });

  if (error) throw new Error(`Erro ao listar quadros comparativos: ${error.message}`);
  return (Array.isArray(data) ? data : []).map((row) =>
    normalizeComparativeCard(row as Record<string, unknown>)
  );
}

export async function dbUpsertComparativeCards(
  actorUserId: string,
  cards: ComparativeCardUpsertInput[]
): Promise<ComparativeCardRecord[]> {
  const { client, secret } = getSupabaseServerClient();
  const { data, error } = await client.rpc("rpc_upsert_comparative_cards", {
    p_secret: secret,
    p_actor_user_id: actorUserId,
    p_cards: cards,
  });

  if (error) throw new Error(`Erro ao salvar quadros comparativos: ${error.message}`);
  return (Array.isArray(data) ? data : []).map((row) =>
    normalizeComparativeCard(row as Record<string, unknown>)
  );
}
