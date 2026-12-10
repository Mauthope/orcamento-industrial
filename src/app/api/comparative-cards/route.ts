import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth/session";
import { assertSameOrigin, getClientIpHash, safeErrorLog } from "@/lib/security/http";
import {
  dbCheckRateLimit,
  dbListComparativeCards,
  dbUpsertComparativeCards,
  dbWriteAuditLog,
} from "@/lib/supabase/server";
import { slugifyCardName } from "@/lib/budget/executive-cards";
import {
  canEditJustificativaGroup,
  JUSTIFICATIVA_EDITING_ENABLED,
  JUSTIFICATIVA_ENABLED_GROUPS,
} from "@/lib/budget/editing-flags";
import { ExecutiveGroupKey } from "@/types/executive-cards";
import { ComparativeJustifications, JustificationRowItem } from "@/types/comparative-cards";

const nonNegativeAmount = z.coerce.number().finite().min(0).max(999_999_999_999).default(0);

const justificationsSchema = z
  .object({
    toneladas: z.string().max(500).optional(),
    beneficio: z.string().max(500).optional(),
    energia: z.string().max(500).optional(),
    manutencao: z.string().max(500).optional(),
    materiais: z.string().max(500).optional(),
    salarios: z.string().max(500).optional(),
    depreciacao: z.string().max(500).optional(),
    total: z.string().max(500).optional(),
    custo_kg: z.string().max(500).optional(),
  })
  .default({});

const customRowSchema = z.object({
  id: z.string().trim().min(1).max(80),
  label: z.string().max(160).default(""),
  unit: z.enum(["currency", "quantity"]).default("currency"),
  value: nonNegativeAmount,
  justification: z.string().max(1000).default(""),
});

const cardInputSchema = z.object({
  id: z.string().uuid().optional(),
  group_key: z.enum(["big_bag", "implamerica", "curitiba", "xaxim", "areas_apoio"]),
  slug: z.string().trim().min(1).max(120).optional(),
  name: z.string().trim().min(1, "Informe o nome do quadro.").max(120),
  toneladas_2026: nonNegativeAmount,
  toneladas_2027: nonNegativeAmount,
  beneficio_2026: nonNegativeAmount,
  beneficio_2027: nonNegativeAmount,
  energia_2026: nonNegativeAmount,
  energia_2027: nonNegativeAmount,
  manutencao_2026: nonNegativeAmount,
  manutencao_2027: nonNegativeAmount,
  materiais_2026: nonNegativeAmount,
  materiais_2027: nonNegativeAmount,
  salarios_2026: nonNegativeAmount,
  salarios_2027: nonNegativeAmount,
  depreciacao_2026: nonNegativeAmount,
  depreciacao_2027: nonNegativeAmount,
  justifications: justificationsSchema,
  custom_rows: z.array(customRowSchema).max(100).default([]),
  sort_order: z.coerce.number().int().min(0).max(9999).optional(),
  is_active: z.boolean().optional(),
});

const putSchema = z.object({
  cards: z.array(cardInputSchema).min(1).max(80),
});

function sanitizeJustifications(input: ComparativeJustifications): ComparativeJustifications {
  const cleaned: ComparativeJustifications = {};
  for (const [k, v] of Object.entries(input)) {
    if (typeof v === "string" && v.trim().length > 0) {
      (cleaned as Record<string, string>)[k] = v.trim();
    }
  }
  return cleaned;
}

function sanitizeCustomRows(rows: JustificationRowItem[]): JustificationRowItem[] {
  return rows
    .map((r) => ({
      id: r.id.trim(),
      label: r.label.trim(),
      unit: r.unit,
      value: Number.isFinite(r.value) && r.value >= 0 ? r.value : 0,
      justification: r.justification.trim(),
    }))
    .filter((r) => r.label.length > 0 || r.value > 0 || r.justification.length > 0);
}

export async function GET(request: NextRequest) {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const includeInactive = request.nextUrl.searchParams.get("include_inactive") === "1";
    const cards = await dbListComparativeCards(includeInactive);
    return NextResponse.json(
      { cards },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    safeErrorLog("comparative_cards_get", err);
    return NextResponse.json(
      { error: "Não foi possível carregar os quadros de justificativa." },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ error: "Origem da requisição não autorizada." }, { status: 403 });
  }

  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    if (!JUSTIFICATIVA_EDITING_ENABLED && JUSTIFICATIVA_ENABLED_GROUPS.length === 0) {
      return NextResponse.json(
        { error: "A edição dos quadros de justificativa está temporariamente desabilitada." },
        { status: 403 }
      );
    }

    const limit = await dbCheckRateLimit({
      bucketKey: `comparative_cards:write:${session.userId}`,
      maxHits: 60,
      windowSeconds: 300,
    });
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Muitas gravações em sequência. Aguarde alguns instantes." },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Corpo JSON inválido." }, { status: 400 });
    }

    const parsed = putSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dados de justificativa inválidos." },
        { status: 400 }
      );
    }

    const normalized = parsed.data.cards.map((c, idx) => ({
      ...c,
      group_key: c.group_key as ExecutiveGroupKey,
      slug: c.slug ? slugifyCardName(c.slug, c.group_key) : slugifyCardName(c.name, c.group_key),
      justifications: sanitizeJustifications(c.justifications),
      custom_rows: sanitizeCustomRows(c.custom_rows),
      sort_order: c.sort_order ?? (idx + 1) * 10,
      is_active: c.is_active ?? true,
    }));

    if (!JUSTIFICATIVA_EDITING_ENABLED) {
      const blockedPayload = normalized.find((c) => !canEditJustificativaGroup(c.group_key));
      if (blockedPayload) {
        return NextResponse.json(
          { error: "A edição está liberada apenas para Implamerica na aba Justificativa." },
          { status: 403 }
        );
      }

      const existingCards = await dbListComparativeCards(true);
      const existingById = new Map(existingCards.map((card) => [card.id, card]));
      const existingBySlug = new Map(existingCards.map((card) => [card.slug, card]));

      const spoofedCard = normalized.find((c) => {
        const existing = (c.id ? existingById.get(c.id) : undefined) ?? existingBySlug.get(c.slug);
        return existing ? !canEditJustificativaGroup(existing.group_key) : false;
      });
      if (spoofedCard) {
        return NextResponse.json(
          { error: "A edição está liberada apenas para Implamerica na aba Justificativa." },
          { status: 403 }
        );
      }
    }

    const cards = await dbUpsertComparativeCards(session.userId, normalized);

    await dbWriteAuditLog({
      actorUserId: session.userId,
      action: "comparative_cards.upserted",
      targetType: "executive_comparative_cards",
      targetId: normalized[0]?.id ?? null,
      ipHash: getClientIpHash(request),
      metadata: {
        count: normalized.length,
        names: normalized.map((c) => c.name).slice(0, 10),
      },
    });

    return NextResponse.json(
      { cards },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    safeErrorLog("comparative_cards_put", err);
    return NextResponse.json(
      { error: "Não foi possível salvar os quadros de justificativa." },
      { status: 500 }
    );
  }
}
