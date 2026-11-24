import React from "react";
import { requireRoleSession } from "@/lib/auth/session";
import { dbListBudgets, dbListEntities, dbListLineAllocations } from "@/lib/supabase/server";
import { buildDashboardPayload } from "@/lib/budget/dashboard-aggregator";
import { DashboardClient } from "@/components/dashboard/dashboard-client";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await requireRoleSession(["director"]);

  const [entities, budgets, allocations] = await Promise.all([
    dbListEntities(false),
    dbListBudgets(),
    dbListLineAllocations(),
  ]);

  const initialData = buildDashboardPayload({
    entities,
    budgets,
    allocations,
    targetYear: 2026,
    targetSemester: 2,
    entityFilter: "all",
    costBasis: "total",
  });

  return <DashboardClient user={user} initialData={initialData} />;
}
