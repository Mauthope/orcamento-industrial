"use client";

import React, { useMemo, useState } from "react";
import { Building2, Check, Layers, Loader2, Pencil, X } from "lucide-react";
import {
  COMPARATIVE_LINE_DEFINITIONS,
  ComparativeCardRecord,
  ComparativeCardUpsertInput,
  ComparativeEditableRowKey,
  ComparativeJustifications,
  ComparativeRowKey,
} from "@/types/comparative-cards";
import { computeComparativeCard } from "@/lib/budget/comparative-cards";
import { parsePtBrClipboardNumber } from "@/lib/budget/executive-cards";
import { formatCurrency, formatTons, formatWeightKg } from "@/lib/formatters";
import { cn } from "@/lib/utils";

interface ComparativeCardProps {
  card: ComparativeCardRecord;
  showTons: boolean;
  isHero?: boolean;
  editable?: boolean;
  onSaveCard?: (payload: ComparativeCardUpsertInput) => Promise<void>;
}

type DraftRowValues = Record<
  ComparativeEditableRowKey,
  { v2026: string; v2027: string }
>;

function formatEditableNumber(val: number, decimals: number): string {
  if (!Number.isFinite(val) || val === 0) return "";
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(val);
}

function buildInitialDraft(card: ComparativeCardRecord): DraftRowValues {
  return {
    toneladas: {
      v2026: formatEditableNumber(card.toneladas_2026, 0),
      v2027: formatEditableNumber(card.toneladas_2027, 0),
    },
    beneficio: {
      v2026: formatEditableNumber(card.beneficio_2026, 2),
      v2027: formatEditableNumber(card.beneficio_2027, 2),
    },
    energia: {
      v2026: formatEditableNumber(card.energia_2026, 2),
      v2027: formatEditableNumber(card.energia_2027, 2),
    },
    manutencao: {
      v2026: formatEditableNumber(card.manutencao_2026, 2),
      v2027: formatEditableNumber(card.manutencao_2027, 2),
    },
    materiais: {
      v2026: formatEditableNumber(card.materiais_2026, 2),
      v2027: formatEditableNumber(card.materiais_2027, 2),
    },
    salarios: {
      v2026: formatEditableNumber(card.salarios_2026, 2),
      v2027: formatEditableNumber(card.salarios_2027, 2),
    },
    depreciacao: {
      v2026: formatEditableNumber(card.depreciacao_2026, 2),
      v2027: formatEditableNumber(card.depreciacao_2027, 2),
    },
  };
}

function parseNonNegative(raw: string): number {
  const n = parsePtBrClipboardNumber(raw);
  return n !== null && n > 0 ? n : 0;
}

function formatCellValue(
  val: number | null,
  kind: "kg" | "currency" | "rate",
  showTons: boolean
): string {
  if (val === null || !Number.isFinite(val) || val === 0) return "-";
  if (kind === "kg") {
    return showTons ? formatTons(val) : formatWeightKg(val);
  }
  if (kind === "currency") {
    return formatCurrency(val, 2);
  }
  const digits = Math.abs(val) > 0 && Math.abs(val) < 0.01 ? 4 : 2;
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(val);
}

function formatSignedDiff(
  diff: number | null,
  v2026: number | null,
  v2027: number | null,
  kind: "kg" | "currency" | "rate",
  showTons: boolean
): string {
  if (diff === null || !Number.isFinite(diff)) return "-";
  const empty2026 = v2026 === null || v2026 === 0;
  const empty2027 = v2027 === null || v2027 === 0;
  if (empty2026 && empty2027) return "-";

  const threshold = kind === "rate" ? 0.0005 : kind === "kg" ? 0.5 : 0.005;
  if (Math.abs(diff) < threshold) {
    if (kind === "currency") return "R$ 0,00";
    if (kind === "rate") return "0,00";
    return "0";
  }

  const sign = diff > 0 ? "+" : "-";
  const abs = Math.abs(diff);
  if (kind === "kg") {
    return `${sign}${showTons ? formatTons(abs) : formatWeightKg(abs)}`;
  }
  if (kind === "currency") {
    return `${sign}${formatCurrency(abs, 2)}`;
  }
  const formatted = new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(abs);
  return `${sign}${formatted}`;
}

function formatPct(pct: number | null): string {
  if (pct === null || !Number.isFinite(pct)) return "-";
  const val = pct * 100;
  const sign = val > 0 ? "+" : "";
  return `${sign}${val.toFixed(2).replace(".", ",")}%`;
}

