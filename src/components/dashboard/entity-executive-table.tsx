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
  previousLabel: string;
  showSequentialComparison: boolean;
  costBasis: CostBasis;
}

function DeltaPill({ metric }: { metric: DeltaMetric }) {
  const tone =
    metric.sentiment === "positive"
      ? "bg-emerald-50 text-emerald-950 border-emerald-300"
      : metric.sentiment === "negative"
        ? "bg-rose-50 text-rose-950 border-rose-300"
        : "bg-slate-100 text-slate-700 border-slate-300";

  return (
    <span className={cn("inline-block px-2 py-0.5 rounded-full text-[11px] font-black border", tone)}>
      {formatDeltaPct(metric.delta)}
    </span>
  );
}

export function EntityExecutiveTable({
  title,
  subtitle,
  iconKind,
  rows,
  targetLabel,
  equivalentLabel,
  previousLabel,
  showSequentialComparison,
  costBasis,
}: EntityExecutiveTableProps) {
  const Icon = iconKind === "factory" ? Factory : Truck;

  const getCostKg = (row: EntityComparisonRow, period: "current" | "equivalent" | "previous") =>
    costBasis === "excl_depreciation" ? row[period].costPerKgExclDep : row[period].costPerKg;

  const getExpense = (row: EntityComparisonRow, period: "current" | "equivalent" | "previous") =>
    costBasis === "excl_depreciation" ? row[period].expenseExclDep : row[period].totalExpense;

  const getDeltaCostKg = (row: EntityComparisonRow) =>
    costBasis === "excl_depreciation"
      ? row.deltasVsEquivalent.costPerKgExclDep
      : row.deltasVsEquivalent.costPerKg;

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
          {rows.length} entidades exibidas
        </span>
      </div>

      {/* Visão Desktop / Tablet (md+): Tabela Completa com Scroll Isolado */}
      <div className="hidden md:block w-full overflow-x-auto custom-scrollbar">
        <table className="w-full text-xs text-left border-collapse min-w-[760px]">
          <thead>
            <tr className="border-b-2 border-slate-200 text-slate-700 uppercase tracking-wider text-[11px] font-extrabold">
              <th className="py-3 px-3">Entidade</th>
              <th className="py-3 px-3 text-right">Volume ({targetLabel})</th>
              <th className="py-3 px-3 text-right">Gasto ({targetLabel})</th>
              <th className="py-3 px-3 text-right">R$/kg ({equivalentLabel})</th>
              <th className="py-3 px-3 text-right">R$/kg ({targetLabel})</th>
              <th className="py-3 px-3 text-center">Var. vs {equivalentLabel}</th>
              {iconKind === "factory" && <th className="py-3 px-3 text-right">R$/un ({targetLabel})</th>}
              {showSequentialComparison && (
                <th className="py-3 px-3 text-center">Var. vs {previousLabel}</th>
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
                      <span className="text-[10px] font-semibold text-slate-500">
                        {row.current.entryKind === "budgeted" ? "Orçado" : "Realizado"} •{" "}
                        {row.current.monthsCount}/6 meses
                      </span>
                    </div>
                  </div>
                </td>
                <td className="py-3 px-3 text-right font-semibold text-slate-800">
                  {formatTons(row.current.volumeKg)}
                </td>
                <td className="py-3 px-3 text-right font-bold text-slate-900">
                  {formatCompactCurrency(getExpense(row, "current"))}
                </td>
                <td className="py-3 px-3 text-right font-semibold text-slate-600">
                  {formatUnitCurrency(getCostKg(row, "equivalent"), "kg")}
                </td>
                <td className="py-3 px-3 text-right font-black font-heading text-slate-950 text-sm">
                  {formatUnitCurrency(getCostKg(row, "current"), "kg")}
                </td>
                <td className="py-3 px-3 text-center">
                  <DeltaPill metric={getDeltaCostKg(row)} />
                </td>
                {iconKind === "factory" && (
                  <td className="py-3 px-3 text-right font-bold text-slate-900">
                    {row.tracksUnits ? formatUnitCurrency(row.current.costPerUnit, "un") : "-"}
                  </td>
                )}
                {showSequentialComparison && (
                  <td className="py-3 px-3 text-center">
                    <DeltaPill metric={row.deltasVsPrevious.costPerKg} />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Visão Mobile (< md): Card Stacking Ergonômico sem Scroll Horizontal */}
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
                <span className="text-[11px] font-semibold text-slate-600">
                  {row.current.entryKind === "budgeted" ? "Orçado" : "Realizado"} •{" "}
                  {row.current.monthsCount}/6 meses
                </span>
              </div>
              <DeltaPill metric={getDeltaCostKg(row)} />
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="bg-white rounded-lg border border-slate-200 p-2">
                <span className="text-[10px] uppercase font-bold text-slate-500 block">
                  R$/kg ({targetLabel})
                </span>
                <span className="font-black text-slate-950">
                  {formatUnitCurrency(getCostKg(row, "current"), "kg")}
                </span>
              </div>
              <div className="bg-white rounded-lg border border-slate-200 p-2">
                <span className="text-[10px] uppercase font-bold text-slate-500 block">
                  R$/kg ({equivalentLabel})
                </span>
                <span className="font-bold text-slate-700">
                  {formatUnitCurrency(getCostKg(row, "equivalent"), "kg")}
                </span>
              </div>
              <div className="bg-white rounded-lg border border-slate-200 p-2">
                <span className="text-[10px] uppercase font-bold text-slate-500 block">Gasto Total</span>
                <span className="font-bold text-slate-900">
                  {formatCompactCurrency(getExpense(row, "current"))}
                </span>
              </div>
              <div className="bg-white rounded-lg border border-slate-200 p-2">
                <span className="text-[10px] uppercase font-bold text-slate-500 block">
                  {row.tracksUnits ? "R$/un" : "Volume"}
                </span>
                <span className="font-bold text-slate-900">
                  {row.tracksUnits
                    ? formatUnitCurrency(row.current.costPerUnit, "un")
                    : formatTons(row.current.volumeKg)}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
