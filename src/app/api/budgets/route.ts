import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth/session";
import {
  dbCheckRateLimit,
  dbListBudgets,
  dbListEntities,
  dbListLineAllocations,
  dbUpsertLineAllocations,
  dbUpsertMonthlyBudgets,
  dbWriteAuditLog,
} from "@/lib/supabase/server";
import { getEquivalentBaseline, getSemesterMonths } from "@/lib/budget/calculations";
import { defaultForecastProvider } from "@/lib/budget/forecasting";
import { assertSameOrigin, getClientIpHash, safeErrorLog } from "@/lib/security/http";
import { EntryKind, LineAllocationRecord, MonthlyBudgetRecord } from "@/types/budget";

const nonNegativeAmount = z.coerce.number().finite().min(0).max(999_999_999_999);

const getSchema = z.object({
  entityId: z.string().uuid(),
  year: z.coerce.number().int().min(2026).max(2100).default(2026),
  semester: z.coerce.number().int().min(1).max(2).default(2),
});

const monthRowSchema = z.object({
  month: z.coerce.number().int().min(1).max(12),
  entry_kind: z.enum(["realized", "projected", "budgeted"]),
  volume_kg: nonNegativeAmount,
  total_expense: nonNegativeAmount,
  depreciation_expense: nonNegativeAmount.default(0),
  rent_expense: nonNegativeAmount.default(0),
  investment_expense: nonNegativeAmount.default(0),
  improvement_expense: nonNegativeAmount.default(0),
  units_produced: nonNegativeAmount.default(0),
  industrialization_cost: nonNegativeAmount.default(0),
  employee_cost: nonNegativeAmount.optional(),
  budgeted_reference_expense: nonNegativeAmount.optional(),
  notes: z.string().max(400).nullable().optional(),
});

const allocationSchema = z.object({
  product_line: z.enum(["bb_especial", "bb_fertilizante"]),
  volume_kg: nonNegativeAmount,
  total_expense: nonNegativeAmount,
  units_produced: nonNegativeAmount,
});

const putSchema = z.object({
  entityId: z.string().uuid(),
  year: z.coerce.number().int().min(2026).max(2100),
  semester: z.coerce.number().int().min(1).max(2),
  rows: z.array(monthRowSchema).length(6),
  allocations: z.array(allocationSchema).max(2).optional(),
});

function createDefaultMonth(
  entityId: string,
  year: number,
  month: number,
  entryKind: EntryKind
): MonthlyBudgetRecord {
  return {
    entity_id: entityId,
    year,
    month,
    entry_kind: entryKind,
    is_projected: entryKind === "projected",
    volume_kg: 0,
    total_expense: 0,
    depreciation_expense: 0,
    rent_expense: 0,
    investment_expense: 0,
    improvement_expense: 0,
    units_produced: 0,
    industrialization_cost: 0,
    budgeted_reference_expense: 0,
    notes: null,
  };
}

