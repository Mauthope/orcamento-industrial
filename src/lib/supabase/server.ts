import "server-only";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { getServerEnv } from "@/lib/env";
import {
  AppUserRecord,
  EntityRecord,
  LineAllocationRecord,
  MonthlyBudgetRecord,
  UserRole,
} from "@/types/budget";

let cachedClient: SupabaseClient | null = null;

function getSupabaseServerClient(): { client: SupabaseClient; secret: string } {
  const env = getServerEnv();
  if (!cachedClient) {
    cachedClient = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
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
    sort_order: Number(raw.sort_order ?? 100),
    is_active: Boolean(raw.is_active ?? true),
    created_at: raw.created_at ? String(raw.created_at) : undefined,
    updated_at: raw.updated_at ? String(raw.updated_at) : undefined,
  };
}

function normalizeBudget(raw: Record<string, unknown>): MonthlyBudgetRecord {
  return {
    id: raw.id ? String(raw.id) : undefined,
    entity_id: String(raw.entity_id),
    year: Number(raw.year),
    month: Number(raw.month),
    semester: raw.semester !== undefined ? Number(raw.semester) : undefined,
    entry_kind: (raw.entry_kind === "budgeted" ? "budgeted" : "realized"),
    volume_kg: Number(raw.volume_kg ?? 0),
    total_expense: Number(raw.total_expense ?? 0),
    depreciation_expense: Number(raw.depreciation_expense ?? 0),
    rent_expense: Number(raw.rent_expense ?? 0),
    investment_expense: Number(raw.investment_expense ?? 0),
    improvement_expense: Number(raw.improvement_expense ?? 0),
    units_produced: Number(raw.units_produced ?? 0),
    industrialization_cost: Number(raw.industrialization_cost ?? 0),
    notes: raw.notes ? String(raw.notes) : null,
  };
}

function normalizeAllocation(raw: Record<string, unknown>): LineAllocationRecord {
  return {
    id: raw.id ? String(raw.id) : undefined,
    entity_id: String(raw.entity_id),
    year: Number(raw.year),
    semester: Number(raw.semester) === 1 ? 1 : 2,
    product_line: raw.product_line === "bb_especial" ? "bb_especial" : "bb_fertilizante",
    entry_kind: raw.entry_kind === "budgeted" ? "budgeted" : "realized",
    volume_kg: Number(raw.volume_kg ?? 0),
    total_expense: Number(raw.total_expense ?? 0),
    units_produced: Number(raw.units_produced ?? 0),
  };
}

export async function dbGetUserByUsername(username: string): Promise<AppUserRecord | null> {
  const { client, secret } = getSupabaseServerClient();
  const { data, error } = await client.rpc("rpc_get_user_by_username", {
    p_secret: secret,
    p_username: username,
  });

  if (error) throw new Error(`Erro ao consultar usuário: ${error.message}`);
  const row = Array.isArray(data) ? data[0] : null;
  if (!row) return null;

  return {
    id: String(row.id),
    username: String(row.username),
    display_name: String(row.display_name),
    role: row.role as UserRole,
    password_hash: String(row.password_hash),
    is_active: Boolean(row.is_active),
  };
}

export async function dbUpdateUserPassword(userId: string, passwordHash: string): Promise<boolean> {
  const { client, secret } = getSupabaseServerClient();
  const { data, error } = await client.rpc("rpc_update_user_password", {
    p_secret: secret,
    p_user_id: userId,
    p_password_hash: passwordHash,
  });

  if (error) throw new Error(`Erro ao atualizar senha: ${error.message}`);
  return Boolean(data);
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
  userId?: string | null
): Promise<MonthlyBudgetRecord[]> {
  const { client, secret } = getSupabaseServerClient();
  const { data, error } = await client.rpc("rpc_upsert_monthly_budgets", {
    p_secret: secret,
    p_rows: rows,
    p_user_id: userId ?? null,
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
