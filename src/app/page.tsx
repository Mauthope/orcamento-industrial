import React from "react";
import { redirect } from "next/navigation";
import { requireRoleSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  await requireRoleSession(["director"]);
  // Perfil Diretor travado temporariamente em /resumo para evitar erros de preenchimento nas telas antigas
  redirect("/resumo");
}
