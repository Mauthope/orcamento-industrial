import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth/session";
import {
  dbCheckRateLimit,
  dbListExecutiveManualCards,
  dbUpsertExecutiveManualCards,
  dbWriteAuditLog,
} from "@/lib/supabase/server";
import { isUnitExecutiveCard, slugifyCardName } from "@/lib/budget/executive-cards";
import {
  canEditResumoUnitGroup,
  RESUMO_EDITING_ENABLED,
  RESUMO_ENABLED_GROUPS,
} from "@/lib/budget/editing-flags";
import { assertSameOrigin, getClientIpHash, safeErrorLog } from "@/lib/security/http";

const nonNegativeAmount = z.coerce.number().finite().min(0).max(999_999_999_999);

const cardUpsertSchema = z.object({
  id: z.string().uuid().optional(),
  group_key: z.enum(["big_bag", "implamerica", "curitiba", "xaxim", "areas_apoio"]),
  slug: z.string().trim().min(1).max(80).optional(),
  name: z.string().trim().min(1).max(80),
  metric_mode: z.enum(["tonelada", "funcionario", "none"]).default("tonelada"),
  card_scope: z.enum(["unit", "global", "group_consolidated"]).optional(),
  manual_override: z.boolean().optional(),
  budget_2027: nonNegativeAmount.default(0),
  budget_2026: nonNegativeAmount.default(0),
  support_areas_2027: nonNegativeAmount.default(0),
  support_areas_2026: nonNegativeAmount.default(0),
  reclamatoria_2027: nonNegativeAmount.default(0),
  reclamatoria_2026: nonNegativeAmount.default(0),
  depreciation_2027: nonNegativeAmount.default(0),
  depreciation_2026: nonNegativeAmount.default(0),
  volume_kg_2027: nonNegativeAmount.default(0),
  volume_kg_2026: nonNegativeAmount.default(0),
  employee_cost_2027: nonNegativeAmount.default(0),
  employee_cost_2026: nonNegativeAmount.default(0),
  cost_per_kg_2026_override: nonNegativeAmount.nullable().optional(),
  cost_per_kg_2027_override: nonNegativeAmount.nullable().optional(),
  cost_per_kg_excl_dep_2026_override: nonNegativeAmount.nullable().optional(),
  cost_per_kg_excl_dep_2027_override: nonNegativeAmount.nullable().optional(),
  badge_2027: z.string().trim().max(48).optional(),
  badge_2026: z.string().trim().max(48).optional(),
  notes: z.string().trim().max(400).nullable().optional(),
  sort_order: z.coerce.number().int().min(0).max(9999).optional(),
  is_active: z.boolean().optional(),
});

const putBodySchema = z.object({
  cards: z.array(cardUpsertSchema).min(1).max(60),
});

export async function GET() {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const cards = await dbListExecutiveManualCards(false);
    return NextResponse.json(
      { cards },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate, private",
        },
      }
    );
  } catch (err) {
    safeErrorLog("api.executive_cards.get", err);
    return NextResponse.json(
      { error: "Erro ao carregar os quadros executivos." },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    if (!assertSameOrigin(request)) {
      return NextResponse.json({ error: "Origem da requisição inválida." }, { status: 403 });
    }

    if (!RESUMO_EDITING_ENABLED && RESUMO_ENABLED_GROUPS.length === 0) {
      return NextResponse.json(
        { error: "A edição dos quadros executivos está temporariamente desabilitada." },
        { status: 403 }
      );
    }

    const ipHash = getClientIpHash(request);
    const rate = await dbCheckRateLimit({
      bucketKey: `exec_cards_put:${session.userId}:${ipHash}`,
      maxHits: 60,
      windowSeconds: 60,
    });

    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Muitas gravações em sequência. Aguarde alguns segundos." },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = putBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos para gravação dos quadros." },
        { status: 400 }
      );
    }

    const normalized = parsed.data.cards.map((c) => ({
      ...c,
      slug: c.id ? c.slug : c.slug || slugifyCardName(c.name, c.group_key),
    }));

    if (!RESUMO_EDITING_ENABLED) {
      const blockedResponse = NextResponse.json(
        { error: "A edição está liberada apenas para os quadros de Curitiba no Resumo Diretoria." },
        { status: 403 }
      );

      // Só atualiza quadros de unidade já existentes dos grupos liberados (sem criar, mover ou consolidar).
      const blockedPayload = normalized.find(
        (c) =>
          !c.id ||
          !canEditResumoUnitGroup(c.group_key) ||
          (c.card_scope !== undefined && c.card_scope !== "unit")
      );
      if (blockedPayload) {
        return blockedResponse;
      }

      const existingCards = await dbListExecutiveManualCards(true);
      const existingById = new Map(existingCards.map((card) => [card.id, card]));
      const spoofedCard = normalized.find((c) => {
        const existing = c.id ? existingById.get(c.id) : undefined;
        return (
          !existing ||
          existing.group_key !== c.group_key ||
          !canEditResumoUnitGroup(existing.group_key) ||
          !isUnitExecutiveCard(existing)
        );
      });
      if (spoofedCard) {
        return blockedResponse;
      }
    }

    const cards = await dbUpsertExecutiveManualCards(session.userId, normalized);

    await dbWriteAuditLog({
      actorUserId: session.userId,
      action: "api.executive_cards.upsert",
      targetType: "executive_manual_cards",
      targetId: normalized.length === 1 ? normalized[0].slug ?? normalized[0].id ?? "single" : "batch",
      ipHash,
      metadata: { count: normalized.length },
    });

    return NextResponse.json(
      { cards },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate, private",
        },
      }
    );
  } catch (err) {
    safeErrorLog("api.executive_cards.put", err);
    return NextResponse.json(
      { error: "Erro ao salvar os quadros executivos." },
      { status: 500 }
    );
  }
}
