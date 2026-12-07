import React from "react";
import { requireSession } from "@/lib/auth/session";
import {
  dbGetExecutiveCardBaseline,
  dbListExecutiveManualCards,
} from "@/lib/supabase/server";
import { ExecutiveResumoClient } from "@/components/resumo/executive-resumo-client";

export const dynamic = "force-dynamic";

export default async function ResumoPage() {
  const user = await requireSession();
  const [initialCards, baselineSnapshot] = await Promise.all([
    dbListExecutiveManualCards(false),
    dbGetExecutiveCardBaseline(),
  ]);

  return (
    <ExecutiveResumoClient
      user={user}
      initialCards={initialCards}
      baselineSnapshot={baselineSnapshot}
    />
  );
}
