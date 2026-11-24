import React from "react";
import { Building2, Factory, Truck } from "lucide-react";
import { CostBasis, DeltaMetric, EntityComparisonRow } from "@/types/budget";
import { cn } from "@/lib/utils";
import {
  formatCompactCurrency,
  formatDeltaPct,
  formatTons,
  formatUnitCurrency,
} from "@/lib/formatters";

interface EntityExecutiveTableProps {
  title: string;
  subtitle: string;
  iconKind: "factory" | "support";
  rows: EntityComparisonRow[];
  targetLabel: string;
  equivalentLabel: string;
  costBasis: CostBasis;
}

function DeltaPill({
  metric,
  compact = false,
}: {
  metric: DeltaMetric;
  compact?: boolean;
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
        "inline-block rounded-full font-black border whitespace-nowrap",
        compact ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-0.5 text-[11px]",
        tone
      )}
    >
      {formatDeltaPct(metric.delta)}
    </span>
  );
}

function PeriodBadge({ summary }: { summary: EntityComparisonRow["current"] }) {
  const kind = summary.entryKind === "budgeted" ? "Orçado" : "Realizado";
  const detail = summary.isConsolidatedOnly ? "Consolidado" : `${summary.monthsCount}/6 meses`;
  return (
    <span className="text-[10px] font-semibold text-slate-500">
      {kind} • {detail}
    </span>
  );
}

function ComparisonCell({
  currentText,
  equivalentText,
  equivalentLabel,
  delta,
  emphasize = false,
}: {
  currentText: string;
  equivalentText: string;
  equivalentLabel: string;
  delta: DeltaMetric;
  emphasize?: boolean;
}) {
  return (
    <div className="flex flex-col items-end gap-0.5">
      <div className="flex items-center justify-end gap-1.5">
        <span
          className={cn(
            "whitespace-nowrap",
            emphasize
              ? "font-black font-heading text-slate-950 text-sm"
              : "font-bold text-slate-900"
          )}
        >
          {currentText}
        </span>
        <DeltaPill metric={delta} compact />
      </div>
      <span className="text-[11px] font-semibold text-slate-500 whitespace-nowrap">
        {equivalentLabel}: {equivalentText}
      </span>
    </div>
  );
}

function MobileMetricTile({
  label,
  currentText,
  equivalentText,
  equivalentLabel,
  delta,
  emphasize = false,
}: {
  label: string;
  currentText: string;
  equivalentText: string;
  equivalentLabel: string;
  delta: DeltaMetric;
  emphasize?: boolean;
}) {
  return (
    <div className="bg-white rounded-lg border border-slate-200 p-2.5 flex flex-col gap-1 min-w-0">
      <div className="flex items-center justify-between gap-1">
        <span className="text-[10px] uppercase font-bold text-slate-500 truncate">
          {label}
        </span>
        <DeltaPill metric={delta} compact />
      </div>
      <span
        className={cn(
          "truncate",
          emphasize ? "font-black text-slate-950 text-sm" : "font-bold text-slate-900"
        )}
      >
        {currentText}
      </span>
      <span className="text-[10px] font-semibold text-slate-500 truncate">
        {equivalentLabel}: {equivalentText}
      </span>
    </div>
  );
}

