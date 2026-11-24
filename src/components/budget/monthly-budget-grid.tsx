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
  notes: string;
}

interface MonthlyBudgetGridProps {
  entity: EntityRecord;
  volumeSourceEntity: EntityRecord | null;
  year: number;
  semester: 1 | 2;
  equivalentYear: number;
  drafts: MonthDraft[];
  equivalentRows: MonthlyBudgetRecord[];
  resolvedVolumeCurrent: Record<number, number>;
  resolvedVolumeEquivalent: Record<number, number>;
  saving: boolean;
  onDraftChange: (month: number, field: keyof Omit<MonthDraft, "month" | "entry_kind">, value: string) => void;
  onReplicatePreviousMonth: (targetMonth: number) => void;
  onDistributeExpense: (totalAnnualOrSem: number) => void;
  onSave: () => void;
}

export function draftsToMonthlyRecords(
  entityId: string,
  year: number,
  entryKind: EntryKind,
  drafts: MonthDraft[]
): MonthlyBudgetRecord[] {
  return drafts.map((d) => ({
    entity_id: entityId,
    year,
    month: d.month,
    entry_kind: entryKind,
    volume_kg: Math.max(0, parseLocaleNumber(d.volume_kg)),
    total_expense: Math.max(0, parseLocaleNumber(d.total_expense)),
    depreciation_expense: Math.max(0, parseLocaleNumber(d.depreciation_expense)),
    rent_expense: Math.max(0, parseLocaleNumber(d.rent_expense)),
    investment_expense: Math.max(0, parseLocaleNumber(d.investment_expense)),
    improvement_expense: Math.max(0, parseLocaleNumber(d.improvement_expense)),
    units_produced: Math.max(0, parseLocaleNumber(d.units_produced)),
    industrialization_cost: Math.max(0, parseLocaleNumber(d.industrialization_cost)),
    notes: d.notes.trim() || null,
  }));
}

