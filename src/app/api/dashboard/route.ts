import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth/session";
import { dbListBudgets, dbListEntities, dbListLineAllocations } from "@/lib/supabase/server";
import { buildDashboardPayload } from "@/lib/budget/dashboard-aggregator";
import { safeErrorLog } from "@/lib/security/http";

const entityFilterSchema = z.union([
  z.enum([
    "all",
    "group:factory",
    "group:bb_fertilizante",
    "group:bb_especial",
    "group:logistica",
    "group:support",
  ]),
  z.string().uuid(),
  z.string().regex(/^[a-z0-9-]{2,64}$/),
]);

const querySchema = z.object({
  year: z.coerce.number().int().min(2020).max(2100).default(2026),
  semester: z.coerce.number().int().min(0).max(2).default(2),
  entityId: entityFilterSchema.default("all"),
  costBasis: z.enum(["total", "excl_depreciation"]).default("total"),
});

export async function GET(request: NextRequest) {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    if (session.role !== "director") {
      return NextResponse.json(
        { error: "Acesso restrito ao Diretor Industrial." },
        { status: 403 }
      );
    }

    const params = request.nextUrl.searchParams;
    const parsed = querySchema.safeParse({
      year: params.get("year") ?? undefined,
      semester: params.get("semester") ?? undefined,
      entityId: params.get("entityId") ?? undefined,
      costBasis: params.get("costBasis") ?? undefined,
    });

    if (!parsed.success) {
      return NextResponse.json({ error: "Parâmetros inválidos." }, { status: 400 });
    }

    const [entities, budgets, allocations] = await Promise.all([
      dbListEntities(false),
      dbListBudgets(),
      dbListLineAllocations(),
    ]);

    const payload = buildDashboardPayload({
      entities,
      budgets,
      allocations,
      targetYear: parsed.data.year,
      targetSemester: parsed.data.semester === 0 ? 0 : parsed.data.semester === 1 ? 1 : 2,
      entityFilter: parsed.data.entityId,
      costBasis: parsed.data.costBasis,
    });

    return NextResponse.json(payload);
  } catch (err) {
    safeErrorLog("dashboard", err);
    return NextResponse.json({ error: "Erro ao consolidar dashboard." }, { status: 500 });
  }
}
