"use client";

import React, { useState } from "react";
import {
  Building2,
  Calculator,
  Equal,
  Factory,
  Layers,
  Plus,
  Scale,
  Sparkles,
  Truck,
} from "lucide-react";
import {
  CostBasis,
  DeltaMetric,
  EntityComparisonRow,
  PeriodScope,
  SemesterSummary,
} from "@/types/budget";
import {
  formatCurrency,
  formatTons,
  formatWeightKg,
} from "@/lib/formatters";
import { cn } from "@/lib/utils";

interface EntityMatrixOverviewProps {
  consolidatedRow: EntityComparisonRow;
  factoryRows: EntityComparisonRow[];
  supportRows: EntityComparisonRow[];
  targetShortLabel: string;
  equivalentShortLabel: string;
  periodScope: PeriodScope;
  costBasis: CostBasis;
  scopeLabel: string;
}

function formatMatrixPct(delta: number | null | undefined, decimals = 1): string {
  if (delta === null || delta === undefined || !Number.isFinite(delta)) return "-";
  const pct = delta * 100;
  const sign = pct > 0 ? "+" : "";
  return `${sign}${pct.toFixed(decimals).replace(".", ",")}%`;
}

function formatSignedCurrency(diff: number): string {
  if (!Number.isFinite(diff) || Math.abs(diff) < 0.005) return "R$ 0,00";
  const sign = diff > 0 ? "+" : "-";
  return `${sign}${formatCurrency(Math.abs(diff), 2)}`;
}

function formatSignedKg(diff: number, showTons: boolean): string {
  if (!Number.isFinite(diff) || Math.abs(diff) < 0.5) return "0";
  const sign = diff > 0 ? "+" : "-";
  if (showTons) {
    return `${sign}${formatTons(Math.abs(diff))}`;
  }
  return `${sign}${formatWeightKg(Math.abs(diff))}`;
}

function formatCostRate(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "-";
  const digits = Math.abs(val) > 0 && Math.abs(val) < 1 ? 4 : 2;
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(val);
}

function formatSignedCostRate(curr: number | null, eq: number | null): string {
  if (curr === null || eq === null || !Number.isFinite(curr) || !Number.isFinite(eq)) {
    return "-";
  }
  const diff = curr - eq;
  if (Math.abs(diff) < 0.0001) return "0,00";
  const digits = Math.abs(curr) < 1 || Math.abs(eq) < 1 ? 4 : 2;
  const formatted = new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(Math.abs(diff));
  return `${diff > 0 ? "+" : "-"}${formatted}`;
}

function PctBadge({
  metric,
  decimals = 1,
}: {
  metric: DeltaMetric;
  decimals?: number;
}) {
  const tone =
    metric.sentiment === "positive"
      ? "bg-emerald-50 text-emerald-950 border-emerald-300"
      : metric.sentiment === "negative"
        ? "bg-rose-50 text-rose-950 border-rose-300"
        : "bg-slate-100 text-slate-700 border-slate-300";

  return (
    <span
      className={cn(
        "inline-block px-2 py-0.5 rounded-full text-[11px] font-black border whitespace-nowrap",
        tone
      )}
    >
      {formatMatrixPct(metric.delta, decimals)}
    </span>
  );
}

