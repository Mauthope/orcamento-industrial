import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth/session";
import { dbUpsertEntity } from "@/lib/supabase/server";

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
  pis_cofins_rate: z.coerce.number().min(0).max(1).default(0.0925),
  tracks_rent: z.boolean(),
  tracks_investment: z.boolean(),
  is_active: z.boolean().optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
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

  try {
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

    return NextResponse.json({ entity: updated });
  } catch (err) {
    console.error("Erro ao atualizar entidade:", err);
    return NextResponse.json({ error: "Falha ao atualizar entidade." }, { status: 500 });
  }
}
