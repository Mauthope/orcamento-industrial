"use client";

import React, { useMemo, useState } from "react";
import { Copy, Save, Sparkles } from "lucide-react";
import { EntityRecord, EntryKind, MonthlyBudgetRecord } from "@/types/budget";
import {
  aggregateSemesterMetrics,
  classifyDelta,
  computeMonthMetrics,
} from "@/lib/budget/calculations";
import {
  formatCurrency,
  formatDeltaPct,
  formatUnitCurrency,
  formatUnits,
  formatWeightKg,
  getMonthName,
  getMonthShort,
  parseLocaleNumber,
} from "@/lib/formatters";
import { cn } from "@/lib/utils";

export interface MonthDraft {
  month: number;
  entry_kind: EntryKind;
  volume_kg: string;
  total_expense: string;
  depreciation_expense: string;
  rent_expense: string;
  investment_expense: string;
  improvement_expense: string;
  units_produced: string;
  industrialization_cost: string;
  employee_cost?: string;
  budgeted_reference_expense?: number;
  notes: string;
}

interface MonthlyBudgetGridProps {
  entity: EntityRecord;
  volumeSourceEntity: EntityRecord | null;
  year: number;
  semester: 1 | 2;
  equivalentYear: number;
  equivalentCustomLabel?: string;
  drafts: MonthDraft[];
  projectedMonths: number[];
  equivalentRows: MonthlyBudgetRecord[];
  resolvedVolumeCurrent: Record<number, number>;
  resolvedVolumeEquivalent: Record<number, number>;
  saving: boolean;
  onDraftChange: (month: number, field: keyof Omit<MonthDraft, "month" | "entry_kind" | "budgeted_reference_expense">, value: string) => void;
  onToggleMonthKind: (month: number) => void;
  onReplicatePreviousMonth: (targetMonth: number) => void;
  onDistributeExpense: (totalAnnualOrSem: number) => void;
  onSave: () => void;
}

export function draftsToMonthlyRecords(
  entityId: string,
  year: number,
  drafts: MonthDraft[]
): MonthlyBudgetRecord[] {
  return drafts.map((d) => ({
    entity_id: entityId,
    year,
    month: d.month,
    entry_kind: d.entry_kind,
    is_projected: d.entry_kind === "projected",
    volume_kg: Math.max(0, parseLocaleNumber(d.volume_kg)),
    total_expense: Math.max(0, parseLocaleNumber(d.total_expense)),
    depreciation_expense: Math.max(0, parseLocaleNumber(d.depreciation_expense)),
    rent_expense: Math.max(0, parseLocaleNumber(d.rent_expense)),
    investment_expense: Math.max(0, parseLocaleNumber(d.investment_expense)),
    improvement_expense: Math.max(0, parseLocaleNumber(d.improvement_expense)),
    units_produced: Math.max(0, parseLocaleNumber(d.units_produced)),
    industrialization_cost: Math.max(0, parseLocaleNumber(d.industrialization_cost)),
    ...(d.employee_cost !== undefined
      ? { employee_cost: Math.max(0, parseLocaleNumber(d.employee_cost)) }
      : {}),
    ...(d.budgeted_reference_expense !== undefined
      ? { budgeted_reference_expense: d.budgeted_reference_expense }
      : {}),
    notes: d.notes.trim() || null,
  }));
}

