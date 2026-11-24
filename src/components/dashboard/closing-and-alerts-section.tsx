"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Gauge,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import {
  DeviationAlert,
  EntityForecastProfile,
  ForecastOverview,
  PeriodScope,
} from "@/types/budget";
import { computeScopedClosingSummary } from "@/lib/budget/forecasting";
import {
  formatCompactCurrency,
  formatDeltaPct,
  formatTons,
  formatUnitCurrency,
} from "@/lib/formatters";
import { cn } from "@/lib/utils";

interface ClosingAndAlertsSectionProps {
  forecasting: ForecastOverview;
  scopedProfiles: EntityForecastProfile[];
  targetYear: number;
  targetSemester: PeriodScope;
  scopeLabel: string;
  costBasisLabel: string;
}

function formatAlertMetric(alert: DeviationAlert): {
  actual: string;
  p10: string;
  p50: string;
  p90: string;
} {
  if (alert.metric === "costPerKg") {
    return {
      actual: formatUnitCurrency(alert.actual, "kg"),
      p10: formatUnitCurrency(alert.band.p10, "kg"),
      p50: formatUnitCurrency(alert.band.p50, "kg"),
      p90: formatUnitCurrency(alert.band.p90, "kg"),
    };
  }
  if (alert.metric === "volumeKg") {
    return {
      actual: formatTons(alert.actual),
      p10: formatTons(alert.band.p10),
      p50: formatTons(alert.band.p50),
      p90: formatTons(alert.band.p90),
    };
  }
  return {
    actual: formatCompactCurrency(alert.actual),
    p10: formatCompactCurrency(alert.band.p10),
    p50: formatCompactCurrency(alert.band.p50),
    p90: formatCompactCurrency(alert.band.p90),
  };
}

function computeMarkerPct(value: number, p10: number, p90: number): number {
  const minBound = p10 * 0.8;
  const maxBound = p90 * 1.2;
  if (maxBound <= minBound) return 50;
  const raw = ((value - minBound) / (maxBound - minBound)) * 100;
  return Math.min(96, Math.max(4, raw));
}

