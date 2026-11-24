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
import { slugify } from "@/lib/utils";

const createEntitySchema = z.object({
  name: z.string().trim().min(2, "Informe o nome da entidade").max(80),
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
  tracks_units: z.boolean().default(false),
  tracks_industrialization: z.boolean().default(false),
  industrialization_label: z.string().trim().max(80).default("Industrialização de Big Bag"),
  pis_cofins_rate: z.coerce.number().finite().min(0).max(1).default(0.0925),
  tracks_rent: z.boolean().default(false),
  tracks_investment: z.boolean().default(false),
  sort_order: z.coerce.number().int().min(1).max(9999).optional(),
});

export async function GET() {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const entities = await dbListEntities(false);
    return NextResponse.json({ entities });
  } catch (err) {
    safeErrorLog("entities_list", err);
    return NextResponse.json({ error: "Falha ao carregar entidades." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ error: "Origem da requisição não autorizada." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corpo inválido." }, { status: 400 });
  }

  const parsed = createEntitySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados inválidos." },
      { status: 400 }
    );
  }

  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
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
    if (
      parsed.data.volume_source_entity_id &&
      !existing.some((e) => e.id === parsed.data.volume_source_entity_id)
    ) {
      return NextResponse.json(
        { error: "Entidade de origem de volume não encontrada." },
        { status: 400 }
      );
    }

    const baseSlug = slugify(parsed.data.name) || "entidade";
    let uniqueSlug = baseSlug;
    let suffix = 2;
    while (existing.some((e) => e.slug === uniqueSlug)) {
      uniqueSlug = `${baseSlug}-${suffix}`;
      suffix += 1;
    }

    const maxSort = existing.reduce((m, e) => Math.max(m, e.sort_order), 120);
    const created = await dbUpsertEntity({
      slug: uniqueSlug,
      name: parsed.data.name,
      entity_type: parsed.data.entity_type,
      product_line: parsed.data.product_line,
      volume_source_entity_id: parsed.data.volume_source_entity_id ?? null,
      tracks_units: parsed.data.tracks_units,
      tracks_industrialization: parsed.data.tracks_industrialization,
      industrialization_label: parsed.data.industrialization_label || "Industrialização de Big Bag",
      pis_cofins_rate: parsed.data.pis_cofins_rate,
      tracks_rent: parsed.data.tracks_rent,
      tracks_investment: parsed.data.tracks_investment,
      sort_order: parsed.data.sort_order ?? maxSort + 10,
      is_active: true,
    });

    await dbWriteAuditLog({
      actorUserId: session.userId,
      action: "entity.created",
      targetType: "entity",
      targetId: created.id,
      ipHash: getClientIpHash(request),
      metadata: { entity_type: created.entity_type, product_line: created.product_line },
    });

    return NextResponse.json({ entity: created }, { status: 201 });
  } catch (err) {
    safeErrorLog("entity_create", err);
    return NextResponse.json({ error: "Não foi possível cadastrar a entidade." }, { status: 500 });
  }
}
