"use client";

import React, { useMemo, useState } from "react";
import { RotateCcw, Sliders, Sparkles, Zap } from "lucide-react";
import { EntityForecastProfile, ScenarioSimulationInput } from "@/types/budget";
import { simulateScenarioWithCovariates } from "@/lib/budget/forecasting";
import {
  formatCompactCurrency,
  formatDeltaPct,
  formatTons,
  formatUnitCurrency,
} from "@/lib/formatters";
import { cn } from "@/lib/utils";

interface CovariateSimulatorProps {
  scopedProfiles: EntityForecastProfile[];
  scopeLabel: string;
  targetLabel: string;
  costBasisLabel: string;
}

const DEFAULT_SCENARIO: ScenarioSimulationInput = {
  volumeChangePct: 0,
  energyChangePct: 0,
  contractChangePct: 0,
  rawMaterialChangePct: 0,
};

function formatSignedPct(val: number): string {
  const sign = val > 0 ? "+" : "";
  return `${sign}${val}%`;
}

export function CovariateSimulator({
  scopedProfiles,
  scopeLabel,
  targetLabel,
  costBasisLabel,
}: CovariateSimulatorProps) {
  const [scenario, setScenario] = useState<ScenarioSimulationInput>(DEFAULT_SCENARIO);
  const [showEntityTable, setShowEntityTable] = useState<boolean>(false);

  const simulation = useMemo(
    () => simulateScenarioWithCovariates(scopedProfiles, scenario),
    [scopedProfiles, scenario]
  );

  const isModified =
    scenario.volumeChangePct !== 0 ||
    scenario.energyChangePct !== 0 ||
    scenario.contractChangePct !== 0 ||
    scenario.rawMaterialChangePct !== 0;

  if (scopedProfiles.length === 0) return null;

  const applyPreset = (preset: ScenarioSimulationInput) => {
    setScenario(preset);
  };

  return (
    <section className="chrome-card p-4 sm:p-6 space-y-5 border-violet-300/90 ring-1 ring-violet-400/35 min-w-0">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="glossy-pill glossy-pill-violet px-3 py-1 text-[11px] gap-1.5 cursor-default">
              <Sliders className="w-3.5 h-3.5" />
              <span>SIMULADOR DE COVARIÁVEIS (PROJEÇÃO)</span>
            </span>
            <span className="text-xs font-extrabold text-slate-700">
              {targetLabel} • {costBasisLabel}
            </span>
          </div>
          <h2 className="font-heading font-black text-base sm:text-lg text-slate-950">
            Simulação de Gastos com Volume, Energia, Contratos e Insumos ({scopeLabel})
          </h2>
          <p className="text-xs font-semibold text-slate-600">
            Ajuste as variáveis externas para simular diluição de custo fixo por volume e impacto de tarifas energéticas ou reajustes contratuais. Todos os resultados simulados são exibidos em violeta.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          <button
            type="button"
            onClick={() =>
              applyPreset({
                volumeChangePct: 0,
                energyChangePct: 18,
                contractChangePct: 0,
                rawMaterialChangePct: 0,
              })
            }
            className="glossy-pill glossy-pill-white px-3 py-2 text-[11px] gap-1 min-h-[44px]"
          >
            <Zap className="w-3.5 h-3.5 text-violet-700" />
            <span>Energia +18%</span>
          </button>

          <button
            type="button"
            onClick={() =>
              applyPreset({
                volumeChangePct: 12,
                energyChangePct: 4,
                contractChangePct: 6,
                rawMaterialChangePct: 0,
              })
            }
            className="glossy-pill glossy-pill-white px-3 py-2 text-[11px] gap-1 min-h-[44px]"
          >
            <Sparkles className="w-3.5 h-3.5 text-violet-700" />
            <span>Expansão +12% Vol</span>
          </button>

          <button
            type="button"
            onClick={() =>
              applyPreset({
                volumeChangePct: -10,
                energyChangePct: 10,
                contractChangePct: 8,
                rawMaterialChangePct: 6,
              })
            }
            className="glossy-pill glossy-pill-white px-3 py-2 text-[11px] gap-1 min-h-[44px]"
          >
            <span>Estresse Inflação</span>
          </button>

          {isModified && (
            <button
              type="button"
              onClick={() => setScenario(DEFAULT_SCENARIO)}
              className="glossy-pill glossy-pill-red px-3 py-2 text-[11px] gap-1 min-h-[44px]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Zerar</span>
            </button>
          )}
        </div>
      </div>

      {/* Controles deslizantes das 4 covariáveis externas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="sim-vol" className="text-xs font-extrabold text-slate-900">
              Volume Previsto (kg)
            </label>
            <span className="px-2 py-0.5 rounded-full text-xs font-black bg-violet-600 text-white">
              {formatSignedPct(scenario.volumeChangePct)}
            </span>
          </div>
          <input
            id="sim-vol"
            type="range"
            min={-25}
            max={35}
            step={1}
            value={scenario.volumeChangePct}
            onChange={(e) =>
              setScenario((prev) => ({ ...prev, volumeChangePct: Number(e.target.value) }))
            }
            className="w-full accent-violet-600 h-6 cursor-pointer"
          />
          <p className="text-[10px] font-semibold text-slate-500">
            Altera parcela variável e dilui/concentra custos fixos no R$/kg.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="sim-energy" className="text-xs font-extrabold text-slate-900">
              Energia Elétrica
            </label>
            <span className="px-2 py-0.5 rounded-full text-xs font-black bg-violet-600 text-white">
              {formatSignedPct(scenario.energyChangePct)}
            </span>
          </div>
          <input
            id="sim-energy"
            type="range"
            min={-15}
            max={40}
            step={1}
            value={scenario.energyChangePct}
            onChange={(e) =>
              setScenario((prev) => ({ ...prev, energyChangePct: Number(e.target.value) }))
            }
            className="w-full accent-violet-600 h-6 cursor-pointer"
          />
          <p className="text-[10px] font-semibold text-slate-500">
            Maior peso em extrusão/tecelagem nas fábricas próprias.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="sim-contract" className="text-xs font-extrabold text-slate-900">
              Contratos / Terceiros
            </label>
            <span className="px-2 py-0.5 rounded-full text-xs font-black bg-violet-600 text-white">
              {formatSignedPct(scenario.contractChangePct)}
            </span>
          </div>
          <input
            id="sim-contract"
            type="range"
            min={-10}
            max={30}
            step={1}
            value={scenario.contractChangePct}
            onChange={(e) =>
              setScenario((prev) => ({ ...prev, contractChangePct: Number(e.target.value) }))
            }
            className="w-full accent-violet-600 h-6 cursor-pointer"
          />
          <p className="text-[10px] font-semibold text-slate-500">
            Impacta industrialização Big Bag, frete logístico e mão de obra.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="sim-raw" className="text-xs font-extrabold text-slate-900">
              Insumos / Resina PP
            </label>
            <span className="px-2 py-0.5 rounded-full text-xs font-black bg-violet-600 text-white">
              {formatSignedPct(scenario.rawMaterialChangePct)}
            </span>
          </div>
          <input
            id="sim-raw"
            type="range"
            min={-15}
            max={35}
            step={1}
            value={scenario.rawMaterialChangePct}
            onChange={(e) =>
              setScenario((prev) => ({ ...prev, rawMaterialChangePct: Number(e.target.value) }))
            }
            className="w-full accent-violet-600 h-6 cursor-pointer"
          />
          <p className="text-[10px] font-semibold text-slate-500">
            Sensibilidade de matéria-prima, aditivos, tintas e embalagens.
          </p>
        </div>
      </div>

      {/* Cards de Resultado Projetado em Destaque Violeta */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="projection-surface p-3.5 space-y-1 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] uppercase font-black text-violet-900 truncate">
              Gasto Simulado
            </span>
            <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-violet-600 text-white shrink-0">
              PROJEÇÃO
            </span>
          </div>
          <span className="font-heading font-black text-xl text-violet-950 block truncate">
            {formatCompactCurrency(simulation.projectedTotalExpense)}
          </span>
          <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-bold text-violet-900">
            <span>Base: {formatCompactCurrency(simulation.baseTotalExpense)}</span>
            <span
              className={cn(
                "px-1.5 py-0.5 rounded-full text-[10px] font-black border",
                simulation.deltaExpense > 0
                  ? "bg-rose-100 text-rose-950 border-rose-300"
                  : simulation.deltaExpense < 0
                    ? "bg-emerald-100 text-emerald-950 border-emerald-300"
                    : "bg-white text-violet-900 border-violet-300"
              )}
            >
              {formatDeltaPct(simulation.deltaExpensePct)}
            </span>
          </div>
        </div>

        <div className="projection-surface p-3.5 space-y-1 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] uppercase font-black text-violet-900 truncate">
              R$/kg Simulado
            </span>
            <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-violet-600 text-white shrink-0">
              PROJEÇÃO
            </span>
          </div>
          <span className="font-heading font-black text-xl text-violet-950 block truncate">
            {formatUnitCurrency(simulation.projectedCostPerKg, "kg")}
          </span>
          <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-bold text-violet-900">
            <span>Base: {formatUnitCurrency(simulation.baseCostPerKg, "kg")}</span>
            <span
              className={cn(
                "px-1.5 py-0.5 rounded-full text-[10px] font-black border",
                (simulation.deltaCostPerKgPct ?? 0) > 0.0005
                  ? "bg-rose-100 text-rose-950 border-rose-300"
                  : (simulation.deltaCostPerKgPct ?? 0) < -0.0005
                    ? "bg-emerald-100 text-emerald-950 border-emerald-300"
                    : "bg-white text-violet-900 border-violet-300"
              )}
            >
              {formatDeltaPct(simulation.deltaCostPerKgPct)}
            </span>
          </div>
        </div>

        <div className="projection-surface p-3.5 space-y-1 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] uppercase font-black text-violet-900 truncate">
              Volume Simulado
            </span>
            <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-violet-600 text-white shrink-0">
              PROJEÇÃO
            </span>
          </div>
          <span className="font-heading font-black text-xl text-violet-950 block truncate">
            {formatTons(simulation.projectedTotalVolumeKg)}
          </span>
          <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-bold text-violet-900">
            <span>Base: {formatTons(simulation.baseTotalVolumeKg)}</span>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-white text-violet-900 border border-violet-300">
              {formatDeltaPct(simulation.deltaVolumePct)}
            </span>
          </div>
        </div>

        <div className="projection-surface p-3.5 space-y-1 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] uppercase font-black text-violet-900 truncate">
              {simulation.projectedCostPerUnit !== null ? "Big Bag R$/un Simulado" : "Impacto Financeiro"}
            </span>
            <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-violet-600 text-white shrink-0">
              PROJEÇÃO
            </span>
          </div>
          <span className="font-heading font-black text-xl text-violet-950 block truncate">
            {simulation.projectedCostPerUnit !== null
              ? formatUnitCurrency(simulation.projectedCostPerUnit, "un")
              : `${simulation.deltaExpense >= 0 ? "+" : "-"}${formatCompactCurrency(Math.abs(simulation.deltaExpense))}`}
          </span>
          <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-bold text-violet-900">
            <span>
              {simulation.projectedCostPerUnit !== null
                ? `Base: ${formatUnitCurrency(simulation.baseCostPerUnit, "un")}`
                : "Diferença acumulada no semestre"}
            </span>
            {simulation.projectedCostPerUnit !== null && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-white text-violet-900 border border-violet-300">
                {formatDeltaPct(simulation.deltaCostPerUnitPct)}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Detalhamento opcional por entidade */}
      {simulation.entities.length > 1 && (
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setShowEntityTable((prev) => !prev)}
            className="glossy-pill glossy-pill-white px-4 py-2 text-xs min-h-[44px]"
          >
            {showEntityTable
              ? "Ocultar sensibilidade por entidade"
              : `Ver sensibilidade projetada nas ${simulation.entities.length} entidades`}
          </button>

          {showEntityTable && (
            <div className="mt-3 overflow-x-auto custom-scrollbar rounded-xl border border-violet-300 bg-violet-50/45 p-3">
              <table className="w-full text-xs text-left border-collapse min-w-[640px]">
                <thead>
                  <tr className="border-b border-violet-200 text-violet-950 uppercase text-[10px] font-black">
                    <th className="py-2 px-2">Entidade</th>
                    <th className="py-2 px-2 text-right">Gasto Base</th>
                    <th className="py-2 px-2 text-right">Gasto Simulado (Proj.)</th>
                    <th className="py-2 px-2 text-right">R$/kg Base</th>
                    <th className="py-2 px-2 text-right">R$/kg Simulado (Proj.)</th>
                    <th className="py-2 px-2 text-center">Variação Simulada</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-violet-200/70">
                  {simulation.entities.map((ent) => (
                    <tr key={ent.entityId} className="hover:bg-violet-100/50">
                      <td className="py-2 px-2 font-extrabold text-slate-950">{ent.entityName}</td>
                      <td className="py-2 px-2 text-right font-semibold text-slate-700">
                        {formatCompactCurrency(ent.baseExpense)}
                      </td>
                      <td className="py-2 px-2 text-right font-black text-violet-950">
                        {formatCompactCurrency(ent.projectedExpense)}
                      </td>
                      <td className="py-2 px-2 text-right font-semibold text-slate-700">
                        {formatUnitCurrency(ent.baseCostPerKg, "kg")}
                      </td>
                      <td className="py-2 px-2 text-right font-black text-violet-950">
                        {formatUnitCurrency(ent.projectedCostPerKg, "kg")}
                      </td>
                      <td className="py-2 px-2 text-center font-black text-violet-900">
                        {formatDeltaPct(ent.deltaExpensePct)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