export function EntityExecutiveTable({
  title,
  subtitle,
  iconKind,
  rows,
  targetLabel,
  equivalentLabel,
  costBasis,
}: EntityExecutiveTableProps) {
  if (rows.length === 0) return null;

  const Icon = iconKind === "factory" ? Factory : Truck;

  const getCostKg = (row: EntityComparisonRow, period: "current" | "equivalent") =>
    costBasis === "excl_depreciation" ? row[period].costPerKgExclDep : row[period].costPerKg;

  const getExpense = (row: EntityComparisonRow, period: "current" | "equivalent") =>
    costBasis === "excl_depreciation" ? row[period].expenseExclDep : row[period].totalExpense;

  const getDeltaCostKg = (row: EntityComparisonRow) =>
    costBasis === "excl_depreciation"
      ? row.deltasVsEquivalent.costPerKgExclDep
      : row.deltasVsEquivalent.costPerKg;

  const getDeltaExpense = (row: EntityComparisonRow) =>
    costBasis === "excl_depreciation"
      ? row.deltasVsEquivalent.expenseExclDep
      : row.deltasVsEquivalent.totalExpense;

  const expenseLabel = costBasis === "excl_depreciation" ? "Gasto S/ Deprec." : "Gasto";

  return (
    <section className="chrome-card p-4 sm:p-6 space-y-4 min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
        <div>
          <h2 className="font-heading font-black text-base sm:text-lg text-slate-950 flex items-center gap-2">
            <Icon className="w-5 h-5 text-sky-700 shrink-0" />
            <span>{title}</span>
          </h2>
          <p className="text-xs text-slate-600 font-semibold mt-0.5">{subtitle}</p>
        </div>
        <span className="text-xs font-extrabold text-slate-800 bg-slate-100 px-3 py-1 rounded-full border border-slate-300 self-start sm:self-auto">
          {rows.length} {rows.length === 1 ? "entidade exibida" : "entidades exibidas"}
        </span>
      </div>

      {/* Visão Desktop / Tablet (md+): Tabela Completa com Comparativo em Todas as Colunas */}
      <div className="hidden md:block w-full overflow-x-auto custom-scrollbar">
        <table className="w-full text-xs text-left border-collapse min-w-[760px]">
          <thead>
            <tr className="border-b-2 border-slate-200 text-slate-700 uppercase tracking-wider text-[11px] font-extrabold">
              <th className="py-3 px-3">Entidade</th>
              <th className="py-3 px-3 text-right">
                Volume
                <span className="block text-[10px] font-semibold text-slate-500 normal-case tracking-normal">
                  {targetLabel} vs {equivalentLabel}
                </span>
              </th>
              <th className="py-3 px-3 text-right">
                {expenseLabel}
                <span className="block text-[10px] font-semibold text-slate-500 normal-case tracking-normal">
                  {targetLabel} vs {equivalentLabel}
                </span>
              </th>
              <th className="py-3 px-3 text-right">
                R$/kg
                <span className="block text-[10px] font-semibold text-slate-500 normal-case tracking-normal">
                  {targetLabel} vs {equivalentLabel}
                </span>
              </th>
              {iconKind === "factory" && (
                <th className="py-3 px-3 text-right">
                  R$/un
                  <span className="block text-[10px] font-semibold text-slate-500 normal-case tracking-normal">
                    {targetLabel} vs {equivalentLabel}
                  </span>
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {rows.map((row) => (
              <tr
                key={row.entityId}
                className={cn(
                  "hover:bg-sky-50/50 transition-colors",
                  row.isVirtualConsolidation && "bg-sky-50/70 font-bold"
                )}
              >
                <td className="py-3 px-3">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <div>
                      <span className="font-extrabold text-slate-950 block">{row.name}</span>
                      <PeriodBadge summary={row.current} />
                    </div>
                  </div>
                </td>
                <td className="py-3 px-3 text-right">
                  <ComparisonCell
                    currentText={formatTons(row.current.volumeKg)}
                    equivalentText={formatTons(row.equivalent.volumeKg)}
                    equivalentLabel={equivalentLabel}
                    delta={row.deltasVsEquivalent.volumeKg}
                  />
                </td>
                <td className="py-3 px-3 text-right">
                  <ComparisonCell
                    currentText={formatCompactCurrency(getExpense(row, "current"))}
                    equivalentText={formatCompactCurrency(getExpense(row, "equivalent"))}
                    equivalentLabel={equivalentLabel}
                    delta={getDeltaExpense(row)}
                  />
                </td>
                <td className="py-3 px-3 text-right">
                  <ComparisonCell
                    currentText={formatUnitCurrency(getCostKg(row, "current"), "kg")}
                    equivalentText={formatUnitCurrency(getCostKg(row, "equivalent"), "kg")}
                    equivalentLabel={equivalentLabel}
                    delta={getDeltaCostKg(row)}
                    emphasize
                  />
                </td>
                {iconKind === "factory" && (
                  <td className="py-3 px-3 text-right">
                    {row.tracksUnits ? (
                      <ComparisonCell
                        currentText={formatUnitCurrency(row.current.costPerUnit, "un")}
                        equivalentText={formatUnitCurrency(row.equivalent.costPerUnit, "un")}
                        equivalentLabel={equivalentLabel}
                        delta={row.deltasVsEquivalent.costPerUnit}
                      />
                    ) : (
                      <span className="text-slate-400 font-semibold">-</span>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Visão Mobile (< md): Card Stacking Ergonômico */}
      <div className="grid grid-cols-1 gap-3 md:hidden">
        {rows.map((row) => (
          <div
            key={row.entityId}
            className={cn(
              "rounded-xl border border-slate-200 p-3.5 space-y-2.5",
              row.isVirtualConsolidation ? "bg-sky-50/70 border-sky-200" : "bg-slate-50/70"
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-heading font-black text-sm text-slate-950">{row.name}</h3>
                <PeriodBadge summary={row.current} />
              </div>
              <DeltaPill metric={getDeltaCostKg(row)} />
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <MobileMetricTile
                label={`R$/kg (${targetLabel})`}
                currentText={formatUnitCurrency(getCostKg(row, "current"), "kg")}
                equivalentText={formatUnitCurrency(getCostKg(row, "equivalent"), "kg")}
                equivalentLabel={equivalentLabel}
                delta={getDeltaCostKg(row)}
                emphasize
              />
              <MobileMetricTile
                label={`${expenseLabel} (${targetLabel})`}
                currentText={formatCompactCurrency(getExpense(row, "current"))}
                equivalentText={formatCompactCurrency(getExpense(row, "equivalent"))}
                equivalentLabel={equivalentLabel}
                delta={getDeltaExpense(row)}
              />
              <MobileMetricTile
                label={`Volume (${targetLabel})`}
                currentText={formatTons(row.current.volumeKg)}
                equivalentText={formatTons(row.equivalent.volumeKg)}
                equivalentLabel={equivalentLabel}
                delta={row.deltasVsEquivalent.volumeKg}
              />
              {row.tracksUnits ? (
                <MobileMetricTile
                  label={`R$/un (${targetLabel})`}
                  currentText={formatUnitCurrency(row.current.costPerUnit, "un")}
                  equivalentText={formatUnitCurrency(row.equivalent.costPerUnit, "un")}
                  equivalentLabel={equivalentLabel}
                  delta={row.deltasVsEquivalent.costPerUnit}
                />
              ) : (
                <MobileMetricTile
                  label={
                    costBasis === "excl_depreciation"
                      ? `Gasto Total (${targetLabel})`
                      : `Gasto S/ Deprec. (${targetLabel})`
                  }
                  currentText={formatCompactCurrency(
                    costBasis === "excl_depreciation"
                      ? row.current.totalExpense
                      : row.current.expenseExclDep
                  )}
                  equivalentText={formatCompactCurrency(
                    costBasis === "excl_depreciation"
                      ? row.equivalent.totalExpense
                      : row.equivalent.expenseExclDep
                  )}
                  equivalentLabel={equivalentLabel}
                  delta={
                    costBasis === "excl_depreciation"
                      ? row.deltasVsEquivalent.totalExpense
                      : row.deltasVsEquivalent.expenseExclDep
                  }
                />
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
