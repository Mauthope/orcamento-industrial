import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth/session";
import {
  dbListBudgets,
  dbListEntities,
  dbListLineAllocations,
  dbUpsertLineAllocations,
  dbUpsertMonthlyBudgets,
} from "@/lib/supabase/server";
import { getEquivalentBaseline, getSemesterMonths } from "@/lib/budget/calculations";
import { LineAllocationRecord, MonthlyBudgetRecord } from "@/types/budget";

const getSchema = z.object({
  entityId: z.string().uuid(),
  year: z.coerce.number().int().min(2020).max(2100).default(2026),
  semester: z.coerce.number().int().min(1).max(2).default(2),
});

const monthRowSchema = z.object({
  month: z.coerce.number().int().min(1).max(12),
  entry_kind: z.enum(["realized", "budgeted"]),
  volume_kg: z.coerce.number().min(0),
  total_expense: z.coerce.number().min(0),
  depreciation_expense: z.coerce.number().min(0).default(0),
  rent_expense: z.coerce.number().min(0).default(0),
  investment_expense: z.coerce.number().min(0).default(0),
  improvement_expense: z.coerce.number().min(0).default(0),
  units_produced: z.coerce.number().min(0).default(0),
  industrialization_cost: z.coerce.number().min(0).default(0),
  notes: z.string().max(400).nullable().optional(),
});

const allocationSchema = z.object({
  product_line: z.enum(["bb_especial", "bb_fertilizante"]),
  volume_kg: z.coerce.number().min(0),
  total_expense: z.coerce.number().min(0),
  units_produced: z.coerce.number().min(0),
});

const putSchema = z.object({
  entityId: z.string().uuid(),
  year: z.coerce.number().int().min(2020).max(2100),
  semester: z.coerce.number().int().min(1).max(2),
  rows: z.array(monthRowSchema).length(6),
  allocations: z.array(allocationSchema).optional(),
});

function createDefaultMonth(
  entityId: string,
  year: number,
  month: number,
  entryKind: "realized" | "budgeted"
): MonthlyBudgetRecord {
  return {
    entity_id: entityId,
    year,
    month,
    entry_kind: entryKind,
    volume_kg: 0,
    total_expense: 0,
    depreciation_expense: 0,
    rent_expense: 0,
    investment_expense: 0,
    improvement_expense: 0,
    units_produced: 0,
    industrialization_cost: 0,
    notes: null,
  };
}

export async function GET(request: NextRequest) {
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

  try {
    const [entities, budgets, allocations] = await Promise.all([
      dbListEntities(false),
      dbListBudgets([year, eq.year]),
      dbListLineAllocations([year, eq.year]),
    ]);

    const entity = entities.find((e) => e.id === entityId);
    if (!entity) {
      return NextResponse.json({ error: "Entidade não encontrada." }, { status: 404 });
    }

    const defaultKind = year > 2026 || (year === 2026 && sem === 2) ? "budgeted" : "realized";

    const currentRows = months.map((m) => {
      const found = budgets.find((b) => b.entity_id === entityId && b.year === year && b.month === m);
      return found ?? createDefaultMonth(entityId, year, m, defaultKind);
    });

    const equivalentRows = months.map((m) => {
      const found = budgets.find((b) => b.entity_id === entityId && b.year === eq.year && b.month === m);
      return found ?? createDefaultMonth(entityId, eq.year, m, "realized");
    });

    const resolvedVolumeCurrent: Record<number, number> = {};
    const resolvedVolumeEquivalent: Record<number, number> = {};

    for (const m of months) {
      if (entity.volume_source_entity_id) {
        const srcCurr = budgets.find(
          (b) => b.entity_id === entity.volume_source_entity_id && b.year === year && b.month === m
        );
        const srcEq = budgets.find(
          (b) => b.entity_id === entity.volume_source_entity_id && b.year === eq.year && b.month === m
        );
        resolvedVolumeCurrent[m] = srcCurr?.volume_kg ?? 0;
        resolvedVolumeEquivalent[m] = srcEq?.volume_kg ?? 0;
      } else {
        resolvedVolumeCurrent[m] = currentRows.find((r) => r.month === m)?.volume_kg ?? 0;
        resolvedVolumeEquivalent[m] = equivalentRows.find((r) => r.month === m)?.volume_kg ?? 0;
      }
    }

    const entityAllocations = allocations.filter(
      (a) => a.entity_id === entityId && a.year === year && a.semester === sem
    );

    const volumeSourceEntity = entity.volume_source_entity_id
      ? entities.find((e) => e.id === entity.volume_source_entity_id) ?? null
      : null;

    return NextResponse.json({
      entity,
      volumeSourceEntity,
      year,
      semester: sem,
      equivalentYear: eq.year,
      equivalentSemester: eq.semester,
      currentRows,
      equivalentRows,
      resolvedVolumeCurrent,
      resolvedVolumeEquivalent,
      allocations: entityAllocations,
    });
  } catch (err) {
    console.error("Erro ao consultar orçamento mensal:", err);
    return NextResponse.json({ error: "Falha ao carregar orçamento mensal." }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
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

  try {
    const payloadRows: MonthlyBudgetRecord[] = rows.map((r) => ({
      entity_id: entityId,
      year,
      month: r.month,
      entry_kind: r.entry_kind,
      volume_kg: r.volume_kg,
      total_expense: r.total_expense,
      depreciation_expense: r.depreciation_expense,
      rent_expense: r.rent_expense,
      investment_expense: r.investment_expense,
      improvement_expense: r.improvement_expense,
      units_produced: r.units_produced,
      industrialization_cost: r.industrialization_cost,
      notes: r.notes ?? null,
    }));

    const savedRows = await dbUpsertMonthlyBudgets(payloadRows, session.userId);

    let savedAllocations: LineAllocationRecord[] = [];
    if (allocations && allocations.length > 0) {
      const entryKind = rows[0]?.entry_kind ?? "realized";
      savedAllocations = await dbUpsertLineAllocations(
        allocations.map((a) => ({
          entity_id: entityId,
          year,
          semester: sem,
          product_line: a.product_line,
          entry_kind: entryKind,
          volume_kg: a.volume_kg,
          total_expense: a.total_expense,
          units_produced: a.units_produced,
        }))
      );
    }

    return NextResponse.json({
      ok: true,
      savedRows,
      savedAllocations,
    });
  } catch (err) {
    console.error("Erro ao salvar orçamento:", err);
    return NextResponse.json({ error: "Falha ao gravar orçamento no banco." }, { status: 500 });
  }
}
