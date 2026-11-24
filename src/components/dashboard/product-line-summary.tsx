import React from "react";
import { Boxes } from "lucide-react";
import { ProductLineSummary } from "@/types/budget";
import { cn } from "@/lib/utils";
import {
  formatCompactCurrency,
  formatDeltaPct,
  formatTons,
  formatUnitCurrency,
  formatUnits,
} from "@/lib/formatters";

interface ProductLineSummaryProps {
  lines: ProductLineSummary[];
  targetLabel: string;
  equivalentLabel: string;
  previousLabel: string;
  showSequentialComparison: boolean;
}

export function ProductLineSummarySection({
  lines,
  targetLabel,
  equivalentLabel,
  previousLabel,
  showSequentialComparison,
}: ProductLineSummaryProps) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-heading font-black text-base sm:text-lg text-slate-950 flex items-center gap-2">
          <Boxes className="w-5 h-5 text-sky-700 shrink-0" />
          <span>Consolidado por Linha de Big Bag</span>
        </h2>
        <span className="text-xs font-bold text-slate-600">
          Inclui rateios semestrais de linhas mistas (ex.: Esplanada)
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
        {lines.map((line) => {
          const isTotal = line.key === "bb_total";
          const kgTone =
            line.deltaCostPerKgVsEquivalent.sentiment === "positive"
              ? "bg-emerald-50 text-emerald-950 border-emerald-300"
              : line.deltaCostPerKgVsEquivalent.sentiment === "negative"
                ? "bg-rose-50 text-rose-950 border-rose-300"
                : "bg-slate-100 text-slate-800 border-slate-300";

          const unTone =
            line.deltaCostPerUnitVsEquivalent.sentiment === "positive"
              ? "bg-emerald-50 text-emerald-950 border-emerald-300"
              : line.deltaCostPerUnitVsEquivalent.sentiment === "negative"
                ? "bg-rose-50 text-rose-950 border-rose-300"
                : "bg-slate-100 text-slate-800 border-slate-300";

          return (
            <div
              key={line.key}
              className={cn(
                "chrome-card p-4 sm:p-5 flex flex-col justify-between gap-3 min-w-0",
                isTotal && "ring-2 ring-sky-500/40 bg-sky-50/25"
              )}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-heading font-black text-sm sm:text-base text-slate-950">
                      {line.title}
                    </h3>
                    <p className="text-[11px] font-semibold text-slate-600">{line.subtitle}</p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-slate-100 border border-slate-300 text-slate-800 shrink-0">
                    {targetLabel}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5 mt-4">
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-[10px] uppercase font-bold text-slate-500 block">
                      Custo R$/kg
                    </span>
                    <span className="text-base sm:text-lg font-black font-heading text-slate-950 block">
                      {formatUnitCurrency(line.current.costPerKg, "kg")}
                    </span>
                    <span className={cn("inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-black border", kgTone)}>
                      {formatDeltaPct(line.deltaCostPerKgVsEquivalent.delta)} vs {equivalentLabel}
                    </span>
                    {showSequentialComparison && (
                      <span className="block mt-1 text-[10px] font-bold text-slate-600">
                        {formatDeltaPct(line.deltaCostPerKgVsPrevious.delta)} vs {previousLabel}
                      </span>
                    )}
                  </div>

                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-[10px] uppercase font-bold text-slate-500 block">
                      Custo R$/un
                    </span>
                    <span className="text-base sm:text-lg font-black font-heading text-slate-950 block">
                      {formatUnitCurrency(line.current.costPerUnit, "un")}
                    </span>
                    <span className={cn("inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-black border", unTone)}>
                      {formatDeltaPct(line.deltaCostPerUnitVsEquivalent.delta)} vs {equivalentLabel}
                    </span>
                    {showSequentialComparison && (
                      <span className="block mt-1 text-[10px] font-bold text-slate-600">
                        {formatDeltaPct(line.deltaCostPerUnitVsPrevious.delta)} vs {previousLabel}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="pt-2.5 border-t border-slate-200 grid grid-cols-3 gap-2 text-[11px]">
                <div>
                  <span className="text-slate-500 font-semibold block">Gastos Total</span>
                  <span className="font-black text-slate-900">
                    {formatCompactCurrency(line.current.totalExpense)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 font-semibold block">Volume</span>
                  <span className="font-black text-slate-900">{formatTons(line.current.volumeKg)}</span>
                </div>
                <div>
                  <span className="text-slate-500 font-semibold block">Unidades</span>
                  <span className="font-black text-slate-900">{formatUnits(line.current.unitsProduced)}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
