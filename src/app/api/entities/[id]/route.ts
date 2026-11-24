import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth/session";
import {
  dbCheckRateLimit,
  dbListEntities,
  dbUpsertEntity,
  dbWriteAuditLog,
} from "@/lib/supabase/server";
import { assertSameOrigin, getClientIpHash, safeErrorLog } from "@/lib/security/http";

const updateEntitySchema = z.object({
  name: z.string().trim().min(2).max(80),
  entity_type: z.enum(["factory", "big_bag", "support"]),
  product_line: z.enum([
    "geral",
    "bb_especial",
    "bb_fertilizante",
    "bb_misto",
    "logistica",
    "clicheria",
  ]),
  volume_source_entity_id: z.string().uuid().nullable().optional(),
  tracks_units: z.boolean(),
  tracks_industrialization: z.boolean(),
  industrialization_label: z.string().trim().max(80).default("Industrialização de Big Bag"),
  pis_cofins_rate: z.coerce.number().finite().min(0).max(1).default(0.0925),
  tracks_rent: z.boolean(),
  tracks_investment: z.boolean(),
  is_active: z.boolean().optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ error: "Origem da requisição não autorizada." }, { status: 403 });
  }

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: "ID de entidade inválido." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corpo inválido." }, { status: 400 });
  }

  const parsed = updateEntitySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados inválidos." },
      { status: 400 }
    );
  }

  if (parsed.data.volume_source_entity_id === id) {
    return NextResponse.json(
      { error: "Uma entidade não pode usar a si mesma como fonte de volume." },
      { status: 400 }
    );
  }

  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    if (parsed.data.is_active !== undefined && session.role !== "director") {
      return NextResponse.json(
        { error: "Somente o Diretor Industrial pode alterar o status ativo de uma entidade." },
        { status: 403 }
      );
    }

    const limit = await dbCheckRateLimit({
      bucketKey: `entities:write:${session.userId}`,
      maxHits: 60,
      windowSeconds: 300,
    });
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Muitas operações em sequência. Aguarde alguns instantes." },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
      );
    }

    const existing = await dbListEntities(true);
    if (!existing.some((e) => e.id === id)) {
      return NextResponse.json({ error: "Entidade não encontrada." }, { status: 404 });
    }
    if (
      parsed.data.volume_source_entity_id &&
      !existing.some((e) => e.id === parsed.data.volume_source_entity_id)
    ) {
      return NextResponse.json(
        { error: "Entidade de origem de volume não encontrada." },
        { status: 400 }
      );
    }

    const updated = await dbUpsertEntity({
      id,
      name: parsed.data.name,
      entity_type: parsed.data.entity_type,
      product_line: parsed.data.product_line,
      volume_source_entity_id: parsed.data.volume_source_entity_id ?? null,
      tracks_units: parsed.data.tracks_units,
      tracks_industrialization: parsed.data.tracks_industrialization,
      industrialization_label: parsed.data.industrialization_label,
      pis_cofins_rate: parsed.data.pis_cofins_rate,
      tracks_rent: parsed.data.tracks_rent,
      tracks_investment: parsed.data.tracks_investment,
      is_active: parsed.data.is_active,
    });

    await dbWriteAuditLog({
      actorUserId: session.userId,
      action: "entity.updated",
      targetType: "entity",
      targetId: id,
      ipHash: getClientIpHash(request),
    });

    return NextResponse.json({ entity: updated });
  } catch (err) {
    safeErrorLog("entity_update", err);
    return NextResponse.json({ error: "Falha ao atualizar entidade." }, { status: 500 });
  }
}
