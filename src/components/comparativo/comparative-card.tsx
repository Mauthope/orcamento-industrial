"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Building2, Check, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import {
  ComparativeCardRecord,
  ComparativeCardUpsertInput,
  JustificationRowItem,
  JustificationRowUnit,
} from "@/types/comparative-cards";
import { computeJustificationCardTotal } from "@/lib/budget/comparative-cards";
import { parsePtBrClipboardNumber } from "@/lib/budget/executive-cards";
import { formatCurrency } from "@/lib/formatters";
import { cn } from "@/lib/utils";

interface ComparativeCardProps {
  card: ComparativeCardRecord;
  editable?: boolean;
  onSaveCard: (payload: ComparativeCardUpsertInput) => Promise<void>;
}

interface DraftRow {
  id: string;
  label: string;
  unit: JustificationRowUnit;
  rawValue: string;
  justification: string;
}

function createEmptyRow(id: string): DraftRow {
  return {
    id,
    label: "",
    unit: "currency",
    rawValue: "",
    justification: "",
  };
}

function formatEditableValue(value: number, unit: JustificationRowUnit): string {
  if (!Number.isFinite(value) || value === 0) return "";
  if (unit === "quantity") {
    return Number.isInteger(value)
      ? new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 }).format(value)
      : new Intl.NumberFormat("pt-BR", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }).format(value);
  }
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function formatDisplayValue(value: number, unit: JustificationRowUnit): string {
  if (!Number.isFinite(value) || value === 0) return "-";
  if (unit === "quantity") {
    return Number.isInteger(value)
      ? new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 }).format(value)
      : new Intl.NumberFormat("pt-BR", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }).format(value);
  }
  return formatCurrency(value, 2);
}

function toDraftRows(rows: JustificationRowItem[]): DraftRow[] {
  return rows.map((r) => ({
    id: r.id,
    label: r.label,
    unit: r.unit,
    rawValue: formatEditableValue(r.value, r.unit),
    justification: r.justification,
  }));
}

function parseNonNegative(raw: string): number {
  const parsed = parsePtBrClipboardNumber(raw);
  return parsed !== null && parsed > 0 ? parsed : 0;
}

