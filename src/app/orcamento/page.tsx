import React from "react";
import { requireSession } from "@/lib/auth/session";
import { dbListBudgets, dbListEntities, dbListLineAllocations } from "@/lib/supabase/server";
import { getEquivalentBaseline, getSemesterMonths } from "@/lib/budget/calculations";
import { BudgetWorkspace, BudgetApiPayload } from "@/components/budget/budget-workspace";
import { MonthlyBudgetRecord } from "@/types/budget";

export const dynamic = "force-dynamic";

function defaultMonth(entityId: string, year: number, month: number): MonthlyBudgetRecord {
  return {
    entity_id: entityId,
    year,
    month,
    entry_kind: "budgeted",
    volume_kg: 0,
    total_expense: 0,
    depreciation_expense: 0,
    rent_expense: 0,
    investment_expense: 0,
    improvement_expense: 0,
    units_produced: 0,
    industrialization_cost: 0,
    notes: null,
  };
}

export default async function OrcamentoPage() {
  const user = await requireSession();
  const targetYear = 2026;
  const targetSemester: 1 | 2 = 2;
  const eq = getEquivalentBaseline(targetYear, targetSemester);
  const months = getSemesterMonths(targetSemester);

  const [entities, budgets, allocations] = await Promise.all([
    dbListEntities(false),
    dbListBudgets([targetYear, eq.year]),
    dbListLineAllocations([targetYear, eq.year]),
  ]);

  const firstEntity = entities[0] ?? null;
  let initialBudget: BudgetApiPayload | null = null;

  if (firstEntity) {
    const currentRows = months.map(
      (m) =>
        budgets.find((b) => b.entity_id === firstEntity.id && b.year === targetYear && b.month === m) ??
        defaultMonth(firstEntity.id, targetYear, m)
    );
    const equivalentRows = months.map(
      (m) =>
        budgets.find((b) => b.entity_id === firstEntity.id && b.year === eq.year && b.month === m) ??
        defaultMonth(firstEntity.id, eq.year, m)
    );
    const resolvedVolumeCurrent: Record<number, number> = {};
    const resolvedVolumeEquivalent: Record<number, number> = {};

    for (const m of months) {
      if (firstEntity.volume_source_entity_id) {
        resolvedVolumeCurrent[m] =
          budgets.find(
            (b) =>
              b.entity_id === firstEntity.volume_source_entity_id &&
              b.year === targetYear &&
              b.month === m
          )?.volume_kg ?? 0;
        resolvedVolumeEquivalent[m] =
          budgets.find(
            (b) =>
              b.entity_id === firstEntity.volume_source_entity_id &&
              b.year === eq.year &&
              b.month === m
          )?.volume_kg ?? 0;
      } else {
        resolvedVolumeCurrent[m] = currentRows.find((r) => r.month === m)?.volume_kg ?? 0;
        resolvedVolumeEquivalent[m] = equivalentRows.find((r) => r.month === m)?.volume_kg ?? 0;
      }
    }

    initialBudget = {
      entity: firstEntity,
      volumeSourceEntity: firstEntity.volume_source_entity_id
        ? entities.find((e) => e.id === firstEntity.volume_source_entity_id) ?? null
        : null,
      year: targetYear,
      semester: targetSemester,
      equivalentYear: eq.year,
      currentRows,
      equivalentRows,
      resolvedVolumeCurrent,
      resolvedVolumeEquivalent,
      allocations: allocations.filter(
        (a) => a.entity_id === firstEntity.id && a.year === targetYear && a.semester === targetSemester
      ),
    };
  }

  return <BudgetWorkspace user={user} initialEntities={entities} initialBudget={initialBudget} />;
}
