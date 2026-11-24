"use client";

import React, { useMemo, useState } from "react";
import { BarChart3, MousePointerClick } from "lucide-react";
import { CostBasis, EntityComparisonRow } from "@/types/budget";
import { cn } from "@/lib/utils";
import {
  formatCompactCurrency,
  formatCurrency,
  formatDeltaPct,
  formatTons,
  formatUnitCurrency,
  formatUnits,
} from "@/lib/formatters";
import { classifyDelta } from "@/lib/budget/calculations";

type ChartMetric = "costPerKg" | "costPerUnit" | "totalExpense" | "volumeKg";

interface SemesterComparisonChartProps {
  rows: EntityComparisonRow[];
  targetLabel: string;
  equivalentLabel: string;
  costBasis: CostBasis;
}

function pickMetricValue(
  summary: EntityComparisonRow["current"],
  metric: ChartMetric,
  costBasis: CostBasis
): number {
  if (metric === "costPerKg") {
    return (costBasis === "excl_depreciation" ? summary.costPerKgExclDep : summary.costPerKg) ?? 0;
  }
  if (metric === "costPerUnit") return summary.costPerUnit ?? 0;
  if (metric === "totalExpense") {
    return costBasis === "excl_depreciation" ? summary.expenseExclDep : summary.totalExpense;
  }
  return summary.volumeKg;
}

function formatMetricValue(val: number, metric: ChartMetric): string {
  if (metric === "costPerKg") return val > 0 ? formatUnitCurrency(val, "kg") : "-";
  if (metric === "costPerUnit") return val > 0 ? formatUnitCurrency(val, "un") : "-";
  if (metric === "totalExpense") return formatCompactCurrency(val);
  return formatTons(val);
}