export function ComparativeCard({
  card,
  showTons,
  isHero = false,
  editable = true,
  onSaveCard,
}: ComparativeCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [draftValues, setDraftValues] = useState<DraftRowValues>(() =>
    buildInitialDraft(card)
  );
  const [draftJustifications, setDraftJustifications] = useState<ComparativeJustifications>(
    () => ({ ...card.justifications })
  );

  const previewCard: ComparativeCardRecord = useMemo(() => {
    if (!isEditing) return card;
    return {
      ...card,
      toneladas_2026: parseNonNegative(draftValues.toneladas.v2026),
      toneladas_2027: parseNonNegative(draftValues.toneladas.v2027),
      beneficio_2026: parseNonNegative(draftValues.beneficio.v2026),
      beneficio_2027: parseNonNegative(draftValues.beneficio.v2027),
      energia_2026: parseNonNegative(draftValues.energia.v2026),
      energia_2027: parseNonNegative(draftValues.energia.v2027),
      manutencao_2026: parseNonNegative(draftValues.manutencao.v2026),
      manutencao_2027: parseNonNegative(draftValues.manutencao.v2027),
      materiais_2026: parseNonNegative(draftValues.materiais.v2026),
      materiais_2027: parseNonNegative(draftValues.materiais.v2027),
      salarios_2026: parseNonNegative(draftValues.salarios.v2026),
      salarios_2027: parseNonNegative(draftValues.salarios.v2027),
      depreciacao_2026: parseNonNegative(draftValues.depreciacao.v2026),
      depreciacao_2027: parseNonNegative(draftValues.depreciacao.v2027),
      justifications: draftJustifications,
    };
  }, [isEditing, card, draftValues, draftJustifications]);

  const computed = useMemo(() => computeComparativeCard(previewCard), [previewCard]);

  const startEdit = () => {
    setDraftValues(buildInitialDraft(card));
    setDraftJustifications({ ...card.justifications });
    setErrorMsg(null);
    setIsEditing(true);
  };

  const cancelEdit = () => {
    setIsEditing(false);
    setErrorMsg(null);
  };

  const handleSave = async () => {
    if (!onSaveCard) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await onSaveCard({
        id: card.id,
        group_key: card.group_key,
        slug: card.slug,
        name: card.name,
        toneladas_2026: parseNonNegative(draftValues.toneladas.v2026),
        toneladas_2027: parseNonNegative(draftValues.toneladas.v2027),
        beneficio_2026: parseNonNegative(draftValues.beneficio.v2026),
        beneficio_2027: parseNonNegative(draftValues.beneficio.v2027),
        energia_2026: parseNonNegative(draftValues.energia.v2026),
        energia_2027: parseNonNegative(draftValues.energia.v2027),
        manutencao_2026: parseNonNegative(draftValues.manutencao.v2026),
        manutencao_2027: parseNonNegative(draftValues.manutencao.v2027),
        materiais_2026: parseNonNegative(draftValues.materiais.v2026),
        materiais_2027: parseNonNegative(draftValues.materiais.v2027),
        salarios_2026: parseNonNegative(draftValues.salarios.v2026),
        salarios_2027: parseNonNegative(draftValues.salarios.v2027),
        depreciacao_2026: parseNonNegative(draftValues.depreciacao.v2026),
        depreciacao_2027: parseNonNegative(draftValues.depreciacao.v2027),
        justifications: draftJustifications,
        sort_order: card.sort_order,
        is_active: card.is_active,
      });
      setIsEditing(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Não foi possível salvar os dados."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleValueChange = (
    rowKey: ComparativeEditableRowKey,
    yearKey: "v2026" | "v2027",
    value: string
  ) => {
    setDraftValues((prev) => ({
      ...prev,
      [rowKey]: {
        ...prev[rowKey],
        [yearKey]: value,
      },
    }));
  };

  const handleJustificationChange = (rowKey: ComparativeRowKey, value: string) => {
    setDraftJustifications((prev) => ({
      ...prev,
      [rowKey]: value,
    }));
  };

  return (
    <article
      className={cn(
        "chrome-card overflow-hidden transition-all border",
        isHero
          ? "border-slate-300 shadow-lg ring-1 ring-sky-200"
          : "border-slate-200/90 shadow-sm hover:shadow-md"
      )}
    >
      <header
        className={cn(
          "px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 border-b",
          isHero
            ? "bg-gradient-to-r from-slate-900 via-slate-800 to-sky-900 text-white border-slate-700"
            : "bg-gradient-to-r from-slate-50 via-white to-sky-50/70 text-slate-950 border-slate-200"
        )}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {isHero ? (
            <Layers className="w-5 h-5 text-sky-300 shrink-0" />
          ) : (
            <Building2 className="w-4 h-4 text-sky-700 shrink-0" />
          )}
          <h3 className="font-heading font-black text-base sm:text-lg tracking-tight truncate">
            {card.name}
          </h3>
          {!editable && (
            <span
              className={cn(
                "text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full border shrink-0",
                isHero
                  ? "bg-sky-500/20 text-sky-100 border-sky-400/40"
                  : "bg-sky-100 text-sky-900 border-sky-300"
              )}
            >
              Soma Automática
            </span>
          )}
        </div>

        {editable && onSaveCard && (
          <div className="flex items-center gap-2 shrink-0">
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

      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse min-w-[820px]">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-100 text-[11px] uppercase tracking-wider font-black text-slate-800">
              <th className="sticky left-0 z-20 bg-slate-100 text-left px-4 py-2.5 min-w-[235px] sm:min-w-[290px] border-r border-slate-200 shadow-[2px_0_6px_-2px_rgba(15,23,42,0.12)]">
                Conta / Indicador
              </th>
              <th className="text-right px-3 py-2.5 min-w-[130px] bg-amber-100/70 text-slate-950">
                2026
              </th>
              <th className="text-right px-3 py-2.5 min-w-[130px] bg-emerald-100/60 text-slate-950">
                2027
              </th>
              <th className="text-right px-3 py-2.5 min-w-[130px] bg-sky-100/70 text-slate-950">
                Diferença
              </th>
              <th className="text-right px-3 py-2.5 min-w-[96px]">%</th>
              <th className="text-left px-4 py-2.5 min-w-[230px]">Justificativa</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200/80">
            {computed.rows.map((row) => {
              const def = COMPARATIVE_LINE_DEFINITIONS.find((d) => d.key === row.key);
              const isTotal = row.key === "total";
              const isRate = row.key === "custo_kg";
              const isEditableRow = Boolean(def?.editable && isEditing && editable);

              const stickyRowBg = isTotal
                ? "bg-slate-100"
                : isRate
                  ? "bg-sky-50"
                  : "bg-white";

              const rowBg = isTotal
                ? "bg-slate-100/90 font-black text-slate-950"
                : isRate
                  ? "bg-sky-50/90 font-black text-slate-950"
                  : "bg-white text-slate-900";

              const sentimentTone =
                row.sentiment === "positive"
                  ? "bg-emerald-50 text-emerald-950 border-emerald-300"
                  : row.sentiment === "negative"
                    ? "bg-rose-50 text-rose-950 border-rose-300"
                    : "bg-slate-100 text-slate-800 border-slate-300";

              return (
                <tr key={row.key} className={rowBg}>
                  <td
                    className={cn(
                      "sticky left-0 z-10 px-4 py-2.5 border-r border-slate-200 shadow-[2px_0_6px_-2px_rgba(15,23,42,0.08)] text-xs sm:text-[13px]",
                      isTotal || isRate ? "font-black" : "font-bold",
                      stickyRowBg
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="leading-snug">{row.label}</span>
                      {row.key === "toneladas" && (
                        <span className="text-[10px] font-bold uppercase text-slate-500 shrink-0">
                          {showTons ? "t" : "kg"}
                        </span>
                      )}
                    </div>
                  </td>

                  <td className="px-3 py-2 text-right font-mono text-xs sm:text-[13px] tabular-nums">
                    {isEditableRow && def?.editable ? (
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label={`${row.label} 2026`}
                        value={draftValues[def.key as ComparativeEditableRowKey].v2026}
                        onChange={(e) =>
                          handleValueChange(
                            def.key as ComparativeEditableRowKey,
                            "v2026",
                            e.target.value
                          )
                        }
                        placeholder={def.kind === "kg" ? "0" : "0,00"}
                        className="w-full text-right px-2 py-1.5 rounded-md border border-slate-300 bg-white text-slate-950 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    ) : (
                      <span>{formatCellValue(row.v2026, row.kind, showTons)}</span>
                    )}
                  </td>

                  <td className="px-3 py-2 text-right font-mono text-xs sm:text-[13px] tabular-nums">
                    {isEditableRow && def?.editable ? (
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label={`${row.label} 2027`}
                        value={draftValues[def.key as ComparativeEditableRowKey].v2027}
                        onChange={(e) =>
                          handleValueChange(
                            def.key as ComparativeEditableRowKey,
                            "v2027",
                            e.target.value
                          )
                        }
                        placeholder={def.kind === "kg" ? "0" : "0,00"}
                        className="w-full text-right px-2 py-1.5 rounded-md border border-slate-300 bg-white text-slate-950 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    ) : (
                      <span>{formatCellValue(row.v2027, row.kind, showTons)}</span>
                    )}
                  </td>

                  <td className="px-3 py-2 text-right font-mono text-xs sm:text-[13px] tabular-nums bg-sky-50/40">
                    {formatSignedDiff(
                      row.diff,
                      row.v2026,
                      row.v2027,
                      row.kind,
                      showTons
                    )}
                  </td>

                  <td className="px-3 py-2 text-right tabular-nums">
                    {row.pct === null ? (
                      <span className="text-slate-400 font-mono text-xs">-</span>
                    ) : (
                      <span
                        className={cn(
                          "inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-black border",
                          sentimentTone
                        )}
                      >
                        {formatPct(row.pct)}
                      </span>
                    )}
                  </td>

                  <td className="px-4 py-2 text-left text-xs">
                    {isEditing && editable ? (
                      <input
                        type="text"
                        maxLength={500}
                        aria-label={`Justificativa ${row.label}`}
                        value={draftJustifications[row.key] ?? ""}
                        onChange={(e) =>
                          handleJustificationChange(row.key, e.target.value)
                        }
                        placeholder="Escreva a justificativa..."
                        className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-slate-900 font-normal text-xs focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    ) : (
                      <span
                        className={cn(
                          "block whitespace-pre-wrap break-words",
                          row.justification
                            ? "text-slate-800 font-medium"
                            : "text-slate-400 italic"
                        )}
                      >
                        {row.justification
                          ? row.justification
                          : editable
                            ? "-"
                            : "Automático"}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </article>
  );
}