export function MonthlyBudgetGrid({
  entity,
  volumeSourceEntity,
  year,
  semester,
  equivalentYear,
  drafts,
  equivalentRows,
  resolvedVolumeCurrent,
  resolvedVolumeEquivalent,
  saving,
  onDraftChange,
  onReplicatePreviousMonth,
  onDistributeExpense,
  onSave,
}: MonthlyBudgetGridProps) {
  const [activeMobileMonth, setActiveMobileMonth] = useState<number>(drafts[0]?.month ?? 7);
  const [distributeInput, setDistributeInput] = useState("");

  const hasLinkedVolume = Boolean(entity.volume_source_entity_id);

  const { computedMonths, currSummary, eqSummary } = useMemo(() => {
    const records = draftsToMonthlyRecords(entity.id, year, drafts[0]?.entry_kind ?? "realized", drafts);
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

  const activeDraft = drafts.find((d) => d.month === activeMobileMonth) ?? drafts[0];
  const activeComputed = computedMonths.find((c) => c.month === activeMobileMonth) ?? computedMonths[0];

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

  return (
    <section className="chrome-card p-4 sm:p-6 space-y-4 min-w-0">
      {/* Barra de Produtividade e Ação Salvar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <div>
          <h2 className="font-heading font-black text-base sm:text-lg text-slate-950">
            Grade Mensal — {entity.name} ({semester}º Sem {year})
          </h2>
          <p className="text-xs text-slate-600 font-semibold mt-0.5">
            {hasLinkedVolume && volumeSourceEntity
              ? `Volume (kg) sincronizado automaticamente com ${volumeSourceEntity.name}.`
              : "Preencha os 6 meses; R$/kg, R$/un, descontos e variações calculam ao vivo."}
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
            className="glossy-pill glossy-pill-blue px-5 py-2.5 text-xs gap-1.5 min-h-[44px]"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? "Salvando..." : "Salvar Semestre"}</span>
          </button>
        </div>
      </div>

      {/* DESKTOP / TABLET (md+): Planilha Interativa 6 Meses + TOTAL + % vs Equivalente */}
      <div className="hidden md:block w-full overflow-x-auto custom-scrollbar">
        <table className="w-full text-xs border-collapse min-w-[920px]">
          <thead>
            <tr className="border-b-2 border-slate-200 text-slate-700 uppercase tracking-wider text-[11px] font-extrabold bg-slate-50">
              <th className="py-2.5 px-3 text-left sticky left-0 bg-slate-50 z-10 min-w-[190px]">
                Indicador / Conta
              </th>
              {drafts.map((d, idx) => (
                <th key={d.month} className="py-2.5 px-2 text-right min-w-[110px]">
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
                </th>
              ))}
              <th className="py-2.5 px-3 text-right bg-sky-50/70 text-sky-950 min-w-[125px]">
                TOTAL {semester}º/{String(year).slice(-2)}
              </th>
              <th className="py-2.5 px-3 text-center bg-slate-100 min-w-[100px]">
                vs {semester}º/{String(equivalentYear).slice(-2)}
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200">
            {/* Volume (kg) */}
            <tr>
              <td className="py-2 px-3 font-extrabold text-slate-900 sticky left-0 bg-white">
                {hasLinkedVolume ? "Volume Herdado (kg)" : "Volume Produzido/Proj. (kg)"}
              </td>
              {drafts.map((d, i) => (
                <td key={d.month} className="py-1.5 px-1.5 text-right">
                  {hasLinkedVolume ? (
                    <span className="font-semibold text-slate-600 px-2">
                      {formatWeightKg(computedMonths[i]?.volumeKg ?? 0)}
                    </span>
                  ) : (
                    <input
                      type="text"
                      inputMode="decimal"
                      value={d.volume_kg}
                      onChange={(e) => onDraftChange(d.month, "volume_kg", e.target.value)}
                      className="w-full text-right text-xs px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-950 font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  )}
                </td>
              ))}
              <td className="py-2 px-3 text-right font-black bg-sky-50/40 text-slate-950">
                {formatWeightKg(currSummary.volumeKg)}
              </td>
              <td className="py-2 px-3 text-center bg-slate-50 font-black">
                {formatDeltaPct(deltaVolume.delta)}
              </td>
            </tr>

            {/* Gastos Total */}
            <tr>
              <td className="py-2 px-3 font-extrabold text-slate-900 sticky left-0 bg-white">
                Gastos Total (R$)
              </td>
              {drafts.map((d) => (
                <td key={d.month} className="py-1.5 px-1.5">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={d.total_expense}
                    onChange={(e) => onDraftChange(d.month, "total_expense", e.target.value)}
                    className="w-full text-right text-xs px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-950 font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </td>
              ))}
              <td className="py-2 px-3 text-right font-black bg-sky-50/40 text-slate-950">
                {formatCurrency(currSummary.totalExpense)}
              </td>
              <td className="py-2 px-3 text-center bg-slate-50 font-black">
                {formatDeltaPct(deltaExpense.delta)}
              </td>
            </tr>

            {/* R$/KG calculado */}
            <tr className="bg-slate-50/80">
              <td className="py-2 px-3 font-black text-sky-900 sticky left-0 bg-slate-50">
                R$/kg (Calculado)
              </td>
              {computedMonths.map((c) => (
                <td key={c.month} className="py-2 px-2 text-right font-extrabold text-slate-900">
                  {formatUnitCurrency(c.costPerKg, "kg")}
                </td>
              ))}
              <td className="py-2 px-3 text-right font-black bg-sky-100/70 text-sky-950">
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

            {/* Depreciação */}
            <tr>
              <td className="py-2 px-3 font-bold text-slate-700 sticky left-0 bg-white">
                Depreciação (R$)
              </td>
              {drafts.map((d) => (
                <td key={d.month} className="py-1.5 px-1.5">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={d.depreciation_expense}
                    onChange={(e) => onDraftChange(d.month, "depreciation_expense", e.target.value)}
                    className="w-full text-right text-xs px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500"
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
                    <td key={d.month} className="py-1.5 px-1.5">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={d.rent_expense}
                        onChange={(e) => onDraftChange(d.month, "rent_expense", e.target.value)}
                        className="w-full text-right text-xs px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500"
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
                    <td key={d.month} className="py-1.5 px-1.5">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={d.units_produced}
                        onChange={(e) => onDraftChange(d.month, "units_produced", e.target.value)}
                        className="w-full text-right text-xs px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-950 font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500"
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
                    <td key={c.month} className="py-2 px-2 text-right font-extrabold text-slate-900">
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
                    <td key={d.month} className="py-1.5 px-1.5">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={d.industrialization_cost}
                        onChange={(e) => onDraftChange(d.month, "industrialization_cost", e.target.value)}
                        className="w-full text-right text-xs px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500"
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
                    <td key={d.month} className="py-1.5 px-1.5">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={d.investment_expense}
                        onChange={(e) => onDraftChange(d.month, "investment_expense", e.target.value)}
                        className="w-full text-right text-xs px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900 font-medium"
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
                    <td key={d.month} className="py-1.5 px-1.5">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={d.improvement_expense}
                        onChange={(e) => onDraftChange(d.month, "improvement_expense", e.target.value)}
                        className="w-full text-right text-xs px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900 font-medium"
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
          {drafts.map((d) => (
            <button
              key={d.month}
              type="button"
              onClick={() => setActiveMobileMonth(d.month)}
              className={cn(
                "glossy-pill py-2 px-2 text-xs min-h-[44px]",
                activeMobileMonth === d.month ? "glossy-pill-blue" : "glossy-pill-white"
              )}
            >
              {getMonthShort(d.month)}
            </button>
          ))}
        </div>

        {activeDraft && activeComputed && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <span className="font-heading font-black text-sm text-slate-950">
                {getMonthName(activeDraft.month)} de {year}
              </span>
              <span className="text-xs font-black text-sky-800 bg-sky-50 border border-sky-200 px-2.5 py-0.5 rounded-full">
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
                  className="w-full text-base px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-950 font-semibold min-h-[44px]"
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
                className="w-full text-base px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-950 font-semibold min-h-[44px]"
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
                className="w-full text-base px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-950 font-semibold min-h-[44px]"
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
                  className="w-full text-base px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-950 font-semibold min-h-[44px]"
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
                  className="w-full text-base px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-950 font-semibold min-h-[44px]"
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
                  className="w-full text-base px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-950 font-semibold min-h-[44px]"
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