function AutoResizeTextarea({
  value,
  onChange,
  placeholder,
  ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
}) {
  const ref = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.max(40, el.scrollHeight)}px`;
  }, [value]);

  return (
    <textarea
      ref={ref}
      rows={1}
      maxLength={1000}
      aria-label={ariaLabel}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="glass-input w-full min-h-[40px] px-3 py-2 rounded-xl text-[#081940] text-xs sm:text-sm leading-relaxed resize-none overflow-hidden"
    />
  );
}

export function ComparativeCard({
  card,
  editable = true,
  onSaveCard,
}: ComparativeCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [draftRows, setDraftRows] = useState<DraftRow[]>(() =>
    toDraftRows(card.custom_rows)
  );
  const pendingFocusRowIdRef = useRef<string | null>(null);
  const labelInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    const targetId = pendingFocusRowIdRef.current;
    if (!targetId) return;
    const input = labelInputRefs.current[targetId];
    if (input) {
      pendingFocusRowIdRef.current = null;
      input.focus();
    }
  }, [draftRows.length, isEditing]);

  const savedRows = card.custom_rows;

  const parsedDraftItems: JustificationRowItem[] = useMemo(
    () =>
      draftRows.map((row) => ({
        id: row.id,
        label: row.label,
        unit: row.unit,
        value: parseNonNegative(row.rawValue),
        justification: row.justification,
      })),
    [draftRows]
  );

  const activeRowsForTotal = isEditing ? parsedDraftItems : savedRows;
  const currencyRowCount = activeRowsForTotal.filter((r) => r.unit === "currency").length;
  const totalCurrency = useMemo(
    () => computeJustificationCardTotal(activeRowsForTotal),
    [activeRowsForTotal]
  );

  const startEdit = () => {
    if (!editable) return;
    setDraftRows(
      card.custom_rows.length > 0
        ? toDraftRows(card.custom_rows)
        : [createEmptyRow(`row-${Date.now()}`)]
    );
    setErrorMsg(null);
    setIsEditing(true);
  };

  const handleAddRow = () => {
    if (!editable) return;
    const newId = `row-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    pendingFocusRowIdRef.current = newId;
    if (!isEditing) {
      const existing = toDraftRows(card.custom_rows);
      setDraftRows([...existing, createEmptyRow(newId)]);
      setErrorMsg(null);
      setIsEditing(true);
    } else {
      setDraftRows((prev) => [...prev, createEmptyRow(newId)]);
    }
  };

  const handleRemoveRow = (id: string) => {
    setDraftRows((prev) => prev.filter((r) => r.id !== id));
  };

  const updateDraftRow = (id: string, patch: Partial<DraftRow>) => {
    setDraftRows((prev) =>
      prev.map((row) => (row.id === id ? { ...row, ...patch } : row))
    );
  };

  const cancelEdit = () => {
    setIsEditing(false);
    setErrorMsg(null);
    pendingFocusRowIdRef.current = null;
  };

  const handleSave = async () => {
    setSaving(true);
    setErrorMsg(null);
    try {
      const cleanedRows = parsedDraftItems
        .map((r) => ({
          ...r,
          label: r.label.trim(),
          justification: r.justification.trim(),
        }))
        .filter((r) => r.label.length > 0 || r.value > 0 || r.justification.length > 0);

      await onSaveCard({
        id: card.id,
        group_key: card.group_key,
        slug: card.slug,
        name: card.name,
        custom_rows: cleanedRows,
        sort_order: card.sort_order,
        is_active: card.is_active,
      });
      setIsEditing(false);
      pendingFocusRowIdRef.current = null;
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Não foi possível salvar os dados."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <article className="glass-panel glass-panel-hover overflow-hidden transition-all relative">
      <div
        aria-hidden="true"
        style={{ background: "rgba(0, 210, 255, 0.14)" }}
        className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full blur-[54px]"
      />

      <header className="relative z-10 px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 border-b bg-white/35 text-[#081940] border-[#0B1B3F]/[0.07]">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-[#0F2B7B] via-[#2563EB] to-[#00D2FF] flex items-center justify-center text-white shadow-[0_8px_18px_-6px_rgba(15,43,123,0.45)] ring-2 ring-white/80 shrink-0">
            <Building2 className="w-4 h-4" />
          </div>
          <h3 className="font-heading font-extrabold text-base sm:text-lg tracking-tight truncate text-[#081940]">
            {card.name}
          </h3>
          {savedRows.length > 0 && !isEditing && (
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-blue-600/10 text-[#1D4ED8] border border-blue-500/20 shrink-0">
              {savedRows.length} {savedRows.length === 1 ? "linha" : "linhas"}
            </span>
          )}
        </div>

        {editable && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleAddRow}
              disabled={saving}
              className="glossy-pill glossy-pill-blue px-3 py-1.5 text-xs gap-1 min-h-[36px]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Linha</span>
            </button>

            {isEditing ? (
              <>
                <button
                  type="button"
                  onClick={cancelEdit}
                  disabled={saving}
                  className="glossy-pill glossy-pill-white px-3 py-1.5 text-xs gap-1 min-h-[36px]"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Cancelar</span>
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving}
                  className="glossy-pill glossy-pill-emerald px-3.5 py-1.5 text-xs gap-1 min-h-[36px]"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  <span>Salvar</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={startEdit}
                className="glossy-pill glossy-pill-white px-3 py-1.5 text-xs gap-1.5 min-h-[36px] text-slate-900"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Editar</span>
              </button>
            )}
          </div>
        )}
      </header>

      {errorMsg && (
        <div className="px-4 py-2 bg-rose-50 border-b border-rose-200 text-xs font-bold text-rose-900">
          {errorMsg}
        </div>
      )}

      {!isEditing && savedRows.length === 0 ? (
        <div className="relative z-10 px-4 sm:px-6 py-8 text-center bg-white/35">
          <p className="text-sm font-semibold text-[#4B5D82]">
            Nenhuma conta ou indicador adicionado ainda neste quadro.
          </p>
          {editable && (
            <button
              type="button"
              onClick={handleAddRow}
              className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-extrabold bg-white/85 text-[#0F2B7B] border border-blue-300/65 hover:bg-white shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Adicionar primeira linha</span>
            </button>
          )}
        </div>
      ) : (
        <div className="relative z-10 bg-white/40 overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-[#0B1B3F]/[0.08] bg-white/55 text-[10.5px] uppercase tracking-[0.11em] font-extrabold text-[#52658B]">
                <th className="sticky left-0 z-20 bg-[#F2F7FE] text-left px-3 sm:px-4 py-2.5 w-[28%] sm:w-[250px] border-r border-[#0B1B3F]/[0.08] shadow-[2px_0_6px_-2px_rgba(10,29,78,0.08)]">
                  Conta / Indicador
                </th>
                <th className="text-right px-2.5 sm:px-3 py-2.5 w-[26%] sm:w-[200px] border-r border-[#0B1B3F]/[0.08]">
                  Valor (R$ / Qtd)
                </th>
                <th className="text-left px-3 sm:px-4 py-2.5">Justificativa / Observação</th>
                {isEditing && <th className="w-[44px] px-1.5 py-2.5" aria-label="Ações" />}
              </tr>
            </thead>

            <tbody className="divide-y divide-[#0B1B3F]/[0.07]">
              {isEditing
                ? draftRows.map((row) => (
                    <tr key={row.id} className="bg-white/45 align-top">
                      <td className="sticky left-0 z-10 bg-[#F7FAFF] px-3 py-2 border-r border-[#0B1B3F]/[0.08] shadow-[2px_0_6px_-2px_rgba(10,29,78,0.06)]">
                        <input
                          ref={(el) => {
                            labelInputRefs.current[row.id] = el;
                          }}
                          type="text"
                          maxLength={160}
                          aria-label="Conta ou Indicador"
                          value={row.label}
                          onChange={(e) =>
                            updateDraftRow(row.id, { label: e.target.value })
                          }
                          placeholder="Ex: Energia, Lean, Mão de Obra..."
                          className="glass-input w-full px-2.5 py-2 rounded-xl text-[#081940] font-bold text-xs sm:text-sm"
                        />
                      </td>

                      <td className="px-3 py-2 border-r border-[#0B1B3F]/[0.08]">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              updateDraftRow(row.id, {
                                unit: row.unit === "currency" ? "quantity" : "currency",
                              })
                            }
                            title={
                              row.unit === "currency"
                                ? "Soma no TOTAL (clique para mudar para Qtd)"
                                : "Quantidade (não soma no TOTAL em R$; clique para mudar para R$)"
                            }
                            className={cn(
                              "px-2 py-1.5 rounded-lg text-[11px] font-extrabold border shrink-0 cursor-pointer transition-colors",
                              row.unit === "currency"
                                ? "bg-blue-600/10 text-[#0F2B7B] border-blue-400/50"
                                : "bg-amber-500/15 text-amber-900 border-amber-400/50"
                            )}
                          >
                            {row.unit === "currency" ? "R$" : "Qtd"}
                          </button>

                          <input
                            type="text"
                            inputMode="decimal"
                            aria-label="Valor"
                            value={row.rawValue}
                            onChange={(e) =>
                              updateDraftRow(row.id, { rawValue: e.target.value })
                            }
                            placeholder={row.unit === "currency" ? "0,00" : "0"}
                            className="glass-input w-full text-right px-2.5 py-2 rounded-xl text-[#081940] font-mono text-xs sm:text-sm"
                          />
                        </div>
                      </td>

                      <td className="px-3 py-2">
                        <AutoResizeTextarea
                          ariaLabel="Justificativa"
                          value={row.justification}
                          onChange={(val) =>
                            updateDraftRow(row.id, { justification: val })
                          }
                          placeholder="Descreva a justificativa ou observação..."
                        />
                      </td>

                      <td className="px-2 py-2 text-center align-middle">
                        <button
                          type="button"
                          onClick={() => handleRemoveRow(row.id)}
                          title="Remover linha"
                          className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                : savedRows.map((row) => (
                    <tr key={row.id} className="bg-white/40 hover:bg-white/65 transition-colors align-top">
                      <td className="sticky left-0 z-10 bg-[#F7FAFF] px-4 py-3 border-r border-[#0B1B3F]/[0.08] shadow-[2px_0_6px_-2px_rgba(10,29,78,0.06)] font-extrabold text-[#081940] text-xs sm:text-sm uppercase">
                        {row.label || "-"}
                      </td>
                      <td className="px-4 py-3 text-right border-r border-[#0B1B3F]/[0.08] font-mono font-bold text-[#0B1B3F] text-xs sm:text-sm tabular-nums whitespace-nowrap">
                        {formatDisplayValue(row.value, row.unit)}
                      </td>
                      <td className="px-4 py-3 text-left text-xs sm:text-sm text-[#1D325E] whitespace-pre-wrap break-words leading-relaxed">
                        {row.justification || (
                          <span className="text-slate-400 italic">-</span>
                        )}
                      </td>
                    </tr>
                  ))}

              {isEditing && (
                <tr className="bg-white/35">
                  <td colSpan={4} className="px-3 py-2">
                    <button
                      type="button"
                      onClick={handleAddRow}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold text-[#0F2B7B] bg-white/85 border border-blue-300/60 hover:bg-white transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Adicionar linha</span>
                    </button>
                  </td>
                </tr>
              )}
            </tbody>

            <tfoot>
              <tr className="border-t-2 border-[#0B1B3F]/15 bg-gradient-to-r from-[#2563EB]/[0.08] via-[#00D2FF]/[0.06] to-white/50 font-extrabold text-[#081940]">
                <td className="sticky left-0 z-10 bg-[#EBF3FE] px-4 py-3 border-r border-[#0B1B3F]/10 shadow-[2px_0_6px_-2px_rgba(10,29,78,0.08)] text-xs sm:text-sm uppercase">
                  TOTAL
                </td>
                <td className="px-4 py-3 text-right border-r border-[#0B1B3F]/10 font-mono text-xs sm:text-sm tabular-nums whitespace-nowrap">
                  {currencyRowCount > 0 ? formatCurrency(totalCurrency, 2) : "-"}
                </td>
                <td
                  colSpan={isEditing ? 2 : 1}
                  className="px-4 py-3 text-[11px] font-semibold text-[#52658B]"
                >
                  {currencyRowCount > 0
                    ? "Soma automática das linhas em R$"
                    : ""}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </article>
  );
}