export function SemesterComparisonChart({
  rows,
  targetLabel,
  equivalentLabel,
  costBasis,
}: SemesterComparisonChartProps) {
  const [metric, setMetric] = useState<ChartMetric>("costPerKg");

  const items = useMemo(() => {
    return rows
      .filter((r) => {
        if (metric === "costPerUnit" && !r.tracksUnits) return false;
        const currVal = pickMetricValue(r.current, metric, costBasis);
        const eqVal = pickMetricValue(r.equivalent, metric, costBasis);
        return currVal > 0 || eqVal > 0;
      })
      .map((r) => {
        const currVal = pickMetricValue(r.current, metric, costBasis);
        const eqVal = pickMetricValue(r.equivalent, metric, costBasis);
        const delta = classifyDelta(
          currVal > 0 ? currVal : null,
          eqVal > 0 ? eqVal : null,
          metric === "volumeKg"
        );
        return { row: r, currVal, eqVal, delta };
      });
  }, [rows, metric, costBasis]);

  const [selectedId, setSelectedId] = useState<string>("");
  const activeItem = items.find((i) => i.row.entityId === selectedId) ?? items[0] ?? null;

  const maxValue = useMemo(
    () => Math.max(...items.flatMap((i) => [i.currVal, i.eqVal]), 1),
    [items]
  );

  const metricTabs: { id: ChartMetric; label: string }[] = [
    { id: "costPerKg", label: "R$/kg" },
    { id: "costPerUnit", label: "R$/un" },
    { id: "totalExpense", label: "Gasto Total" },
    { id: "volumeKg", label: "Volume (t)" },
  ];

  return (
    <section className="chrome-card p-4 sm:p-6 space-y-4 min-w-0">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <div>
          <h2 className="font-heading font-black text-base sm:text-lg text-slate-950 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-sky-700 shrink-0" />
            <span>Comparativo por Entidade: {equivalentLabel} vs {targetLabel}</span>
          </h2>
          <p className="text-xs text-slate-600 font-semibold mt-0.5">
            Confronto direto com o mesmo semestre do ano anterior por unidade produtiva e centro de apoio
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Métrica do gráfico">
          {metricTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={metric === tab.id}
              onClick={() => setMetric(tab.id)}
              className={cn(
                "glossy-pill px-3 py-1.5 text-xs min-h-[40px]",
                metric === tab.id ? "glossy-pill-blue" : "glossy-pill-white"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Legenda de Cores */}
      <div className="flex flex-wrap items-center gap-4 text-xs font-bold text-slate-700">
        <span className="inline-flex items-center gap-2">
          <span className="w-3.5 h-3.5 rounded bg-slate-400 inline-block" />
          Base Equivalente ({equivalentLabel})
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-3.5 h-3.5 rounded bg-sky-600 inline-block" />
          Período Alvo ({targetLabel})
        </span>
      </div>

      {items.length === 0 ? (
        <div className="py-10 text-center text-sm font-semibold text-slate-500">
          Sem dados lançados para esta métrica no período selecionado.
        </div>
      ) : (
        <div className="w-full overflow-x-auto custom-scrollbar pb-2">
          <div
            className="h-56 pt-8 flex items-end gap-3 sm:gap-4"
            style={{ minWidth: `${Math.max(items.length * 86, 480)}px` }}
          >
            {items.map((item) => {
              const eqHeight = item.eqVal > 0 ? Math.max(Math.round((item.eqVal / maxValue) * 100), 5) : 0;
              const currHeight = item.currVal > 0 ? Math.max(Math.round((item.currVal / maxValue) * 100), 5) : 0;
              const isSelected = activeItem?.row.entityId === item.row.entityId;

              const badgeTone =
                item.delta.sentiment === "positive"
                  ? "bg-emerald-100 text-emerald-950 border-emerald-300"
                  : item.delta.sentiment === "negative"
                    ? "bg-rose-100 text-rose-950 border-rose-300"
                    : "bg-slate-100 text-slate-800 border-slate-300";

              return (
                <button
                  key={item.row.entityId}
                  type="button"
                  onClick={() => setSelectedId(item.row.entityId)}
                  className={cn(
                    "flex-1 min-w-[74px] h-full flex flex-col justify-end items-center gap-1.5 rounded-xl px-1.5 py-1 transition-all cursor-pointer focus:outline-none",
                    isSelected ? "bg-sky-50/90 ring-2 ring-sky-500" : "hover:bg-slate-50"
                  )}
                >
                  {/* Variação percentual no topo */}
                  <span
                    className={cn(
                      "px-1.5 py-0.5 rounded-full text-[10px] font-black border whitespace-nowrap",
                      badgeTone
                    )}
                  >
                    {formatDeltaPct(item.delta.delta)}
                  </span>

                  {/* Par de Barras */}
                  <div className="w-full flex-1 flex items-end justify-center gap-1.5 pt-1">
                    <div
                      style={{ height: `${eqHeight}%` }}
                      className="w-4 sm:w-5 rounded-t-md bg-gradient-to-t from-slate-500 to-slate-300 transition-all duration-300"
                      title={`${item.row.name} (${equivalentLabel}): ${formatMetricValue(item.eqVal, metric)}`}
                    />
                    <div
                      style={{ height: `${currHeight}%` }}
                      className="w-4 sm:w-5 rounded-t-md bg-gradient-to-t from-sky-700 to-sky-400 shadow-sm transition-all duration-300"
                      title={`${item.row.name} (${targetLabel}): ${formatMetricValue(item.currVal, metric)}`}
                    />
                  </div>

                  {/* Nome da Entidade */}
                  <span className="text-[11px] font-bold text-slate-900 leading-tight text-center line-clamp-2 min-h-[28px] flex items-center">
                    {item.row.name.replace(" (Consolidado)", "")}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Painel de Inspeção Tátil da Entidade Selecionada */}
      {activeItem && (
        <div className="p-3.5 sm:p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-heading font-black text-sm sm:text-base text-slate-950">
                {activeItem.row.name}
              </span>
              <span
                className={cn(
                  "px-2.5 py-0.5 rounded-full text-[11px] font-black border",
                  activeItem.delta.sentiment === "positive"
                    ? "bg-emerald-50 text-emerald-950 border-emerald-300"
                    : activeItem.delta.sentiment === "negative"
                      ? "bg-rose-50 text-rose-950 border-rose-300"
                      : "bg-slate-100 text-slate-800 border-slate-300"
                )}
              >
                Variação: {formatDeltaPct(activeItem.delta.delta)}
              </span>
            </div>
            <p className="text-xs text-slate-600 font-semibold flex items-center gap-1.5">
              <MousePointerClick className="w-3.5 h-3.5 text-sky-700 shrink-0" />
              <span>Toque em qualquer entidade acima para comparar os números detalhados</span>
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 text-xs">
            <div className="bg-white border border-slate-200 rounded-lg px-3 py-2">
              <span className="text-[10px] uppercase font-bold text-slate-500 block">{equivalentLabel}</span>
              <span className="font-black text-slate-900 font-heading">
                {formatMetricValue(activeItem.eqVal, metric)}
              </span>
            </div>
            <div className="bg-white border border-sky-200 rounded-lg px-3 py-2">
              <span className="text-[10px] uppercase font-bold text-sky-700 block">{targetLabel}</span>
              <span className="font-black text-sky-950 font-heading">
                {formatMetricValue(activeItem.currVal, metric)}
              </span>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg px-3 py-2">
              <span className="text-[10px] uppercase font-bold text-slate-500 block">Gasto Alvo</span>
              <span className="font-bold text-slate-900">
                {formatCurrency(
                  costBasis === "excl_depreciation"
                    ? activeItem.row.current.expenseExclDep
                    : activeItem.row.current.totalExpense,
                  0
                )}
              </span>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg px-3 py-2">
              <span className="text-[10px] uppercase font-bold text-slate-500 block">
                {activeItem.row.tracksUnits ? "Unidades Alvo" : "Volume Alvo"}
              </span>
              <span className="font-bold text-slate-900">
                {activeItem.row.tracksUnits
                  ? formatUnits(activeItem.row.current.unitsProduced)
                  : formatTons(activeItem.row.current.volumeKg)}
              </span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