export function MonthlyBudgetGrid({
  entity,
  volumeSourceEntity,
  year,
  semester,
  equivalentYear,
  equivalentCustomLabel,
  drafts,
  projectedMonths,
  equivalentRows,
  resolvedVolumeCurrent,
  resolvedVolumeEquivalent,
  saving,
  onDraftChange,
  onToggleMonthKind,
  onReplicatePreviousMonth,
  onDistributeExpense,
  onSave,
}: MonthlyBudgetGridProps) {
  const [activeMobileMonth, setActiveMobileMonth] = useState<number>(drafts[0]?.month ?? 7);
  const [distributeInput, setDistributeInput] = useState("");

  const projectedSet = useMemo(() => {
    const s = new Set<number>(projectedMonths);
    for (const d of drafts) {
      if (d.entry_kind === "projected") s.add(d.month);
    }
    return s;
  }, [drafts, projectedMonths]);
  const hasAnyProjected = projectedSet.size > 0;
  const hasUnsavedAutoPrefill = projectedMonths.length > 0;
  const hasLinkedVolume = Boolean(entity.volume_source_entity_id);

  // Mantém o mês mobile sincronizado ao trocar de 1º Sem (1..6) para 2º Sem (7..12)
  const effectiveMobileMonth = drafts.some((d) => d.month === activeMobileMonth)
    ? activeMobileMonth
    : drafts[0]?.month ?? 1;

  const { computedMonths, currSummary, eqSummary } = useMemo(() => {
    const records = draftsToMonthlyRecords(entity.id, year, drafts);
    const currComputed = records.map((r) => {
      const vol = hasLinkedVolume ? (resolvedVolumeCurrent[r.month] ?? r.volume_kg) : r.volume_kg;
      return computeMonthMetrics(r, vol, entity.pis_cofins_rate);
    });
    const eqComputed = equivalentRows.map((r) => {
      const vol = hasLinkedVolume ? (resolvedVolumeEquivalent[r.month] ?? r.volume_kg) : r.volume_kg;
      return computeMonthMetrics(r, vol, entity.pis_cofins_rate);
    });

    return {
      computedMonths: currComputed,
      currSummary: aggregateSemesterMetrics(year, semester, currComputed),
      eqSummary: aggregateSemesterMetrics(equivalentYear, semester, eqComputed),
    };
  }, [
    drafts,
    entity.id,
    entity.pis_cofins_rate,
    equivalentRows,
    equivalentYear,
    hasLinkedVolume,
    resolvedVolumeCurrent,
    resolvedVolumeEquivalent,
    semester,
    year,
  ]);

  const activeDraft = drafts.find((d) => d.month === effectiveMobileMonth) ?? drafts[0];
  const activeComputed = computedMonths.find((c) => c.month === effectiveMobileMonth) ?? computedMonths[0];
  const isActiveMonthProjected = activeDraft ? projectedSet.has(activeDraft.month) : false;

  const deltaVolume = classifyDelta(currSummary.volumeKg, eqSummary.volumeKg, true);
  const deltaExpense = classifyDelta(currSummary.totalExpense, eqSummary.totalExpense, false);
  const deltaCostKg = classifyDelta(currSummary.costPerKg, eqSummary.costPerKg, false);
  const deltaCostUnit = classifyDelta(currSummary.costPerUnit, eqSummary.costPerUnit, false);

  const handleDistribute = () => {
    const val = parseLocaleNumber(distributeInput);
    if (val > 0) {
      onDistributeExpense(val);
      setDistributeInput("");
    }
  };

  const inputStyle = (month: number, weight: "strong" | "normal" = "strong") => {
    const isProj = projectedSet.has(month);
    return cn(
      "w-full text-right text-xs px-2 py-1.5 rounded-lg border focus:outline-none focus:ring-2 transition-colors",
      weight === "strong" ? "font-semibold" : "font-medium",
      isProj
        ? "border-violet-400 bg-violet-50/90 text-violet-950 ring-1 ring-violet-300/70 focus:ring-violet-600"
        : "border-slate-300 bg-white text-slate-950 focus:ring-sky-500"
    );
  };

  const mobileInputStyle = (month: number) => {
    const isProj = projectedSet.has(month);
    return cn(
      "w-full text-base px-3 py-2.5 rounded-xl border font-semibold min-h-[44px] focus:outline-none focus:ring-2",
      isProj
        ? "border-violet-400 bg-violet-50 text-violet-950 ring-1 ring-violet-300/70 focus:ring-violet-600"
        : "border-slate-300 bg-white text-slate-950 focus:ring-sky-500"
    );
  };

  return (
    <section
      className={cn(
        "chrome-card p-4 sm:p-6 space-y-4 min-w-0",
        hasAnyProjected && "ring-2 ring-violet-500/45 border-violet-300"
      )}
    >
      {/* Barra de Produtividade e Ação Salvar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-heading font-black text-base sm:text-lg text-slate-950">
              Grade Mensal — {entity.name} ({semester}º Sem {year})
            </h2>
            {hasAnyProjected && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-violet-600 text-white border border-violet-400 shadow-xs">
                {projectedSet.size}/6 MESES MARCADOS COMO PROJETADO
              </span>
            )}
          </div>
          <p className="text-xs text-slate-600 font-semibold mt-0.5">
            {hasLinkedVolume && volumeSourceEntity
              ? `Volume (kg) sincronizado com ${volumeSourceEntity.name}. Clique no selo de cada mês para alternar Realizado, Projetado ou Orçado.`
              : "Clique no selo de cada mês para alternar Realizado, Projetado (violeta) ou Orçado."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-full px-2.5 py-1">
            <input
              type="text"
              inputMode="decimal"
              value={distributeInput}
              onChange={(e) => setDistributeInput(e.target.value)}
              placeholder="Gasto total p/ dividir em 6x"
              className="text-base md:text-xs bg-transparent w-40 sm:w-44 focus:outline-none text-slate-900 font-semibold"
            />
            <button
              type="button"
              onClick={handleDistribute}
              className="glossy-pill glossy-pill-white px-2.5 py-1 text-[11px] gap-1 min-h-[34px]"
              title="Dividir o valor igualmente entre os 6 meses"
            >
              <Sparkles className="w-3 h-3 text-sky-700" />
              <span>Dividir 6x</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onSave}
            disabled={saving}
            className={cn(
              "glossy-pill px-5 py-2.5 text-xs gap-1.5 min-h-[44px]",
              hasUnsavedAutoPrefill ? "glossy-pill-violet" : "glossy-pill-blue"
            )}
          >
            <Save className="w-4 h-4" />
            <span>
              {saving
                ? "Salvando..."
                : hasUnsavedAutoPrefill
                  ? "Confirmar e Salvar Projeção"
                  : "Salvar Semestre"}
            </span>
          </button>
        </div>
      </div>

      {/* Legenda rápida de cores */}
      <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-slate-900 inline-block" />
          Realizado (Fechado)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-sky-600 inline-block" />
          Orçado (Salvo)
        </span>
        <span className="inline-flex items-center gap-1.5 text-violet-900 bg-violet-50 border border-violet-300 px-2 py-0.5 rounded-full">
          <span className="w-2.5 h-2.5 rounded-full bg-violet-600 inline-block" />
          Projeção Estatística (Pré-preenchida / Sugerida)
        </span>
      </div>

      {/* DESKTOP / TABLET (md+): Planilha Interativa 6 Meses + TOTAL + % vs Equivalente */}
      <div className="hidden md:block w-full overflow-x-auto custom-scrollbar">
        <table className="w-full text-xs border-collapse min-w-[940px]">
          <thead>
            <tr className="border-b-2 border-slate-200 text-slate-700 uppercase tracking-wider text-[11px] font-extrabold bg-slate-50">
              <th className="py-2.5 px-3 text-left sticky left-0 bg-slate-50 z-10 min-w-[190px]">
                Indicador / Conta
              </th>
              {drafts.map((d, idx) => {
                const isProj = projectedSet.has(d.month);
                return (
                  <th
                    key={d.month}
                    className={cn(
                      "py-2 px-2 text-right min-w-[118px]",
                      isProj && "bg-violet-100/75 text-violet-950"
                    )}
                  >
                    <div className="flex flex-col items-end gap-1">
                      <div className="flex items-center justify-end gap-1">
                        <span>{getMonthShort(d.month)}</span>
                        {idx > 0 && (
                          <button
                            type="button"
                            onClick={() => onReplicatePreviousMonth(d.month)}
                            className="p-1 rounded hover:bg-sky-100 text-sky-700 cursor-pointer"
                            title={`Copiar valores de ${getMonthShort(drafts[idx - 1].month)}`}
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onToggleMonthKind(d.month)}
                        title="Alternar mês entre Realizado, Projetado e Orçado"
                        className={cn(
                          "px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wide border cursor-pointer transition-colors",
                          isProj
                            ? "bg-violet-600 text-white border-violet-500"
                            : d.entry_kind === "realized"
                              ? "bg-slate-900 text-white border-slate-800"
                              : "bg-sky-100 text-sky-950 border-sky-300"
                        )}
                      >
                        {d.entry_kind === "projected"
                          ? "PROJETADO"
                          : isProj
                            ? "PROJEÇÃO"
                            : d.entry_kind === "realized"
                              ? "REALIZADO"
                              : "ORÇADO"}
                      </button>
                    </div>
                  </th>
                );
              })}
              <th
                className={cn(
                  "py-2.5 px-3 text-right min-w-[125px]",
                  hasAnyProjected
                    ? "bg-violet-100/80 text-violet-950"
                    : "bg-sky-50/70 text-sky-950"
                )}
              >
                TOTAL {semester}º/{String(year).slice(-2)}
              </th>
              <th className="py-2.5 px-3 text-center bg-slate-100 min-w-[100px]">
                vs {equivalentCustomLabel ?? `${semester}º/${String(equivalentYear).slice(-2)}`}
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200">
            {/* Volume (kg) ou Custo Funcionário */}
            {entity.tracks_employee_cost ? (
              <tr>
                <td className="py-2 px-3 font-extrabold text-slate-900 sticky left-0 bg-white">
                  Custo Funcionário (R$/func)
                </td>
                {drafts.map((d) => (
                  <td
                    key={d.month}
                    className={cn("py-1.5 px-1.5", projectedSet.has(d.month) && "bg-violet-50/35")}
                  >
                    <input
                      type="text"
                      inputMode="decimal"
                      value={d.employee_cost ?? "0"}
                      onChange={(e) => onDraftChange(d.month, "employee_cost", e.target.value)}
                      className={inputStyle(d.month)}
                    />
                  </td>
                ))}
                <td
                  className={cn(
                    "py-2 px-3 text-right font-black",
                    hasAnyProjected ? "bg-violet-50 text-violet-950" : "bg-sky-50/40 text-slate-950"
                  )}
                >
                  {currSummary.employeeCostAvg != null
                    ? formatCurrency(currSummary.employeeCostAvg, 2)
                    : "-"}
                </td>
                <td className="py-2 px-3 text-center bg-slate-50 font-black">
                  {formatDeltaPct(
                    classifyDelta(
                      currSummary.employeeCostAvg ?? null,
                      eqSummary.employeeCostAvg ?? null,
                      false
                    ).delta
                  )}
                </td>
              </tr>
            ) : (
              <tr>
                <td className="py-2 px-3 font-extrabold text-slate-900 sticky left-0 bg-white">
                  {hasLinkedVolume ? "Volume Herdado (kg)" : "Volume Produzido/Proj. (kg)"}
                </td>
                {drafts.map((d, i) => (
                  <td
                    key={d.month}
                    className={cn("py-1.5 px-1.5 text-right", projectedSet.has(d.month) && "bg-violet-50/35")}
                  >
                    {hasLinkedVolume ? (
                      <span
                        className={cn(
                          "font-semibold px-2",
                          projectedSet.has(d.month) ? "text-violet-900 font-bold" : "text-slate-600"
                        )}
                      >
                        {formatWeightKg(computedMonths[i]?.volumeKg ?? 0)}
                      </span>
                    ) : (
                      <input
                        type="text"
                        inputMode="decimal"
                        value={d.volume_kg}
                        onChange={(e) => onDraftChange(d.month, "volume_kg", e.target.value)}
                        className={inputStyle(d.month)}
                      />
                    )}
                  </td>
                ))}
                <td
                  className={cn(
                    "py-2 px-3 text-right font-black",
                    hasAnyProjected ? "bg-violet-50 text-violet-950" : "bg-sky-50/40 text-slate-950"
                  )}
                >
                  {formatWeightKg(currSummary.volumeKg)}
                </td>
                <td className="py-2 px-3 text-center bg-slate-50 font-black">
                  {formatDeltaPct(deltaVolume.delta)}
                </td>
              </tr>
            )}

            {/* Gastos Total */}
            <tr>
              <td className="py-2 px-3 font-extrabold text-slate-900 sticky left-0 bg-white">
                Gastos Total (R$)
              </td>
              {drafts.map((d) => (
                <td
                  key={d.month}
                  className={cn("py-1.5 px-1.5", projectedSet.has(d.month) && "bg-violet-50/35")}
                >
                  <input
                    type="text"
                    inputMode="decimal"
                    value={d.total_expense}
                    onChange={(e) => onDraftChange(d.month, "total_expense", e.target.value)}
                    className={inputStyle(d.month)}
                  />
                </td>
              ))}
              <td
                className={cn(
                  "py-2 px-3 text-right font-black",
                  hasAnyProjected ? "bg-violet-50 text-violet-950" : "bg-sky-50/40 text-slate-950"
                )}
              >
                {formatCurrency(currSummary.totalExpense)}
              </td>
              <td className="py-2 px-3 text-center bg-slate-50 font-black">
                {formatDeltaPct(deltaExpense.delta)}
              </td>
            </tr>

            {/* Referência secundária do Orçado 2026 (quando presente) */}
            {(currSummary.budgetedReferenceExpense ?? 0) > 0 && (
              <tr className="bg-slate-50/50">
                <td className="py-1.5 px-3 font-bold text-slate-600 sticky left-0 bg-slate-50">
                  Ref. Orçado {year} (R$)
                </td>
                {computedMonths.map((c) => (
                  <td key={c.month} className="py-1.5 px-2 text-right font-semibold text-slate-600">
                    {formatCurrency(c.budgetedReferenceExpense)}
                  </td>
                ))}
                <td className="py-1.5 px-3 text-right font-extrabold bg-slate-100 text-slate-800">
                  {formatCurrency(currSummary.budgetedReferenceExpense ?? 0)}
                </td>
                <td className="py-1.5 px-3 text-center bg-slate-50 text-[11px] font-bold text-slate-500">
                  Ref.
                </td>
              </tr>
            )}

            {/* R$/KG calculado (oculto para áreas de apoio com Custo Funcionário) */}
            {!entity.tracks_employee_cost && (
            <tr className={cn(hasAnyProjected ? "bg-violet-50/70" : "bg-slate-50/80")}>
              <td
                className={cn(
                  "py-2 px-3 font-black sticky left-0",
                  hasAnyProjected ? "text-violet-950 bg-violet-50" : "text-sky-900 bg-slate-50"
                )}
              >
                R$/kg (Calculado)
              </td>
              {computedMonths.map((c) => (
                <td
                  key={c.month}
                  className={cn(
                    "py-2 px-2 text-right font-extrabold",
                    projectedSet.has(c.month) ? "text-violet-950" : "text-slate-900"
                  )}
                >
                  {formatUnitCurrency(c.costPerKg, "kg")}
                </td>
              ))}
              <td
                className={cn(
                  "py-2 px-3 text-right font-black",
                  hasAnyProjected ? "bg-violet-200/70 text-violet-950" : "bg-sky-100/70 text-sky-950"
                )}
              >
                {formatUnitCurrency(currSummary.costPerKg, "kg")}
              </td>
              <td
                className={cn(
                  "py-2 px-3 text-center font-black",
                  deltaCostKg.sentiment === "positive"
                    ? "bg-emerald-50 text-emerald-900"
                    : deltaCostKg.sentiment === "negative"
                      ? "bg-rose-50 text-rose-900"
                      : "bg-slate-100 text-slate-800"
                )}
              >
                {formatDeltaPct(deltaCostKg.delta)}
              </td>
            </tr>
            )}

            {/* Depreciação */}
            <tr>
              <td className="py-2 px-3 font-bold text-slate-700 sticky left-0 bg-white">
                Depreciação (R$)
              </td>
              {drafts.map((d) => (
                <td
                  key={d.month}
                  className={cn("py-1.5 px-1.5", projectedSet.has(d.month) && "bg-violet-50/35")}
                >
                  <input
                    type="text"
                    inputMode="decimal"
                    value={d.depreciation_expense}
                    onChange={(e) => onDraftChange(d.month, "depreciation_expense", e.target.value)}
                    className={inputStyle(d.month, "normal")}
                  />
                </td>
              ))}
              <td className="py-2 px-3 text-right font-bold bg-sky-50/40 text-slate-800">
                {formatCurrency(currSummary.depreciationExpense)}
              </td>
              <td className="py-2 px-3 text-center bg-slate-50 text-slate-500">-</td>
            </tr>

            {/* Gasto S/ Depreciação + R$/kg S/ Dep */}
            <tr className="bg-slate-50/60">
              <td className="py-2 px-3 font-bold text-slate-700 sticky left-0 bg-slate-50">
                Gasto S/ Depreciação (R$/kg)
              </td>
              {computedMonths.map((c) => (
                <td key={c.month} className="py-2 px-2 text-right font-semibold text-slate-700">
                  {formatUnitCurrency(c.costPerKgExclDep, "kg")}
                </td>
              ))}
              <td className="py-2 px-3 text-right font-extrabold bg-sky-50/50 text-slate-900">
                {formatCurrency(currSummary.expenseExclDep)}
              </td>
              <td className="py-2 px-3 text-center bg-slate-50 font-bold text-slate-700">
                {formatUnitCurrency(currSummary.costPerKgExclDep, "kg")}
              </td>
            </tr>

            {/* Aluguéis (para entidades de apoio) */}
            {entity.tracks_rent && (
              <>
                <tr>
                  <td className="py-2 px-3 font-bold text-slate-700 sticky left-0 bg-white">
                    Aluguéis (R$)
                  </td>
                  {drafts.map((d) => (
                    <td
                      key={d.month}
                      className={cn("py-1.5 px-1.5", projectedSet.has(d.month) && "bg-violet-50/35")}
                    >
                      <input
                        type="text"
                        inputMode="decimal"
                        value={d.rent_expense}
                        onChange={(e) => onDraftChange(d.month, "rent_expense", e.target.value)}
                        className={inputStyle(d.month, "normal")}
                      />
                    </td>
                  ))}
                  <td className="py-2 px-3 text-right font-bold bg-sky-50/40 text-slate-800">
                    {formatCurrency(currSummary.rentExpense)}
                  </td>
                  <td className="py-2 px-3 text-center bg-slate-50 text-slate-500">-</td>
                </tr>
                <tr className="bg-slate-50/60">
                  <td className="py-2 px-3 font-bold text-slate-700 sticky left-0 bg-slate-50">
                    R$/kg S/ Dep. e Aluguéis
                  </td>
                  {computedMonths.map((c) => (
                    <td key={c.month} className="py-2 px-2 text-right font-semibold text-slate-700">
                      {formatUnitCurrency(c.costPerKgExclDepAndRent, "kg")}
                    </td>
                  ))}
                  <td className="py-2 px-3 text-right font-extrabold bg-sky-50/50 text-slate-900">
                    {formatCurrency(currSummary.expenseExclDepAndRent)}
                  </td>
                  <td className="py-2 px-3 text-center bg-slate-50 font-bold text-slate-700">
                    {formatUnitCurrency(currSummary.costPerKgExclDepAndRent, "kg")}
                  </td>
                </tr>
              </>
            )}

            {/* Unidades e R$/UN */}
            {entity.tracks_units && (
              <>
                <tr>
                  <td className="py-2 px-3 font-extrabold text-slate-900 sticky left-0 bg-white">
                    Unidades Produzidas/Proj.
                  </td>
                  {drafts.map((d) => (
                    <td
                      key={d.month}
                      className={cn("py-1.5 px-1.5", projectedSet.has(d.month) && "bg-violet-50/35")}
                    >
                      <input
                        type="text"
                        inputMode="decimal"
                        value={d.units_produced}
                        onChange={(e) => onDraftChange(d.month, "units_produced", e.target.value)}
                        className={inputStyle(d.month)}
                      />
                    </td>
                  ))}
                  <td className="py-2 px-3 text-right font-black bg-sky-50/40 text-slate-950">
                    {formatUnits(currSummary.unitsProduced)}
                  </td>
                  <td className="py-2 px-3 text-center bg-slate-50 font-bold">
                    {formatDeltaPct(classifyDelta(currSummary.unitsProduced, eqSummary.unitsProduced, true).delta)}
                  </td>
                </tr>

                <tr className="bg-slate-50/80">
                  <td className="py-2 px-3 font-black text-sky-900 sticky left-0 bg-slate-50">
                    R$/UN (Calculado)
                  </td>
                  {computedMonths.map((c) => (
                    <td
                      key={c.month}
                      className={cn(
                        "py-2 px-2 text-right font-extrabold",
                        projectedSet.has(c.month) ? "text-violet-950" : "text-slate-900"
                      )}
                    >
                      {formatUnitCurrency(c.costPerUnit, "un")}
                    </td>
                  ))}
                  <td className="py-2 px-3 text-right font-black bg-sky-100/70 text-sky-950">
                    {formatUnitCurrency(currSummary.costPerUnit, "un")}
                  </td>
                  <td
                    className={cn(
                      "py-2 px-3 text-center font-black",
                      deltaCostUnit.sentiment === "positive"
                        ? "bg-emerald-50 text-emerald-900"
                        : deltaCostUnit.sentiment === "negative"
                          ? "bg-rose-50 text-rose-900"
                          : "bg-slate-100 text-slate-800"
                    )}
                  >
                    {formatDeltaPct(deltaCostUnit.delta)}
                  </td>
                </tr>
              </>
            )}

            {/* Industrialização + PIS/COFINS */}
            {entity.tracks_industrialization && (
              <>
                <tr>
                  <td className="py-2 px-3 font-bold text-slate-800 sticky left-0 bg-white">
                    {entity.industrialization_label} (R$)
                  </td>
                  {drafts.map((d) => (
                    <td
                      key={d.month}
                      className={cn("py-1.5 px-1.5", projectedSet.has(d.month) && "bg-violet-50/35")}
                    >
                      <input
                        type="text"
                        inputMode="decimal"
                        value={d.industrialization_cost}
                        onChange={(e) => onDraftChange(d.month, "industrialization_cost", e.target.value)}
                        className={inputStyle(d.month)}
                      />
                    </td>
                  ))}
                  <td className="py-2 px-3 text-right font-black bg-sky-50/40 text-slate-900">
                    {formatCurrency(currSummary.industrializationCost)}
                  </td>
                  <td className="py-2 px-3 text-center bg-slate-50 font-bold text-slate-700">
                    {formatUnitCurrency(currSummary.industrializationPerUnit, "un")}
                  </td>
                </tr>

                <tr className="bg-slate-50/60">
                  <td className="py-2 px-3 font-bold text-slate-600 sticky left-0 bg-slate-50">
                    Líquido s/ PIS/COFINS ({(entity.pis_cofins_rate * 100).toFixed(2)}%)
                  </td>
                  {computedMonths.map((c) => (
                    <td key={c.month} className="py-2 px-2 text-right font-semibold text-slate-700">
                      {formatCurrency(c.netIndustrialization, 0)}
                    </td>
                  ))}
                  <td className="py-2 px-3 text-right font-extrabold bg-sky-50/50 text-slate-900">
                    {formatCurrency(currSummary.netIndustrialization)}
                  </td>
                  <td className="py-2 px-3 text-center bg-slate-50 text-[11px] font-bold text-slate-600">
                    -{formatCurrency(currSummary.pisCofinsDiscount, 0)}
                  </td>
                </tr>
              </>
            )}

            {/* Investimento e Melhoria */}
            {entity.tracks_investment && (
              <>
                <tr>
                  <td className="py-2 px-3 font-bold text-slate-700 sticky left-0 bg-white">
                    Investimento (R$)
                  </td>
                  {drafts.map((d) => (
                    <td
                      key={d.month}
                      className={cn("py-1.5 px-1.5", projectedSet.has(d.month) && "bg-violet-50/35")}
                    >
                      <input
                        type="text"
                        inputMode="decimal"
                        value={d.investment_expense}
                        onChange={(e) => onDraftChange(d.month, "investment_expense", e.target.value)}
                        className={inputStyle(d.month, "normal")}
                      />
                    </td>
                  ))}
                  <td className="py-2 px-3 text-right font-bold bg-sky-50/40 text-slate-800">
                    {formatCurrency(currSummary.investmentExpense)}
                  </td>
                  <td className="py-2 px-3 text-center bg-slate-50">-</td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-bold text-slate-700 sticky left-0 bg-white">
                    Melhoria (R$)
                  </td>
                  {drafts.map((d) => (
                    <td
                      key={d.month}
                      className={cn("py-1.5 px-1.5", projectedSet.has(d.month) && "bg-violet-50/35")}
                    >
                      <input
                        type="text"
                        inputMode="decimal"
                        value={d.improvement_expense}
                        onChange={(e) => onDraftChange(d.month, "improvement_expense", e.target.value)}
                        className={inputStyle(d.month, "normal")}
                      />
                    </td>
                  ))}
                  <td className="py-2 px-3 text-right font-bold bg-sky-50/40 text-slate-800">
                    {formatCurrency(currSummary.improvementExpense)}
                  </td>
                  <td className="py-2 px-3 text-center bg-slate-50">-</td>
                </tr>
              </>
            )}
          </tbody>
        </table>
      </div>

      {/* MOBILE (< md): Navegação por Pílulas de Mês + Formulário Ergonômico */}
      <div className="md:hidden space-y-4">
        <div className="grid grid-cols-3 gap-1.5">
          {drafts.map((d) => {
            const isProj = projectedSet.has(d.month);
            const isActive = effectiveMobileMonth === d.month;
            return (
              <button
                key={d.month}
                type="button"
                onClick={() => setActiveMobileMonth(d.month)}
                className={cn(
                  "glossy-pill py-2 px-2 text-xs min-h-[44px] gap-1",
                  isActive
                    ? isProj
                      ? "glossy-pill-violet"
                      : "glossy-pill-blue"
                    : "glossy-pill-white"
                )}
              >
                <span>{getMonthShort(d.month)}</span>
                {isProj && (
                  <span className="text-[9px] font-black px-1 rounded bg-violet-200 text-violet-950">
                    PROJ
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {activeDraft && activeComputed && (
          <div
            className={cn(
              "rounded-xl border p-3.5 space-y-3",
              isActiveMonthProjected
                ? "projection-surface border-violet-400"
                : "border-slate-200 bg-slate-50"
            )}
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2">
              <div>
                <span className="font-heading font-black text-sm text-slate-950 block">
                  {getMonthName(activeDraft.month)} de {year}
                </span>
                <button
                  type="button"
                  onClick={() => onToggleMonthKind(activeDraft.month)}
                  className={cn(
                    "mt-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase border",
                    isActiveMonthProjected
                      ? "bg-violet-600 text-white border-violet-500"
                      : activeDraft.entry_kind === "realized"
                        ? "bg-slate-900 text-white border-slate-800"
                        : "bg-sky-100 text-sky-950 border-sky-300"
                  )}
                >
                  {isActiveMonthProjected
                    ? "PROJEÇÃO SUGERIDA (toque p/ Real./Orç.)"
                    : activeDraft.entry_kind === "realized"
                      ? "Mês Realizado (toque p/ Orçado)"
                      : "Mês Orçado (toque p/ Realizado)"}
                </button>
              </div>
              <span
                className={cn(
                  "text-xs font-black border px-2.5 py-1 rounded-full shrink-0",
                  isActiveMonthProjected
                    ? "bg-violet-100 text-violet-950 border-violet-300"
                    : "text-sky-800 bg-sky-50 border-sky-200"
                )}
              >
                {formatUnitCurrency(activeComputed.costPerKg, "kg")}
              </span>
            </div>

            {!hasLinkedVolume && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Volume (kg)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={activeDraft.volume_kg}
                  onChange={(e) => onDraftChange(activeDraft.month, "volume_kg", e.target.value)}
                  className={mobileInputStyle(activeDraft.month)}
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Gastos Total (R$)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={activeDraft.total_expense}
                onChange={(e) => onDraftChange(activeDraft.month, "total_expense", e.target.value)}
                className={mobileInputStyle(activeDraft.month)}
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Depreciação (R$)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={activeDraft.depreciation_expense}
                onChange={(e) =>
                  onDraftChange(activeDraft.month, "depreciation_expense", e.target.value)
                }
                className={mobileInputStyle(activeDraft.month)}
              />
            </div>

            {entity.tracks_rent && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Aluguéis (R$)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={activeDraft.rent_expense}
                  onChange={(e) => onDraftChange(activeDraft.month, "rent_expense", e.target.value)}
                  className={mobileInputStyle(activeDraft.month)}
                />
              </div>
            )}

            {entity.tracks_units && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Unidades Produzidas / Projetadas
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={activeDraft.units_produced}
                  onChange={(e) => onDraftChange(activeDraft.month, "units_produced", e.target.value)}
                  className={mobileInputStyle(activeDraft.month)}
                />
              </div>
            )}

            {entity.tracks_industrialization && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {entity.industrialization_label} (R$)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={activeDraft.industrialization_cost}
                  onChange={(e) =>
                    onDraftChange(activeDraft.month, "industrialization_cost", e.target.value)
                  }
                  className={mobileInputStyle(activeDraft.month)}
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 text-xs">
              <div className="bg-white rounded-lg border border-slate-200 p-2">
                <span className="text-[10px] uppercase font-bold text-slate-500 block">
                  Total Semestre R$/kg
                </span>
                <span className="font-black text-slate-950">
                  {formatUnitCurrency(currSummary.costPerKg, "kg")}
                </span>
              </div>
              <div className="bg-white rounded-lg border border-slate-200 p-2">
                <span className="text-[10px] uppercase font-bold text-slate-500 block">
                  Var. vs {semester}º/{String(equivalentYear).slice(-2)}
                </span>
                <span className="font-black text-slate-950">
                  {formatDeltaPct(deltaCostKg.delta)}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
