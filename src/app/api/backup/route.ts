import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import {
  dbCheckRateLimit,
  dbListBudgets,
  dbListComparativeCards,
  dbListEntities,
  dbListExecutiveManualCards,
  dbListLineAllocations,
  dbWriteAuditLog,
} from "@/lib/supabase/server";
import { getClientIpHash, safeErrorLog } from "@/lib/security/http";

export async function GET(request: NextRequest) {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const ipHash = getClientIpHash(request);
    const rate = await dbCheckRateLimit({
      bucketKey: `backup_export:${session.userId}:${ipHash}`,
      maxHits: 20,
      windowSeconds: 60,
    });

    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Muitas exportações seguidas. Aguarde alguns segundos." },
        { status: 429 }
      );
    }

    const [executiveCards, comparativeCards, entities, monthlyBudgets, lineAllocations] =
      await Promise.all([
        dbListExecutiveManualCards(true),
        dbListComparativeCards(true),
        dbListEntities(true),
        dbListBudgets(),
        dbListLineAllocations(),
      ]);

    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(
      now.getHours()
    )}-${pad(now.getMinutes())}`;

    const payload = {
      schema_version: "2026-2027.v2",
      exported_at: now.toISOString(),
      exported_by: {
        user_id: session.userId,
        username: session.username,
        display_name: session.displayName,
        role: session.role,
      },
      counts: {
        executive_manual_cards: executiveCards.length,
        executive_comparative_cards: comparativeCards.length,
        entities: entities.length,
        monthly_budgets: monthlyBudgets.length,
        line_allocations: lineAllocations.length,
      },
      data: {
        executive_manual_cards: executiveCards,
        executive_comparative_cards: comparativeCards,
        entities,
        monthly_budgets: monthlyBudgets,
        line_allocations: lineAllocations,
      },
    };

    await dbWriteAuditLog({
      actorUserId: session.userId,
      action: "api.backup.export_json",
      targetType: "backup",
      targetId: stamp,
      ipHash,
      metadata: payload.counts,
    });

    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="backup-orcamento-rafitec-${stamp}.json"`,
        "Cache-Control": "no-store, no-cache, must-revalidate, private",
        Pragma: "no-cache",
      },
    });
  } catch (err) {
    safeErrorLog("api.backup.get", err);
    return NextResponse.json(
      { error: "Não foi possível gerar o backup em JSON." },
      { status: 500 }
    );
  }
}