export function ClosingAndAlertsSection({
  forecasting,
  scopedProfiles,
  targetYear,
  targetSemester,
  scopeLabel,
  costBasisLabel,
}: ClosingAndAlertsSectionProps) {
  const [simulatedCutoff, setSimulatedCutoff] = useState<number | null>(null);

  const totalMonths = targetSemester === 0 ? 12 : 6;
  const cutOptions = targetSemester === 0 ? [3, 6, 9] : [2, 3, 4];
  const effectiveCutoff =
    simulatedCutoff !== null && simulatedCutoff < totalMonths ? simulatedCutoff : null;

  const closing = useMemo(() => {
    return computeScopedClosingSummary(
      scopedProfiles,
      targetYear,
      targetSemester,
      effectiveCutoff
    );
  }, [effectiveCutoff, scopedProfiles, targetSemester, targetYear]);

  const autoRealizedCount = useMemo(() => {
    const auto = computeScopedClosingSummary(scopedProfiles, targetYear, targetSemester, null);
    return auto.realizedMonthsCount;
  }, [scopedProfiles, targetSemester, targetYear]);

  const isOverrun = closing.projectedOverrunExpense > 0 && (closing.projectedOverrunPct ?? 0) > 0.005;
  const isSaving = closing.projectedOverrunExpense < 0 && (closing.projectedOverrunPct ?? 0) < -0.005;

  const maxMonthExp = useMemo(() => {
    const vals = closing.monthlyBreakdown.flatMap((m) => [
      m.actualOrBudgetedExpense,
      m.projectedExpense,
    ]);
    return Math.max(...vals, 1);
  }, [closing.monthlyBreakdown]);

  return (
    <section className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5">
      {/* 1. Projeção de Fechamento do Semestre (7 colunas em XL) */}
      <div className="xl:col-span-7 chrome-card p-4 sm:p-6 space-y-4 border-violet-300/90 ring-1 ring-violet-400/35 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-slate-200">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="glossy-pill glossy-pill-violet px-3 py-1 text-[11px] gap-1.5 cursor-default">
                <TrendingUp className="w-3.5 h-3.5" />
                <span>PROJEÇÃO DE FECHAMENTO</span>
              </span>
              <span className="text-xs font-extrabold text-slate-700">
                {forecasting.targetLabel} • {costBasisLabel}
              </span>
            </div>
            <h2 className="font-heading font-black text-base sm:text-lg text-slate-950">
              Ritmo de Fechamento do Semestre ({scopeLabel})
            </h2>
            <p className="text-xs font-semibold text-slate-600">
              Combina os meses realizados com a projeção estatística sazonal (em violeta) dos meses restantes para antecipar desvios frente ao orçamento.
            </p>
          </div>
        </div>

        {/* Seletor de corte de meses realizados (Real ou Simulação rápida 2m/3m/4m) */}
        <div className="space-y-1.5">
          <span className="block text-[10px] uppercase tracking-wider font-extrabold text-violet-900">
            Corte de Meses Realizados vs Meses Projetados
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              type="button"
              onClick={() => setSimulatedCutoff(null)}
              className={cn(
                "glossy-pill px-2.5 py-2 text-[11px] min-h-[44px]",
                effectiveCutoff === null ? "glossy-pill-navy" : "glossy-pill-white"
              )}
            >
              Real Banco ({autoRealizedCount}/{totalMonths}m)
            </button>
            {cutOptions.map((cut) => (
              <button
                key={cut}
                type="button"
                onClick={() => setSimulatedCutoff(cut)}
                className={cn(
                  "glossy-pill px-2.5 py-2 text-[11px] min-h-[44px]",
                  effectiveCutoff === cut ? "glossy-pill-violet" : "glossy-pill-white"
                )}
              >
                Simular {cut}m Real. + {totalMonths - cut}m Proj.
              </button>
            ))}
          </div>
        </div>

        {/* 3 Blocos Principais de Fechamento */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1 min-w-0">
            <span className="text-[10px] uppercase font-extrabold text-slate-600 block">
              Realizado Acumulado ({closing.realizedMonthsCount}/{totalMonths}m)
            </span>
            <span className="font-heading font-black text-lg text-slate-950 block truncate">
              {formatCompactCurrency(closing.realizedExpenseSoFar)}
            </span>
            <span className="text-[11px] font-semibold text-slate-500 block">
              Meses já consolidados
            </span>
          </div>

          <div className="projection-surface p-3 space-y-1 min-w-0">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] uppercase font-extrabold text-violet-900 truncate">
                Restante ({closing.remainingMonthsCount}/{totalMonths}m)
              </span>
              <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-violet-600 text-white shrink-0">
                PROJEÇÃO
              </span>
            </div>
            <span className="font-heading font-black text-lg text-violet-950 block truncate">
              {formatCompactCurrency(closing.projectedRemainingExpense)}
            </span>
            <span className="text-[11px] font-bold text-violet-800 block truncate">
              Estimativa estatística restante
            </span>
          </div>

          <div className="rounded-xl border-2 border-violet-500 bg-violet-100/75 p-3 space-y-1 min-w-0 shadow-sm">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] uppercase font-black text-violet-950 truncate">
                Fechamento Projetado
              </span>
              <Sparkles className="w-3.5 h-3.5 text-violet-700 shrink-0" />
            </div>
            <span className="font-heading font-black text-lg text-violet-950 block truncate">
              {formatCompactCurrency(closing.projectedTotalExpense)}
            </span>
            <div className="flex flex-wrap items-center gap-1 text-[11px] font-extrabold text-violet-900">
              <span>{formatUnitCurrency(closing.projectedCostPerKg, "kg")}</span>
              <span className="text-violet-600">•</span>
              <span>Orç.: {formatCompactCurrency(closing.budgetedTotalExpense)}</span>
            </div>
          </div>
        </div>

        {/* Sinalizador de Estouro ou Economia frente ao Orçamento */}
        <div
          className={cn(
            "rounded-xl border px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs",
            isOverrun
              ? "bg-rose-50 border-rose-300 text-rose-950"
              : isSaving
                ? "bg-emerald-50 border-emerald-300 text-emerald-950"
                : "bg-violet-50/80 border-violet-300 text-violet-950"
          )}
        >
          <div className="flex items-center gap-2 font-bold">
            {isOverrun ? (
              <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-violet-700 shrink-0" />
            )}
            <span>
              {isOverrun
                ? `Alerta de estouro projetado de ${formatCompactCurrency(closing.projectedOverrunExpense)} frente à referência do semestre.`
                : isSaving
                  ? `Fechamento projetado ${formatCompactCurrency(Math.abs(closing.projectedOverrunExpense))} abaixo da referência orçada.`
                  : "Fechamento projetado alinhado com a referência orçada do semestre."}
            </span>
          </div>
          {closing.projectedOverrunPct !== null && (
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-white/90 border border-current self-start sm:self-auto shrink-0">
              {formatDeltaPct(closing.projectedOverrunPct)} vs Orçado
            </span>
          )}
        </div>

        {/* Grade visual mês a mês (Realizado em Azul-Noite vs Projetado em Violeta Tracejado) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 pt-1">
          {closing.monthlyBreakdown.map((m) => {
            const isProj = m.status === "projected";
            const value = isProj ? m.projectedExpense : m.actualOrBudgetedExpense;
            const barPct = Math.max(10, Math.round((value / maxMonthExp) * 100));
            return (
              <div
                key={m.month}
                className={cn(
                  "rounded-xl p-2.5 flex flex-col justify-between gap-2 min-w-0",
                  isProj
                    ? "projection-surface"
                    : "bg-slate-900 text-white border border-slate-800"
                )}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={cn(
                      "text-[11px] font-black",
                      isProj ? "text-violet-950" : "text-white"
                    )}
                  >
                    {m.label}
                  </span>
                  <span
                    className={cn(
                      "px-1.5 py-0.5 rounded text-[9px] font-black uppercase",
                      isProj
                        ? "bg-violet-600 text-white"
                        : "bg-slate-700 text-sky-200"
                    )}
                  >
                    {isProj ? "PROJ." : "REAL."}
                  </span>
                </div>

                <div className="h-10 flex items-end bg-black/5 rounded-md p-1">
                  <div
                    style={{ height: `${barPct}%` }}
                    className={cn(
                      "w-full rounded-xs transition-all",
                      isProj
                        ? "bg-gradient-to-t from-violet-700 to-violet-400"
                        : "bg-gradient-to-t from-sky-500 to-cyan-300"
                    )}
                  />
                </div>

                <div className="space-y-0.5">
                  <span
                    className={cn(
                      "text-xs font-black block truncate",
                      isProj ? "text-violet-950" : "text-white"
                    )}
                  >
                    {formatCompactCurrency(value)}
                  </span>
                  <span
                    className={cn(
                      "text-[10px] font-semibold block truncate",
                      isProj ? "text-violet-800" : "text-slate-300"
                    )}
                  >
                    {formatUnitCurrency(
                      isProj ? m.projectedCostPerKg : m.actualOrBudgetedCostPerKg,
                      "kg"
                    )}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 2. Painel de Alertas de Desvio Orçado vs Banda P10–P90 (5 colunas em XL) */}
      <div className="xl:col-span-5 chrome-card p-4 sm:p-6 flex flex-col justify-between gap-4 min-w-0">
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-violet-100 text-violet-950 border border-violet-300">
                  <Gauge className="w-3.5 h-3.5 text-violet-700" />
                  BANDA ESTATÍSTICA P10–P90
                </span>
              </div>
              <h2 className="font-heading font-black text-base sm:text-lg text-slate-950 mt-1">
                Alertas de Desvio (Orçado vs Tendência)
              </h2>
              <p className="text-xs font-semibold text-slate-600">
                Sinaliza fábricas e terceiros cujo valor do semestre foge da faixa esperada P10–P90 em R$/kg, Volume ou Gasto.
              </p>
            </div>

            <span
              className={cn(
                "px-2.5 py-1 rounded-full text-xs font-black border shrink-0",
                forecasting.deviationAlerts.length > 0
                  ? "bg-rose-50 text-rose-950 border-rose-300"
                  : "bg-emerald-50 text-emerald-950 border-emerald-300"
              )}
            >
              {forecasting.deviationAlerts.length}{" "}
              {forecasting.deviationAlerts.length === 1 ? "desvio" : "desvios"}
            </span>
          </div>

          {forecasting.deviationAlerts.length === 0 ? (
            <div className="projection-surface p-5 text-center space-y-2">
              <CheckCircle2 className="w-7 h-7 text-violet-700 mx-auto" />
              <p className="font-heading font-black text-sm text-violet-950">
                Nenhum desvio fora da banda P10–P90 neste escopo
              </p>
              <p className="text-xs font-semibold text-violet-900/85">
                Todos os indicadores de R$/kg, Volume e Gasto das entidades filtradas encontram-se dentro do intervalo estatístico esperado para o semestre.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1 custom-scrollbar">
              {forecasting.deviationAlerts.map((alert) => {
                const fmt = formatAlertMetric(alert);
                const actualMarker = computeMarkerPct(
                  alert.actual,
                  alert.band.p10,
                  alert.band.p90
                );
                const p10Pos = computeMarkerPct(
                  alert.band.p10,
                  alert.band.p10,
                  alert.band.p90
                );
                const p50Pos = computeMarkerPct(
                  alert.band.p50,
                  alert.band.p10,
                  alert.band.p90
                );
                const p90Pos = computeMarkerPct(
                  alert.band.p90,
                  alert.band.p10,
                  alert.band.p90
                );

                return (
                  <div
                    key={alert.id}
                    className="rounded-xl border border-violet-300 bg-violet-50/55 p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-heading font-black text-xs sm:text-sm text-slate-950 block truncate">
                          {alert.entityName} • {alert.metricLabel}
                        </span>
                        <span className="text-[11px] font-bold text-violet-900">
                          Tendência Projetada (P50): {fmt.p50} (
                          {formatDeltaPct(alert.deltaFromTrendPct)})
                        </span>
                      </div>

                      <span
                        className={cn(
                          "px-2 py-0.5 rounded-full text-[10px] font-black border shrink-0",
                          alert.severity === "high"
                            ? "bg-rose-100 text-rose-950 border-rose-300"
                            : "bg-amber-100 text-amber-950 border-amber-300"
                        )}
                      >
                        {alert.direction === "above_p90" ? "ACIMA DE P90" : "ABAIXO DE P10"}
                      </span>
                    </div>

                    {/* Régua visual da banda P10 — P50 (Violeta) — P90 vs Valor Atual */}
                    <div className="relative h-3 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        style={{
                          left: `${p10Pos}%`,
                          width: `${Math.max(4, p90Pos - p10Pos)}%`,
                        }}
                        className="absolute top-0 bottom-0 bg-violet-300/85 border-x border-violet-500"
                        title="Faixa esperada P10–P90"
                      />
                      <div
                        style={{ left: `${p50Pos}%` }}
                        className="absolute top-0 bottom-0 w-0.5 bg-violet-800"
                        title="Tendência P50"
                      />
                      <div
                        style={{ left: `calc(${actualMarker}% - 5px)` }}
                        className={cn(
                          "absolute top-0.5 w-2.5 h-2 rounded-full border border-white shadow-xs",
                          alert.severity === "high" ? "bg-rose-600" : "bg-amber-600"
                        )}
                        title="Valor Lançado"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-bold">
                      <span className="text-violet-900">
                        Banda P10–P90: {fmt.p10} a {fmt.p90}
                      </span>
                      <span className="text-slate-950 font-black">
                        Lançado: {fmt.actual}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <p className="text-[11px] font-semibold text-violet-900 bg-violet-50 border border-violet-200 rounded-xl px-3 py-2">
          {forecasting.disclaimer}
        </p>
      </div>
    </section>
  );
}
