import React from "react";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { dbListBudgets, dbListEntities, dbListLineAllocations } from "@/lib/supabase/server";
import { getEquivalentBaseline, getSemesterMonths } from "@/lib/budget/calculations";
import { defaultForecastProvider } from "@/lib/budget/forecasting";
import { BudgetWorkspace, BudgetApiPayload } from "@/components/budget/budget-workspace";
import { MonthlyBudgetRecord } from "@/types/budget";

export const dynamic = "force-dynamic";

function defaultMonth(entityId: string, year: number, month: number): MonthlyBudgetRecord {
  return {
    entity_id: entityId,
    year,
    month,
    entry_kind: year > 2026 ? "budgeted" : "realized",
    is_projected: false,
    volume_kg: 0,
    total_expense: 0,
    depreciation_expense: 0,
    rent_expense: 0,
    investment_expense: 0,
    improvement_expense: 0,
    units_produced: 0,
    industrialization_cost: 0,
    budgeted_reference_expense: 0,
    notes: null,
  };
}

export default async function OrcamentoPage() {
  const user = await requireSession();
  if (user.role === "director") {
    redirect("/resumo");
  }
  const targetYear = 2026;
  const targetSemester: 1 | 2 = 2;
  const eq = getEquivalentBaseline(targetYear, targetSemester);
  const months = getSemesterMonths(targetSemester);

  const [entities, budgets, allocations] = await Promise.all([
    dbListEntities(false),
    dbListBudgets(),
    dbListLineAllocations(),
  ]);

  const firstEntity = entities[0] ?? null;
  let initialBudget: BudgetApiPayload | null = null;

  if (firstEntity) {
    const currentRows = months.map(
      (m) =>
        budgets.find((b) => b.entity_id === firstEntity.id && b.year === targetYear && b.month === m) ??
        defaultMonth(firstEntity.id, targetYear, m)
    );

    const hasPriorYear = budgets.some((b) => b.entity_id === firstEntity.id && b.year === eq.year);
    const useSameYearBudgetRef =
      targetYear === 2026 &&
      !hasPriorYear &&
      currentRows.some((r) => (r.budgeted_reference_expense ?? 0) > 0);

    const equivalentRows = months.map((m) => {
      if (useSameYearBudgetRef) {
        const curr = currentRows.find((r) => r.month === m);
        return {
          ...(curr ?? defaultMonth(firstEntity.id, targetYear, m)),
          entry_kind: "budgeted" as const,
          is_projected: false,
          total_expense: curr?.budgeted_reference_expense ?? 0,
        };
      }
      return (
        budgets.find((b) => b.entity_id === firstEntity.id && b.year === eq.year && b.month === m) ??
        defaultMonth(firstEntity.id, eq.year, m)
      );
    });

    const effectiveEqYear = useSameYearBudgetRef ? targetYear : eq.year;
    const equivalentCustomLabel = useSameYearBudgetRef ? `Orç. ${targetSemester}º/26` : undefined;

    const suggestion = defaultForecastProvider.generateSemesterSuggestion({
      entity: firstEntity,
      targetYear,
      targetSemester,
      allBudgets: budgets,
      allAllocations: allocations,
    });

    const volumeSourceEntity = firstEntity.volume_source_entity_id
      ? entities.find((e) => e.id === firstEntity.volume_source_entity_id) ?? null
      : null;

    const sourceSuggestedRows = volumeSourceEntity
      ? defaultForecastProvider.generateSemesterSuggestion({
          entity: volumeSourceEntity,
          targetYear,
          targetSemester,
          allBudgets: budgets,
          allAllocations: allocations,
        }).suggestedRows
      : null;

    const resolvedVolumeCurrent: Record<number, number> = {};
    const resolvedVolumeEquivalent: Record<number, number> = {};
    const resolvedVolumeSuggested: Record<number, number> = {};

    for (const m of months) {
      if (firstEntity.volume_source_entity_id) {
        const srcCurr =
          budgets.find(
            (b) =>
              b.entity_id === firstEntity.volume_source_entity_id &&
              b.year === targetYear &&
              b.month === m
          )?.volume_kg ?? 0;
        resolvedVolumeCurrent[m] = srcCurr;
        resolvedVolumeEquivalent[m] =
          budgets.find(
            (b) =>
              b.entity_id === firstEntity.volume_source_entity_id &&
              b.year === effectiveEqYear &&
              b.month === m
          )?.volume_kg ?? 0;
        const srcSug = sourceSuggestedRows?.find((r) => r.month === m)?.volume_kg ?? 0;
        resolvedVolumeSuggested[m] = srcCurr > 0 ? srcCurr : srcSug;
      } else {
        resolvedVolumeCurrent[m] = currentRows.find((r) => r.month === m)?.volume_kg ?? 0;
        resolvedVolumeEquivalent[m] = equivalentRows.find((r) => r.month === m)?.volume_kg ?? 0;
        resolvedVolumeSuggested[m] =
          suggestion.suggestedRows.find((r) => r.month === m)?.volume_kg ?? 0;
      }
    }

    initialBudget = {
      entity: firstEntity,
      volumeSourceEntity,
      year: targetYear,
      semester: targetSemester,
      equivalentYear: effectiveEqYear,
      equivalentCustomLabel,
      currentRows,
      equivalentRows,
      resolvedVolumeCurrent,
      resolvedVolumeEquivalent,
      resolvedVolumeSuggested,
      allocations: allocations.filter(
        (a) => a.entity_id === firstEntity.id && a.year === targetYear && a.semester === targetSemester
      ),
      isUninitializedSemester: suggestion.isUninitializedSemester,
      suggestedRows: suggestion.suggestedRows,
      suggestedAllocations: suggestion.suggestedAllocations,
      suggestionMeta: suggestion.suggestionMeta,
    };
  }

  return <BudgetWorkspace user={user} initialEntities={entities} initialBudget={initialBudget} />;
}