function EntitySummaryCard({
  row,
  targetShortLabel,
  equivalentShortLabel,
  periodScope,
  costBasis,
  showTons,
  isHero = false,
}: {
  row: EntityComparisonRow;
  targetShortLabel: string;
  equivalentShortLabel: string;
  periodScope: PeriodScope;
  costBasis: CostBasis;
  showTons: boolean;
  isHero?: boolean;
}) {
  const expectedMonths = periodScope === 0 ? 12 : 6;
  const isTargetProjected = Boolean(row.current.isProjected);
  const targetProjMonths = row.current.projectedMonthsCount ?? 0;
  const targetRealMonths = row.current.realizedMonthsCount ?? 0;
  const hasSavedTargetProj = !isTargetProjected && targetProjMonths > 0;

  const isEqProjected = Boolean(row.equivalent.isProjected);
  const eqProjMonths = row.equivalent.projectedMonthsCount ?? 0;
  const eqRealMonths = row.equivalent.realizedMonthsCount ?? 0;
  const hasSavedEqProj = !isEqProjected && eqProjMonths > 0;

  const hasNoData = row.current.monthsCount === 0 && row.equivalent.monthsCount === 0;

  const currExp =
    costBasis === "excl_depreciation" ? row.current.expenseExclDep : row.current.totalExpense;
  const eqExp =
    costBasis === "excl_depreciation"
      ? row.equivalent.expenseExclDep
      : row.equivalent.totalExpense;

  const currVol = row.current.volumeKg;
  const eqVol = row.equivalent.volumeKg;

  const currCostKg =
    costBasis === "excl_depreciation" ? row.current.costPerKgExclDep : row.current.costPerKg;
  const eqCostKg =
    costBasis === "excl_depreciation"
      ? row.equivalent.costPerKgExclDep
      : row.equivalent.costPerKg;

  const deltaExp =
    costBasis === "excl_depreciation"
      ? row.deltasVsEquivalent.expenseExclDep
      : row.deltasVsEquivalent.totalExpense;
  const deltaVol = row.deltasVsEquivalent.volumeKg;
  const deltaCostKg =
    costBasis === "excl_depreciation"
      ? row.deltasVsEquivalent.costPerKgExclDep
      : row.deltasVsEquivalent.costPerKg;

  const isEmployeeCostCard = Boolean(row.tracksEmployeeCost) && !isHero;
  const currEmpCost = row.current.employeeCostAvg ?? null;
  const eqEmpCost = row.equivalent.employeeCostAvg ?? null;
  const deltaEmpCost = row.deltasVsEquivalent.employeeCost ?? {
    delta: null,
    sentiment: "neutral" as const,
  };

  const currVolMonths = row.current.monthsWithVolumeCount ?? 0;
  const eqVolMonths = row.equivalent.monthsWithVolumeCount ?? 0;
  const hasPartialVolNote =
    !isHero &&
    !isEmployeeCostCard &&
    ((currVolMonths > 0 && currVolMonths < row.current.monthsCount) ||
      (eqVolMonths > 0 && eqVolMonths < row.equivalent.monthsCount));
  const partialVolMonths =
    eqVolMonths > 0 && eqVolMonths < row.equivalent.monthsCount ? eqVolMonths : currVolMonths;

  const periodWord = periodScope === 0 ? "ANO" : "PERÍODO";
  const budgetRowLabel =
    costBasis === "excl_depreciation" ? "ORÇAMENTO (S/ DEP.)" : "ORÇAMENTO";
  const volumeRowLabel = showTons ? "TONELADA (t)" : "TONELADA (kg)";

  return (
    <div
      className={cn(
        "chrome-card overflow-hidden min-w-0 flex flex-col",
        isHero && "ring-2 ring-sky-500/45 border-sky-300",
        isTargetProjected && "ring-2 ring-violet-500/55 border-violet-300"
      )}
    >
      {/* Cabeçalho com o nome da Entidade (espelhando o topo mesclado do modelo) */}
      <div
        className={cn(
          "px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2",
          isTargetProjected
            ? "bg-gradient-to-r from-violet-100 via-violet-50 to-white border-violet-200"
            : isHero
              ? "bg-gradient-to-r from-slate-900 via-slate-800 to-sky-950 border-slate-800 text-white"
              : "bg-gradient-to-r from-slate-100 via-slate-50 to-white border-slate-200"
        )}
      >
        <div className="flex items-center gap-2 min-w-0">
          {isHero ? (
            <Layers className="w-4 h-4 text-sky-300 shrink-0" />
          ) : (
            <Building2
              className={cn(
                "w-4 h-4 shrink-0",
                isTargetProjected ? "text-violet-700" : "text-sky-700"
              )}
            />
          )}
          <h3
            className={cn(
              "font-heading font-black truncate",
              isHero ? "text-base sm:text-lg" : "text-sm sm:text-base",
              isHero && !isTargetProjected ? "text-white" : "text-slate-950"
            )}
          >
            {row.name}
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {hasNoData ? (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-slate-200 text-slate-700">
              Sem lançamentos
            </span>
          ) : isTargetProjected ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-violet-600 text-white shadow-xs">
              <Sparkles className="w-3 h-3" />
              {targetShortLabel}: PROJEÇÃO ({row.current.monthsCount}/{expectedMonths}m)
            </span>
          ) : hasSavedTargetProj ? (
            <>
              {targetRealMonths > 0 && (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-slate-200 text-slate-900 border border-slate-300">
                  {targetShortLabel}: {targetRealMonths}m Real.
                </span>
              )}
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-violet-600 text-white shadow-xs">
                <Sparkles className="w-3 h-3" />
                {targetRealMonths > 0
                  ? `+ ${targetProjMonths}m Projetado`
                  : `${targetShortLabel}: ${targetProjMonths}m Projetado`}
              </span>
            </>
          ) : (
            <span
              className={cn(
                "px-2.5 py-0.5 rounded-full text-[10px] font-black border",
                row.current.entryKind === "budgeted"
                  ? "bg-sky-100 text-sky-950 border-sky-300"
                  : "bg-slate-200 text-slate-900 border-slate-300"
              )}
            >
              {targetShortLabel}: {row.current.entryKind === "budgeted" ? "Orçado" : "Realizado"} (
              {row.current.monthsCount}/{expectedMonths}m)
            </span>
          )}

          {hasSavedEqProj && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-violet-100 text-violet-950 border border-violet-300">
              <Sparkles className="w-2.5 h-2.5 text-violet-700" />
              {equivalentShortLabel}: {eqRealMonths}m Real. + {eqProjMonths}m Proj.
            </span>
          )}

          {row.equivalent.monthsCount > 0 && row.equivalent.monthsCount < expectedMonths && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-950 border border-amber-300">
              {equivalentShortLabel}: {row.equivalent.monthsCount}/{expectedMonths}m
            </span>
          )}
        </div>
      </div>

      {/* Tabela 5 colunas idêntica ao modelo: ANO | Alvo | Anterior | DIFERENÇA | % */}
      <div className="w-full overflow-x-auto custom-scrollbar">
        <table className="w-full text-xs border-collapse min-w-[460px]">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-black uppercase tracking-wider text-slate-700">
              <th className="py-2.5 px-3 text-left w-[24%]">{periodWord}</th>
              <th
                className={cn(
                  "py-2.5 px-3 text-right w-[22%]",
                  isTargetProjected
                    ? "bg-violet-100/85 text-violet-950"
                    : "bg-sky-50/80 text-sky-950"
                )}
              >
                {targetShortLabel}
                {isTargetProjected && (
                  <span className="block text-[9px] font-extrabold text-violet-700 normal-case tracking-normal">
                    Projetado
                  </span>
                )}
                {hasSavedTargetProj && (
                  <span className="block text-[9px] font-extrabold text-violet-700 normal-case tracking-normal">
                    {targetRealMonths > 0
                      ? `${targetRealMonths}m Real. + ${targetProjMonths}m Proj.`
                      : "Valor Projetado"}
                  </span>
                )}
              </th>
              <th
                className={cn(
                  "py-2.5 px-3 text-right w-[22%]",
                  (isEqProjected || hasSavedEqProj) && "bg-violet-50/70 text-violet-950"
                )}
              >
                {equivalentShortLabel}
                {hasSavedEqProj && (
                  <span className="block text-[9px] font-extrabold text-violet-700 normal-case tracking-normal">
                    {eqRealMonths > 0
                      ? `${eqRealMonths}m Real. + ${eqProjMonths}m Proj.`
                      : "Valor Projetado"}
                  </span>
                )}
              </th>
              <th className="py-2.5 px-3 text-right w-[20%]">DIFERENÇA</th>
              <th className="py-2.5 px-2.5 text-center w-[12%]">%</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200">
            {/* Linha 1: ORÇAMENTO */}
            <tr className="hover:bg-slate-50/70">
              <td className="py-2.5 px-3 font-extrabold text-slate-900 whitespace-nowrap">
                {budgetRowLabel}
              </td>
              <td
                className={cn(
                  "py-2.5 px-3 text-right font-black whitespace-nowrap",
                  isTargetProjected
                    ? "bg-violet-50/75 text-violet-950"
                    : "bg-sky-50/35 text-slate-950"
                )}
              >
                {row.current.monthsCount > 0 ? formatCurrency(currExp, 2) : "-"}
              </td>
              <td className="py-2.5 px-3 text-right font-semibold text-slate-700 whitespace-nowrap">
                {row.equivalent.monthsCount > 0 ? formatCurrency(eqExp, 2) : "-"}
              </td>
              <td className="py-2.5 px-3 text-right font-bold text-slate-800 whitespace-nowrap">
                {row.current.monthsCount > 0 && row.equivalent.monthsCount > 0
                  ? formatSignedCurrency(currExp - eqExp)
                  : "-"}
              </td>
              <td className="py-2.5 px-2.5 text-center">
                <PctBadge metric={deltaExp} decimals={1} />
              </td>
            </tr>

            {isEmployeeCostCard ? (
              /* Áreas de apoio com indicador de Custo Funcionário (sem Tonelada e sem R$/kg) */
              <tr className="bg-slate-50/60 hover:bg-slate-100/60">
                <td className="py-2.5 px-3 font-black text-slate-950 whitespace-nowrap">
                  CUSTO FUNCIONÁRIO
                  <span className="block text-[9px] font-semibold text-slate-500">
                    Média mensal (R$/func.)
                  </span>
                </td>
                <td
                  className={cn(
                    "py-2.5 px-3 text-right font-heading font-black text-sm whitespace-nowrap",
                    isTargetProjected
                      ? "bg-violet-100/85 text-violet-950"
                      : "bg-sky-100/55 text-slate-950"
                  )}
                >
                  {currEmpCost !== null ? formatCurrency(currEmpCost, 2) : "-"}
                </td>
                <td className="py-2.5 px-3 text-right font-bold text-slate-800 whitespace-nowrap">
                  {eqEmpCost !== null ? formatCurrency(eqEmpCost, 2) : "-"}
                </td>
                <td className="py-2.5 px-3 text-right font-bold text-slate-700 whitespace-nowrap">
                  {currEmpCost !== null && eqEmpCost !== null
                    ? formatSignedCurrency(currEmpCost - eqEmpCost)
                    : "-"}
                </td>
                <td className="py-2.5 px-2.5 text-center">
                  <PctBadge metric={deltaEmpCost} decimals={2} />
                </td>
              </tr>
            ) : (
              <>
                {/* Linha 2: TONELADA / VOLUME */}
                <tr className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-3 font-extrabold text-slate-900 whitespace-nowrap">
                    {volumeRowLabel}
                  </td>
                  <td
                    className={cn(
                      "py-2.5 px-3 text-right font-black whitespace-nowrap",
                      isTargetProjected
                        ? "bg-violet-50/75 text-violet-950"
                        : "bg-sky-50/35 text-slate-950"
                    )}
                  >
                    {currVol > 0
                      ? showTons
                        ? formatTons(currVol)
                        : formatWeightKg(currVol)
                      : "-"}
                  </td>
                  <td className="py-2.5 px-3 text-right font-semibold text-slate-700 whitespace-nowrap">
                    {eqVol > 0
                      ? showTons
                        ? formatTons(eqVol)
                        : formatWeightKg(eqVol)
                      : "-"}
                  </td>
                  <td className="py-2.5 px-3 text-right font-bold text-slate-800 whitespace-nowrap">
                    {currVol > 0 && eqVol > 0
                      ? formatSignedKg(currVol - eqVol, showTons)
                      : "-"}
                  </td>
                  <td className="py-2.5 px-2.5 text-center">
                    <PctBadge metric={deltaVol} decimals={1} />
                  </td>
                </tr>

                {/* Linha 3: R$ / KG */}
                <tr className="bg-slate-50/60 hover:bg-slate-100/60">
                  <td className="py-2.5 px-3 font-black text-slate-950 whitespace-nowrap">
                    R$ / KG
                    {hasPartialVolNote && (
                      <span className="block text-[9px] font-semibold text-amber-800">
                        Base: {partialVolMonths}m c/ prod.
                      </span>
                    )}
                  </td>
                  <td
                    className={cn(
                      "py-2.5 px-3 text-right font-heading font-black text-sm whitespace-nowrap",
                      isTargetProjected
                        ? "bg-violet-100/85 text-violet-950"
                        : "bg-sky-100/55 text-slate-950"
                    )}
                  >
                    {formatCostRate(currCostKg)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-bold text-slate-800 whitespace-nowrap">
                    {formatCostRate(eqCostKg)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-bold text-slate-700 whitespace-nowrap">
                    {formatSignedCostRate(currCostKg, eqCostKg)}
                  </td>
                  <td className="py-2.5 px-2.5 text-center">
                    <PctBadge metric={deltaCostKg} decimals={2} />
                  </td>
                </tr>
              </>
            )}

            {/* Linha 4 opcional: R$ / UN para unidades Big Bag que controlam peças */}
            {row.tracksUnits && !isHero && (
              <tr className="hover:bg-slate-50/70">
                <td className="py-2 px-3 font-bold text-slate-700 whitespace-nowrap">
                  R$ / UN
                </td>
                <td
                  className={cn(
                    "py-2 px-3 text-right font-extrabold whitespace-nowrap",
                    isTargetProjected
                      ? "bg-violet-50/75 text-violet-950"
                      : "bg-sky-50/35 text-slate-900"
                  )}
                >
                  {formatCostRate(row.current.costPerUnit)}
                </td>
                <td className="py-2 px-3 text-right font-semibold text-slate-700 whitespace-nowrap">
                  {formatCostRate(row.equivalent.costPerUnit)}
                </td>
                <td className="py-2 px-3 text-right font-semibold text-slate-600 whitespace-nowrap">
                  {formatSignedCostRate(row.current.costPerUnit, row.equivalent.costPerUnit)}
                </td>
                <td className="py-2 px-2.5 text-center">
                  <PctBadge metric={row.deltasVsEquivalent.costPerUnit} decimals={2} />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function RealizedProjectionBreakdownCard({
  consolidatedRow,
  costBasis,
  periodScope,
  scopeLabel,
}: {
  consolidatedRow: EntityComparisonRow;
  costBasis: CostBasis;
  periodScope: PeriodScope;
  scopeLabel: string;
}) {
  // Prioriza o período que possui composição híbrida (ex.: 2026 no comparativo 2027 vs 2026 ou 2026 vs Orç. 2026)
  const pickHybrid = (s: SemesterSummary) =>
    (s.realizedMonthsCount ?? 0) > 0 && (s.projectedMonthsCount ?? 0) > 0;

  const summary = pickHybrid(consolidatedRow.current)
    ? consolidatedRow.current
    : pickHybrid(consolidatedRow.equivalent)
      ? consolidatedRow.equivalent
      : null;

  if (!summary) return null;

  const realMonths = summary.realizedMonthsCount ?? 0;
  const projMonths = summary.projectedMonthsCount ?? 0;
  const totalMonths = realMonths + projMonths;

  const realAmount =
    costBasis === "excl_depreciation"
      ? (summary.realizedExpenseExclDep ?? 0)
      : (summary.realizedExpense ?? 0);
  const projAmount =
    costBasis === "excl_depreciation"
      ? (summary.projectedExpenseExclDep ?? 0)
      : (summary.projectedExpense ?? 0);
  const totalAmount =
    costBasis === "excl_depreciation" ? summary.expenseExclDep : summary.totalExpense;
  const budgetRefAmount = summary.budgetedReferenceExpense ?? 0;

  const realPeriodDesc =
    periodScope === 0
      ? "Jan a Out (dados reais)"
      : periodScope === 2
        ? "Jul a Out (dados reais)"
        : `${realMonths} meses reais`;

  const projPeriodDesc =
    projMonths === 2
      ? `Nov e Dez (média dos ${realMonths} meses)`
      : `${projMonths}m pela média realizada`;

  return (
    <div className="chrome-card p-4 sm:p-5 border-violet-300/85 bg-gradient-to-br from-white via-slate-50/70 to-violet-50/55 space-y-3.5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-slate-900 text-white">
              <Calculator className="w-3.5 h-3.5 text-sky-300" />
              COMPOSIÇÃO {summary.year} ({scopeLabel})
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-violet-100 text-violet-950 border border-violet-300">
              <Sparkles className="w-3 h-3 text-violet-700" />
              Realizado + Média Projetada em Nov/Dez
            </span>
          </div>
          <p className="text-xs font-semibold text-slate-700">
            O total de <strong className="text-slate-950">{summary.year}</strong> acima (
            <strong className="text-slate-950">{formatCurrency(totalAmount, 2)}</strong>) soma os{" "}
            <strong className="text-slate-950">{realMonths} meses realizados</strong> com a{" "}
            <strong className="text-violet-900">
              média mensal aplicada como valor projetado em Novembro e Dezembro
            </strong>
            .
          </p>
        </div>

        {budgetRefAmount > 0 && (
          <div className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs shrink-0 self-start md:self-auto">
            <span className="text-[10px] uppercase font-extrabold text-slate-500 block">
              Orçado {summary.year} (Referência)
            </span>
            <span className="font-heading font-black text-slate-900">
              {formatCurrency(budgetRefAmount, 2)}
            </span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr_auto_1fr] items-stretch gap-2.5">
        {/* Bloco 1: Apenas meses realizados */}
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 flex flex-col justify-between gap-1 min-w-0 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] uppercase tracking-wider font-black text-slate-600">
              Realizado ({realMonths} meses)
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-slate-100 text-slate-800 border border-slate-300">
              REAL
            </span>
          </div>
          <span className="font-heading font-black text-lg sm:text-xl text-slate-950 truncate">
            {formatCurrency(realAmount, 2)}
          </span>
          <span className="text-[11px] font-semibold text-slate-600">{realPeriodDesc}</span>
        </div>

        <div className="hidden md:flex items-center justify-center text-slate-400">
          <Plus className="w-5 h-5 stroke-[2.5]" />
        </div>

        {/* Bloco 2: Projeção Nov + Dez pela média */}
        <div className="projection-surface p-3.5 flex flex-col justify-between gap-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] uppercase tracking-wider font-black text-violet-950">
              Projetado ({projMonths} meses)
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-violet-600 text-white">
              PROJETADO
            </span>
          </div>
          <span className="font-heading font-black text-lg sm:text-xl text-violet-950 truncate">
            {formatCurrency(projAmount, 2)}
          </span>
          <span className="text-[11px] font-bold text-violet-900">{projPeriodDesc}</span>
        </div>

        <div className="hidden md:flex items-center justify-center text-slate-400">
          <Equal className="w-5 h-5 stroke-[2.5]" />
        </div>

        {/* Bloco 3: Total exibido na tabela */}
        <div className="rounded-xl border-2 border-sky-300 bg-sky-50/70 p-3.5 flex flex-col justify-between gap-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] uppercase tracking-wider font-black text-sky-950">
              Total {summary.year} ({totalMonths} meses)
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-sky-700 text-white">
              {realMonths}R + {projMonths}P
            </span>
          </div>
          <span className="font-heading font-black text-lg sm:text-xl text-slate-950 truncate">
            {formatCurrency(totalAmount, 2)}
          </span>
          <span className="text-[11px] font-semibold text-sky-950">
            Base comparativa exibida na tabela acima
          </span>
        </div>
      </div>
    </div>
  );
}

export function EntityMatrixOverview({
  consolidatedRow,
  factoryRows,
  supportRows,
  targetShortLabel,
  equivalentShortLabel,
  periodScope,
  costBasis,
  scopeLabel,
}: EntityMatrixOverviewProps) {
  // Padrão em kg (ex.: 12.498.744) idêntico à planilha onde ORÇAMENTO / VOLUME = R$/KG, com botão 1-clique p/ toneladas
  const [showTons, setShowTons] = useState<boolean>(false);

  const showConsolidatedCard = factoryRows.length + supportRows.length > 1;
  const activeOverviewRow = showConsolidatedCard
    ? consolidatedRow
    : factoryRows[0] ?? supportRows[0] ?? consolidatedRow;

  return (
    <section className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="font-heading font-black text-lg sm:text-xl text-slate-950">
            Quadro Geral e Tabelas Individuais por Entidade
          </h2>
          <p className="text-xs font-semibold text-slate-600">
            Visão principal com Orçamento, Volume, R$/kg, Diferença absoluta e variação percentual de{" "}
            <strong className="text-slate-900">{targetShortLabel}</strong> frente a{" "}
            <strong className="text-slate-900">{equivalentShortLabel}</strong> ({scopeLabel}).
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowTons((prev) => !prev)}
          className="glossy-pill glossy-pill-white px-3.5 py-2 text-xs gap-1.5 min-h-[44px] self-start sm:self-auto"
          title="Alternar exibição da linha TONELADA entre quilos exatos (kg) e toneladas (t)"
        >
          <Scale className="w-3.5 h-3.5 text-sky-700" />
          <span>{showTons ? "Volume em Toneladas (t)" : "Volume em Quilos (kg)"}</span>
        </button>
      </div>

      {/* 1. Tabela Consolidada Geral do Escopo */}
      {showConsolidatedCard && (
        <EntitySummaryCard
          row={consolidatedRow}
          targetShortLabel={targetShortLabel}
          equivalentShortLabel={equivalentShortLabel}
          periodScope={periodScope}
          costBasis={costBasis}
          showTons={showTons}
          isHero
        />
      )}

      {/* 1.1 Card explicativo à parte: Realizado (10m) + Projetado (Nov/Dez pela média) = Total 2026 */}
      <RealizedProjectionBreakdownCard
        consolidatedRow={activeOverviewRow}
        costBasis={costBasis}
        periodScope={periodScope}
        scopeLabel={scopeLabel}
      />

      {/* 2. Tabelas Individuais: Fábricas Próprias e Terceiros Big Bag */}
      {factoryRows.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-heading font-black text-sm sm:text-base text-slate-900 flex items-center gap-2">
              <Factory className="w-4 h-4 text-sky-700 shrink-0" />
              <span>Fábricas Próprias e Unidades Big Bag ({factoryRows.length})</span>
            </h3>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {factoryRows.map((row) => (
              <EntitySummaryCard
                key={row.entityId}
                row={row}
                targetShortLabel={targetShortLabel}
                equivalentShortLabel={equivalentShortLabel}
                periodScope={periodScope}
                costBasis={costBasis}
                showTons={showTons}
              />
            ))}
          </div>
        </div>
      )}

      {/* 3. Tabelas Individuais: Centros de Apoio e Logística */}
      {supportRows.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-heading font-black text-sm sm:text-base text-slate-900 flex items-center gap-2">
              <Truck className="w-4 h-4 text-sky-700 shrink-0" />
              <span>Logística e Centros de Apoio ({supportRows.length})</span>
            </h3>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {supportRows.map((row) => (
              <EntitySummaryCard
                key={row.entityId}
                row={row}
                targetShortLabel={targetShortLabel}
                equivalentShortLabel={equivalentShortLabel}
                periodScope={periodScope}
                costBasis={costBasis}
                showTons={showTons}
              />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
