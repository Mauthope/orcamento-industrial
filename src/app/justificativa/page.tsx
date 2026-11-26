import React from "react";
import { requireSession } from "@/lib/auth/session";
import { dbListComparativeCards } from "@/lib/supabase/server";
import { ComparativeClient } from "@/components/comparativo/comparative-client";

export const dynamic = "force-dynamic";

export default async function JustificativaPage() {
  const user = await requireSession();
  const initialCards = await dbListComparativeCards(false);

  return <ComparativeClient user={user} initialCards={initialCards} />;
}