export async function GET(request: NextRequest) {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const sp = request.nextUrl.searchParams;
    const parsed = getSchema.safeParse({
      entityId: sp.get("entityId"),
      year: sp.get("year") ?? undefined,
      semester: sp.get("semester") ?? undefined,
    });

    if (!parsed.success) {
      return NextResponse.json({ error: "Parâmetros de consulta inválidos." }, { status: 400 });
    }

    const { entityId, year, semester } = parsed.data;
    const sem = semester === 1 ? 1 : 2;
    const eq = getEquivalentBaseline(year, sem);
    const months = getSemesterMonths(sem);

    const [entities, budgets, allocations] = await Promise.all([
      dbListEntities(false),
      dbListBudgets(),
      dbListLineAllocations(),
    ]);

    const entity = entities.find((e) => e.id === entityId);
    if (!entity) {
      return NextResponse.json({ error: "Entidade não encontrada." }, { status: 404 });
    }

    const defaultKind: EntryKind = year > 2026 ? "budgeted" : "realized";

    const currentRows = months.map((m) => {
      const found = budgets.find((b) => b.entity_id === entityId && b.year === year && b.month === m);
      return found ?? createDefaultMonth(entityId, year, m, defaultKind);
    });

    const hasPriorYear = budgets.some((b) => b.entity_id === entityId && b.year === eq.year);
    const useSameYearBudgetRef =
      year === 2026 &&
      !hasPriorYear &&
      currentRows.some((r) => (r.budgeted_reference_expense ?? 0) > 0);

    const equivalentRows = months.map((m) => {
      if (useSameYearBudgetRef) {
        const curr = currentRows.find((r) => r.month === m);
        return {
          ...(curr ?? createDefaultMonth(entityId, year, m, "budgeted")),
          entry_kind: "budgeted" as const,
          is_projected: false,
          total_expense: curr?.budgeted_reference_expense ?? 0,
        };
      }
      const found = budgets.find((b) => b.entity_id === entityId && b.year === eq.year && b.month === m);
      return found ?? createDefaultMonth(entityId, eq.year, m, "realized");
    });

    const effectiveEqYear = useSameYearBudgetRef ? year : eq.year;
    const equivalentCustomLabel = useSameYearBudgetRef ? `Orç. ${sem}º/26` : undefined;

    const suggestion = defaultForecastProvider.generateSemesterSuggestion({
      entity,
      targetYear: year,
      targetSemester: sem,
      allBudgets: budgets,
      allAllocations: allocations,
    });

    const volumeSourceEntity = entity.volume_source_entity_id
      ? entities.find((e) => e.id === entity.volume_source_entity_id) ?? null
      : null;

    const sourceSuggestedRows = volumeSourceEntity
      ? defaultForecastProvider.generateSemesterSuggestion({
          entity: volumeSourceEntity,
          targetYear: year,
          targetSemester: sem,
          allBudgets: budgets,
          allAllocations: allocations,
        }).suggestedRows
      : null;

    const resolvedVolumeCurrent: Record<number, number> = {};
    const resolvedVolumeEquivalent: Record<number, number> = {};
    const resolvedVolumeSuggested: Record<number, number> = {};

    for (const m of months) {
      if (entity.volume_source_entity_id) {
        const srcCurr = budgets.find(
          (b) => b.entity_id === entity.volume_source_entity_id && b.year === year && b.month === m
        );
        const srcEq = budgets.find(
          (b) =>
            b.entity_id === entity.volume_source_entity_id &&
            b.year === effectiveEqYear &&
            b.month === m
        );
        const srcSug = sourceSuggestedRows?.find((r) => r.month === m)?.volume_kg ?? 0;
        resolvedVolumeCurrent[m] = srcCurr?.volume_kg ?? 0;
        resolvedVolumeEquivalent[m] = srcEq?.volume_kg ?? 0;
        resolvedVolumeSuggested[m] = (srcCurr?.volume_kg ?? 0) > 0 ? (srcCurr?.volume_kg ?? 0) : srcSug;
      } else {
        resolvedVolumeCurrent[m] = currentRows.find((r) => r.month === m)?.volume_kg ?? 0;
        resolvedVolumeEquivalent[m] = equivalentRows.find((r) => r.month === m)?.volume_kg ?? 0;
        resolvedVolumeSuggested[m] = suggestion.suggestedRows.find((r) => r.month === m)?.volume_kg ?? 0;
      }
    }

    const entityAllocations = allocations.filter(
      (a) => a.entity_id === entityId && a.year === year && a.semester === sem
    );

    return NextResponse.json({
      entity,
      volumeSourceEntity,
      year,
      semester: sem,
      equivalentYear: effectiveEqYear,
      equivalentSemester: eq.semester,
      equivalentCustomLabel,
      currentRows,
      equivalentRows,
      resolvedVolumeCurrent,
      resolvedVolumeEquivalent,
      resolvedVolumeSuggested,
      allocations: entityAllocations,
      isUninitializedSemester: suggestion.isUninitializedSemester,
      suggestedRows: suggestion.suggestedRows,
      suggestedAllocations: suggestion.suggestedAllocations,
      suggestionMeta: suggestion.suggestionMeta,
    });
  } catch (err) {
    safeErrorLog("budgets_get", err);
    return NextResponse.json({ error: "Falha ao carregar orçamento mensal." }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ error: "Origem da requisição não autorizada." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corpo inválido." }, { status: 400 });
  }

  const parsed = putSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados do orçamento inválidos." },
      { status: 400 }
    );
  }

  const { entityId, year, semester, rows, allocations } = parsed.data;
  const sem = semester === 1 ? 1 : 2;
  const expectedMonths = getSemesterMonths(sem);
  const givenMonths = rows.map((r) => r.month).sort((a, b) => a - b);
  if (JSON.stringify(expectedMonths) !== JSON.stringify(givenMonths)) {
    return NextResponse.json(
      { error: "Os 6 meses devem corresponder exatamente ao semestre selecionado." },
      { status: 400 }
    );
  }

  if (allocations && new Set(allocations.map((a) => a.product_line)).size !== allocations.length) {
    return NextResponse.json(
      { error: "Linhas de produto duplicadas no rateio." },
      { status: 400 }
    );
  }

  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const limit = await dbCheckRateLimit({
      bucketKey: `budgets:write:${session.userId}`,
      maxHits: 60,
      windowSeconds: 300,
    });
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Muitas gravações em sequência. Aguarde alguns instantes." },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
      );
    }

    const activeEntities = await dbListEntities(false);
    if (!activeEntities.some((e) => e.id === entityId)) {
      return NextResponse.json(
        { error: "Entidade não encontrada ou inativa." },
        { status: 404 }
      );
    }

    const payloadRows: MonthlyBudgetRecord[] = rows.map((r) => ({
      entity_id: entityId,
      year,
      month: r.month,
      entry_kind: r.entry_kind,
      is_projected: r.entry_kind === "projected",
      volume_kg: r.volume_kg,
      total_expense: r.total_expense,
      depreciation_expense: r.depreciation_expense,
      rent_expense: r.rent_expense,
      investment_expense: r.investment_expense,
      improvement_expense: r.improvement_expense,
      units_produced: r.units_produced,
      industrialization_cost: r.industrialization_cost,
      ...(r.employee_cost !== undefined ? { employee_cost: r.employee_cost } : {}),
      ...(r.budgeted_reference_expense !== undefined
        ? { budgeted_reference_expense: r.budgeted_reference_expense }
        : {}),
      notes: r.notes ?? null,
    }));

    const savedRows = await dbUpsertMonthlyBudgets(payloadRows, session.userId);

    let savedAllocations: LineAllocationRecord[] = [];
    if (allocations && allocations.length > 0) {
      const rawKind = rows[0]?.entry_kind ?? "realized";
      const allocKind = rawKind === "realized" ? "realized" : "budgeted";
      savedAllocations = await dbUpsertLineAllocations(
        allocations.map((a) => ({
          entity_id: entityId,
          year,
          semester: sem,
          product_line: a.product_line,
          entry_kind: allocKind,
          volume_kg: a.volume_kg,
          total_expense: a.total_expense,
          units_produced: a.units_produced,
        }))
      );
    }

    await dbWriteAuditLog({
      actorUserId: session.userId,
      action: "budget.saved",
      targetType: "entity",
      targetId: entityId,
      ipHash: getClientIpHash(request),
      metadata: { year, semester: sem },
    });

    return NextResponse.json({
      ok: true,
      savedRows,
      savedAllocations,
    });
  } catch (err) {
    safeErrorLog("budgets_put", err);
    return NextResponse.json({ error: "Falha ao gravar orçamento no banco." }, { status: 500 });
  }
}
