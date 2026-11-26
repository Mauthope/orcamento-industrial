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
      className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-950 text-xs sm:text-sm leading-relaxed resize-none overflow-hidden focus:outline-none focus:ring-2 focus:ring-sky-500"
    />
  );
}

export function ComparativeCard({ card, onSaveCard }: ComparativeCardProps) {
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
    setDraftRows(
      card.custom_rows.length > 0
        ? toDraftRows(card.custom_rows)
        : [createEmptyRow(`row-${Date.now()}`)]
    );
    setErrorMsg(null);
    setIsEditing(true);
  };

  const handleAddRow = () => {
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
    <article className="chrome-card overflow-hidden transition-all border border-slate-200/90 shadow-sm hover:shadow-md">
      <header className="px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 border-b bg-gradient-to-r from-slate-50 via-white to-sky-50/70 text-slate-950 border-slate-200">
        <div className="flex items-center gap-2.5 min-w-0">
          <Building2 className="w-4 h-4 text-sky-700 shrink-0" />
          <h3 className="font-heading font-black text-base sm:text-lg tracking-tight truncate">
            {card.name}
          </h3>
          {savedRows.length > 0 && !isEditing && (
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 shrink-0">
              {savedRows.length} {savedRows.length === 1 ? "linha" : "linhas"}
            </span>
          )}
        </div>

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
      </header>

      {errorMsg && (
        <div className="px-4 py-2 bg-rose-50 border-b border-rose-200 text-xs font-bold text-rose-900">
          {errorMsg}
        </div>
      )}

      {!isEditing && savedRows.length === 0 ? (
        <div className="px-4 sm:px-6 py-8 text-center bg-white">
          <p className="text-sm font-semibold text-slate-600">
            Nenhuma conta ou indicador adicionado ainda neste quadro.
          </p>
          <button
            type="button"
            onClick={handleAddRow}
            className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-black bg-sky-50 text-sky-900 border border-sky-200 hover:bg-sky-100 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Adicionar primeira linha</span>
          </button>
        </div>
      ) : (
        <div className="bg-white overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-100 text-[11px] uppercase tracking-wider font-black text-slate-800">
                <th className="sticky left-0 z-20 bg-slate-100 text-left px-3 sm:px-4 py-2.5 w-[28%] sm:w-[250px] border-r border-slate-200 shadow-[2px_0_6px_-2px_rgba(15,23,42,0.12)]">
                  Conta / Indicador
                </th>
                <th className="text-right px-2.5 sm:px-3 py-2.5 w-[26%] sm:w-[200px] border-r border-slate-200">
                  Valor (R$ / Qtd)
                </th>
                <th className="text-left px-3 sm:px-4 py-2.5">Justificativa / Observação</th>
                {isEditing && <th className="w-[44px] px-1.5 py-2.5" aria-label="Ações" />}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-200/80">
              {isEditing
                ? draftRows.map((row) => (
                    <tr key={row.id} className="bg-white align-top">
                      <td className="sticky left-0 z-10 bg-white px-3 py-2 border-r border-slate-200 shadow-[2px_0_6px_-2px_rgba(15,23,42,0.08)]">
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
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-950 font-bold text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                        />
                      </td>

                      <td className="px-3 py-2 border-r border-slate-200">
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
                              "px-2 py-1.5 rounded-md text-[11px] font-black border shrink-0 cursor-pointer transition-colors",
                              row.unit === "currency"
                                ? "bg-sky-50 text-sky-900 border-sky-300"
                                : "bg-amber-50 text-amber-900 border-amber-300"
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
                            className="w-full text-right px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-950 font-mono text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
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
                    <tr key={row.id} className="bg-white align-top">
                      <td className="sticky left-0 z-10 bg-white px-4 py-3 border-r border-slate-200 shadow-[2px_0_6px_-2px_rgba(15,23,42,0.08)] font-black text-slate-900 text-xs sm:text-sm uppercase">
                        {row.label || "-"}
                      </td>
                      <td className="px-4 py-3 text-right border-r border-slate-200 font-mono font-semibold text-slate-900 text-xs sm:text-sm tabular-nums whitespace-nowrap">
                        {formatDisplayValue(row.value, row.unit)}
                      </td>
                      <td className="px-4 py-3 text-left text-xs sm:text-sm text-slate-800 whitespace-pre-wrap break-words leading-relaxed">
                        {row.justification || (
                          <span className="text-slate-400 italic">-</span>
                        )}
                      </td>
                    </tr>
                  ))}

              {isEditing && (
                <tr className="bg-slate-50/60">
                  <td colSpan={4} className="px-3 py-2">
                    <button
                      type="button"
                      onClick={handleAddRow}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black text-sky-800 bg-sky-50 border border-sky-200 hover:bg-sky-100 transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Adicionar linha</span>
                    </button>
                  </td>
                </tr>
              )}
            </tbody>

            <tfoot>
              <tr className="border-t-2 border-slate-300 bg-slate-100 font-black text-slate-950">
                <td className="sticky left-0 z-10 bg-slate-100 px-4 py-3 border-r border-slate-200 shadow-[2px_0_6px_-2px_rgba(15,23,42,0.08)] text-xs sm:text-sm uppercase">
                  TOTAL
                </td>
                <td className="px-4 py-3 text-right border-r border-slate-200 font-mono text-xs sm:text-sm tabular-nums whitespace-nowrap">
                  {currencyRowCount > 0 ? formatCurrency(totalCurrency, 2) : "-"}
                </td>
                <td
                  colSpan={isEditing ? 2 : 1}
                  className="px-4 py-3 text-[11px] font-semibold text-slate-500"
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
