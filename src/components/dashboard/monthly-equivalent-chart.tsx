"use client";

import React, { useMemo, useState } from "react";
import { CalendarRange, Info, MousePointerClick } from "lucide-react";
import { MonthlyPairedPoint } from "@/types/budget";
import { cn } from "@/lib/utils";
import {
  formatCompactCurrency,
  formatDeltaPct,
  formatTons,
  formatUnitCurrency,
} from "@/lib/formatters";

interface MonthlyEquivalentChartProps {
  series: MonthlyPairedPoint[];
  targetLabel: string;
  equivalentLabel: string;
  scopeLabel: string;
}

export function MonthlyEquivalentChart({
  series,
  targetLabel,
  equivalentLabel,
  scopeLabel,
}: MonthlyEquivalentChartProps) {
  const [selectedSlot, setSelectedSlot] = useState<number>(0);

  const activePoint = useMemo(
    () => series.find((p) => p.slotIndex === selectedSlot) ?? series[0] ?? null,
    [series, selectedSlot]
  );

  const hasEquivalentMonthlyData = useMemo(
    () => series.some((p) => (p.equivalentCostPerKg ?? 0) > 0 || p.equivalentExpense > 0),
    [series]
  );

  const maxCost = useMemo(
    () =>
      Math.max(
        ...series.flatMap((p) => [p.currentCostPerKg ?? 0, p.equivalentCostPerKg ?? 0]),
        0.5
      ),
    [series]
  );

  return (
    <section className="chrome-card p-4 sm:p-6 space-y-4 min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
        <div>
          <h2 className="font-heading font-black text-base sm:text-lg text-slate-950 flex items-center gap-2">
            <CalendarRange className="w-5 h-5 text-sky-700 shrink-0" />
            <span>Evolução Mês a Mês Equivalente (R$/kg)</span>
          </h2>
          <p className="text-xs text-slate-600 font-semibold mt-0.5">
            Escopo ativo: <strong className="text-slate-900">{scopeLabel}</strong> • {equivalentLabel} vs {targetLabel}
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs font-bold text-slate-700 shrink-0">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-slate-400 inline-block" />
            {equivalentLabel}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-sky-600 inline-block" />
            {targetLabel}
          </span>
        </div>
      </div>

      {!hasEquivalentMonthlyData && (
        <div className="flex items-center gap-2 text-xs font-semibold text-sky-900 bg-sky-50 border border-sky-200 rounded-xl px-3.5 py-2.5">
          <Info className="w-4 h-4 shrink-0 text-sky-700" />
          <span>
            {equivalentLabel} possui apenas fechamento semestral consolidado (sem abertura mês a mês na planilha); os totais equivalentes aparecem nos cartões e tabelas abaixo.
          </span>
        </div>
      )}

      <div className="w-full overflow-x-auto custom-scrollbar pb-1">
        <div
          className={cn(
            "h-48 pt-6 flex items-end justify-between gap-2 sm:gap-3",
            series.length > 6 && "min-w-[680px]"
          )}
        >
          {series.map((point) => {
            const eqVal = point.equivalentCostPerKg ?? 0;
            const currVal = point.currentCostPerKg ?? 0;
            const eqH = eqVal > 0 ? Math.max(Math.round((eqVal / maxCost) * 100), 6) : 0;
            const currH = currVal > 0 ? Math.max(Math.round((currVal / maxCost) * 100), 6) : 0;
            const isSelected = activePoint?.slotIndex === point.slotIndex;

            const deltaBadge =
              point.costPerKgDeltaPct === null
                ? "bg-slate-100 text-slate-700 border-slate-200"
                : point.costPerKgDeltaPct <= 0
                  ? "bg-emerald-50 text-emerald-950 border-emerald-300"
                  : "bg-rose-50 text-rose-950 border-rose-300";

            return (
              <button
                key={point.slotIndex}
                type="button"
                onClick={() => setSelectedSlot(point.slotIndex)}
                className={cn(
                  "flex-1 h-full flex flex-col justify-end items-center gap-1.5 rounded-xl px-1 py-1 transition-all cursor-pointer focus:outline-none min-w-0",
                  isSelected ? "bg-sky-50/90 ring-2 ring-sky-500" : "hover:bg-slate-50"
                )}
              >
                <span className={cn("px-1.5 py-0.5 rounded-full text-[10px] font-black border", deltaBadge)}>
                  {formatDeltaPct(point.costPerKgDeltaPct)}
                </span>

                <div className="w-full flex-1 flex items-end justify-center gap-1 sm:gap-1.5 pt-1">
                  <div
                    style={{ height: `${eqH}%` }}
                    className="w-3 sm:w-5 rounded-t-md bg-gradient-to-t from-slate-500 to-slate-300 transition-all duration-300"
                    title={`${point.labelEquivalent}: ${formatUnitCurrency(point.equivalentCostPerKg, "kg")}`}
                  />
                  <div
                    style={{ height: `${currH}%` }}
                    className="w-3 sm:w-5 rounded-t-md bg-gradient-to-t from-sky-700 to-sky-400 transition-all duration-300"
                    title={`${point.labelCurrent}: ${formatUnitCurrency(point.currentCostPerKg, "kg")}`}
                  />
                </div>

                <span className="text-[10px] sm:text-xs font-extrabold text-slate-800 truncate max-w-full">
                  {point.labelCurrent}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {activePoint && (
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
            <MousePointerClick className="w-4 h-4 text-sky-700 shrink-0" />
            <span>
              Comparação mensal: <strong className="text-slate-950">{activePoint.labelEquivalent}</strong> vs{" "}
              <strong className="text-sky-900">{activePoint.labelCurrent}</strong>
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
              <span className="text-[10px] uppercase text-slate-500 font-bold block">
                {activePoint.labelEquivalent}
              </span>
              <span className="font-black text-slate-900">
                {formatUnitCurrency(activePoint.equivalentCostPerKg, "kg")}
              </span>
            </div>
            <div className="bg-white border border-sky-200 rounded-lg px-2.5 py-1.5">
              <span className="text-[10px] uppercase text-sky-700 font-bold block">
                {activePoint.labelCurrent}
              </span>
              <span className="font-black text-sky-950">
                {formatUnitCurrency(activePoint.currentCostPerKg, "kg")}
              </span>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
              <span className="text-[10px] uppercase text-slate-500 font-bold block">Gasto Mês</span>
              <span className="font-bold text-slate-900">
                {formatCompactCurrency(activePoint.currentExpense)}
              </span>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
              <span className="text-[10px] uppercase text-slate-500 font-bold block">Volume Mês</span>
              <span className="font-bold text-slate-900">{formatTons(activePoint.currentVolumeKg)}</span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
