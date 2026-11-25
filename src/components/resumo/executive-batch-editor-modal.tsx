"use client";

import React, { useMemo, useState } from "react";
import { Check, ClipboardPaste, Loader2, Plus, Save, Table2, X } from "lucide-react";
import {
  EXECUTIVE_GROUPS,
  ExecutiveCardScope,
  ExecutiveGroupKey,
  ExecutiveManualCardRecord,
  ExecutiveManualCardUpsertInput,
  ExecutiveMetricMode,
} from "@/types/executive-cards";
import {
  computeExecutiveCardMetrics,
  parseExcelTabBlock,
  parsePtBrClipboardNumber,
} from "@/lib/budget/executive-cards";
import { cn } from "@/lib/utils";

interface ExecutiveBatchEditorModalProps {
  open: boolean;
  cards: ExecutiveManualCardRecord[];
  activeGroup: ExecutiveGroupKey;
  onClose: () => void;
  onSaveBatch: (payloads: ExecutiveManualCardUpsertInput[]) => Promise<void>;
}

interface DraftRow {
  key: string;
  id?: string;
  slug?: string;
  group_key: ExecutiveGroupKey;
  card_scope: ExecutiveCardScope;
  name: string;
  metric_mode: ExecutiveMetricMode;
  budget_2027: string;
  budget_2026: string;
  depreciation_2027: string;
  depreciation_2026: string;
  metric_2027: string; // volume_kg OU employee_cost conforme metric_mode
  metric_2026: string;
  badge_2027: string;
  badge_2026: string;
  notes: string;
  sort_order: number;
  dirty: boolean;
}

type NumericFieldKey =
  | "budget_2027"
  | "budget_2026"
  | "depreciation_2027"
  | "depreciation_2026"
  | "metric_2027"
  | "metric_2026";

const NUMERIC_COLUMNS: NumericFieldKey[] = [
  "budget_2027",
  "budget_2026",
  "depreciation_2027",
  "depreciation_2026",
  "metric_2027",
  "metric_2026",
];

function fmtInput(val: number): string {
  if (!Number.isFinite(val) || val === 0) return "";
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val);
}

function toDraftRows(cards: ExecutiveManualCardRecord[]): DraftRow[] {
  return cards.map((c) => ({
    key: c.id,
    id: c.id,
    slug: c.slug,
    group_key: c.group_key,
    card_scope: c.card_scope === "global" || c.slug === "consolidado-geral" ? "global" : "unit",
    name: c.name,
    metric_mode: c.metric_mode,
    budget_2027: fmtInput(c.budget_2027),
    budget_2026: fmtInput(c.budget_2026),
    depreciation_2027: fmtInput(c.depreciation_2027),
    depreciation_2026: fmtInput(c.depreciation_2026),
    metric_2027: fmtInput(
      c.metric_mode === "funcionario" ? c.employee_cost_2027 : c.volume_kg_2027
    ),
    metric_2026: fmtInput(
      c.metric_mode === "funcionario" ? c.employee_cost_2026 : c.volume_kg_2026
    ),
    badge_2027: c.badge_2027,
    badge_2026: c.badge_2026,
    notes: c.notes ?? "",
    sort_order: c.sort_order,
    dirty: false,
  }));
}

export function ExecutiveBatchEditorModal({
  open,
  cards,
  activeGroup,
  onClose,
  onSaveBatch,
}: ExecutiveBatchEditorModalProps) {
  const [scope, setScope] = useState<"group" | "all">("group");
  const [rows, setRows] = useState<DraftRow[]>(() => toDraftRows(cards));
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [newName, setNewName] = useState("");
  const [newGroup, setNewGroup] = useState<ExecutiveGroupKey>(activeGroup);
  const [newMode, setNewMode] = useState<ExecutiveMetricMode>(
    EXECUTIVE_GROUPS.find((g) => g.key === activeGroup)?.defaultMetricMode ?? "tonelada"
  );

  const visibleIndices = useMemo(() => {
    const list: number[] = [];
    rows.forEach((r, idx) => {
      if (scope === "all" || (r.card_scope !== "global" && r.group_key === activeGroup)) {
        list.push(idx);
      }
    });
    return list;
  }, [rows, scope, activeGroup]);

  const dirtyCount = useMemo(() => rows.filter((r) => r.dirty).length, [rows]);

  const autoGlobalBudget2027 = useMemo(
    () =>
      Math.round(
        rows
          .filter((r) => r.card_scope !== "global")
          .reduce((sum, r) => sum + parsePtBrClipboardNumber(r.budget_2027), 0) * 100
      ) / 100,
    [rows]
  );

  if (!open) return null;

  const updateCell = (rowIndex: number, field: keyof DraftRow, value: string) => {
    setRows((prev) =>
      prev.map((r, idx) => (idx === rowIndex ? { ...r, [field]: value, dirty: true } : r))
    );
  };

  const handleExcelPaste = (
    e: React.ClipboardEvent<HTMLInputElement>,
    visiblePos: number,
    colField: NumericFieldKey
  ) => {
    const raw = e.clipboardData.getData("text/plain");
    if (!raw || (!raw.includes("\t") && !raw.includes("\n"))) {
      return; // colagem simples de 1 célula segue comportamento padrão
    }
    e.preventDefault();
    const matrix = parseExcelTabBlock(raw);
    if (matrix.length === 0) return;

    const startCol = NUMERIC_COLUMNS.indexOf(colField);
    if (startCol < 0) return;

    let cellsFilled = 0;
    setRows((prev) => {
      const next = [...prev];
      for (let rOffset = 0; rOffset < matrix.length; rOffset++) {
        const targetIdx = visibleIndices[visiblePos + rOffset];
        if (targetIdx === undefined) break;
        const rowCopy = { ...next[targetIdx], dirty: true };
        for (let cOffset = 0; cOffset < matrix[rOffset].length; cOffset++) {
          const targetCol = NUMERIC_COLUMNS[startCol + cOffset];
          if (!targetCol) break;
          if (rowCopy.card_scope === "global" && targetCol === "budget_2027") continue;
          rowCopy[targetCol] = fmtInput(matrix[rOffset][cOffset]);
          cellsFilled += 1;
        }
        next[targetIdx] = rowCopy;
      }
      return next;
    });

    if (cellsFilled > 0) {
      setToast(`${cellsFilled} célula(s) colada(s) do Excel.`);
    }
  };

  const handleAddCard = () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    const maxSort = rows
      .filter((r) => r.group_key === newGroup)
      .reduce((acc, r) => Math.max(acc, r.sort_order), 500);

    const newRow: DraftRow = {
      key: `new-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      group_key: newGroup,
      card_scope: "unit",
      name: trimmed,
      metric_mode: newMode,
      budget_2027: "",
      budget_2026: "",
      depreciation_2027: "",
      depreciation_2026: "",
      metric_2027: "",
      metric_2026: "",
      badge_2027: "2027: Orçado",
      badge_2026: "2026: Real. + Proj.",
      notes: "",
      sort_order: maxSort + 10,
      dirty: true,
    };

    setRows((prev) => [...prev, newRow]);
    setNewName("");
    setToast(`Card "${trimmed}" adicionado à grade. Clique em Salvar Tudo para gravar.`);
  };

  const handleSaveAll = async () => {
    const toSave = rows.filter((r) => r.dirty || !r.id);
    if (toSave.length === 0) {
      onClose();
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      const payloads: ExecutiveManualCardUpsertInput[] = toSave.map((r) => {
        const isEmp = r.metric_mode === "funcionario";
        const isTon = r.metric_mode === "tonelada";
        const isSup = r.group_key === "areas_apoio";
        return {
          id: r.id,
          slug: r.slug,
          group_key: r.group_key,
          card_scope: r.card_scope,
          name: r.name.trim() || "Sem nome",
          metric_mode: r.metric_mode,
          budget_2027:
            r.card_scope === "global"
              ? autoGlobalBudget2027
              : parsePtBrClipboardNumber(r.budget_2027),
          budget_2026: parsePtBrClipboardNumber(r.budget_2026),
          depreciation_2027: isSup || isEmp ? 0 : parsePtBrClipboardNumber(r.depreciation_2027),
          depreciation_2026: isSup || isEmp ? 0 : parsePtBrClipboardNumber(r.depreciation_2026),
          volume_kg_2027: isTon ? parsePtBrClipboardNumber(r.metric_2027) : 0,
          volume_kg_2026: isTon ? parsePtBrClipboardNumber(r.metric_2026) : 0,
          employee_cost_2027: isEmp ? parsePtBrClipboardNumber(r.metric_2027) : 0,
          employee_cost_2026: isEmp ? parsePtBrClipboardNumber(r.metric_2026) : 0,
          badge_2027: r.badge_2027,
          badge_2026: r.badge_2026,
          notes: r.notes.trim() || null,
          sort_order: r.sort_order,
          is_active: true,
        };
      });

      await onSaveBatch(payloads);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Erro ao salvar alterações em lote.");
    } finally {
      setSaving(false);
    }
  };

  const activeGroupLabel =
    EXECUTIVE_GROUPS.find((g) => g.key === activeGroup)?.label ?? activeGroup;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Planilha Rápida de Alimentação"
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-[1280px] max-h-[92vh] flex flex-col overflow-hidden">
        {/* Cabeçalho */}
        <div className="px-5 py-4 bg-gradient-to-r from-slate-900 via-slate-800 to-sky-950 text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center">
              <Table2 className="w-5 h-5 text-sky-300" />
            </div>
            <div>
              <h2 className="font-heading font-black text-base sm:text-lg leading-tight">
                Planilha Rápida — Alimentação dos Quadros
              </h2>
              <p className="text-xs text-slate-300">
                Digite ou cole direto do Excel (Ctrl+V em bloco) • R$/kg calculado na hora
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-full bg-white/10 p-1 border border-white/15">
              <button
                type="button"
                onClick={() => setScope("group")}
                className={cn(
                  "px-3 py-1 rounded-full text-xs font-black transition-all cursor-pointer",
                  scope === "group" ? "bg-white text-slate-950 shadow-xs" : "text-slate-200 hover:text-white"
                )}
              >
                {activeGroupLabel}
              </button>
              <button
                type="button"
                onClick={() => setScope("all")}
                className={cn(
                  "px-3 py-1 rounded-full text-xs font-black transition-all cursor-pointer",
                  scope === "all" ? "bg-white text-slate-950 shadow-xs" : "text-slate-200 hover:text-white"
                )}
              >
                Todos os 5 Grupos ({rows.length})
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors cursor-pointer"
              aria-label="Fechar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Dica Ctrl+V + Toast */}
        <div className="px-5 py-2.5 bg-sky-50 border-b border-sky-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-sky-950 font-semibold">
            <ClipboardPaste className="w-4 h-4 text-sky-600 shrink-0" />
            <span>
              <strong>Colagem do Excel:</strong> copie colunas na ordem{" "}
              <code className="bg-white/80 px-1.5 py-0.5 rounded border border-sky-200 text-[11px]">
                Orç.27 | Orç.26 | Dep.27 | Dep.26 | Vol/Func.27 | Vol/Func.26
              </code>{" "}
              e dê <strong>Ctrl+V</strong> em qualquer célula.
            </span>
          </div>
          {toast && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 font-black">
              <Check className="w-3.5 h-3.5" />
              {toast}
            </span>
          )}
        </div>

        {/* Grade Editável */}
        <div className="flex-1 overflow-auto p-4">
          <table className="w-full text-xs border-collapse min-w-[1040px]">
            <thead>
              <tr className="bg-slate-100 text-slate-700 font-black uppercase text-[10.5px] border-y border-slate-300">
                {scope === "all" && <th className="py-2 px-2 text-left">Grupo</th>}
                <th className="py-2 px-2 text-left">Unidade</th>
                <th className="py-2 px-2 text-left">Indicador</th>
                <th className="py-2 px-2 text-right bg-sky-50">Orç. 2027 (R$)</th>
                <th className="py-2 px-2 text-right">Orç. 2026 (R$)</th>
                <th className="py-2 px-2 text-right bg-amber-50/70">Deprec. 2027 (R$)</th>
                <th className="py-2 px-2 text-right bg-amber-50/40">Deprec. 2026 (R$)</th>
                <th className="py-2 px-2 text-right bg-sky-50">Ton.(kg) / Func. 27</th>
                <th className="py-2 px-2 text-right">Ton.(kg) / Func. 26</th>
                <th className="py-2 px-2 text-right bg-slate-200/70">R$/kg 27</th>
                <th className="py-2 px-2 text-right bg-slate-200/70">R$/kg 26</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {visibleIndices.map((rowIdx, visiblePos) => {
                const r = rows[rowIdx];
                const isSupport = r.group_key === "areas_apoio" || r.metric_mode === "funcionario";
                const groupLabel =
                  r.card_scope === "global"
                    ? "Consolidado Geral"
                    : EXECUTIVE_GROUPS.find((g) => g.key === r.group_key)?.label ?? r.group_key;
                const liveMetrics = computeExecutiveCardMetrics(
                  {
                    budget_2027:
            r.card_scope === "global"
              ? autoGlobalBudget2027
              : parsePtBrClipboardNumber(r.budget_2027),
                    budget_2026: parsePtBrClipboardNumber(r.budget_2026),
                    depreciation_2027: parsePtBrClipboardNumber(r.depreciation_2027),
                    depreciation_2026: parsePtBrClipboardNumber(r.depreciation_2026),
                    volume_kg_2027:
                      r.metric_mode === "tonelada" ? parsePtBrClipboardNumber(r.metric_2027) : 0,
                    volume_kg_2026:
                      r.metric_mode === "tonelada" ? parsePtBrClipboardNumber(r.metric_2026) : 0,
                    employee_cost_2027:
                      r.metric_mode === "funcionario" ? parsePtBrClipboardNumber(r.metric_2027) : 0,
                    employee_cost_2026:
                      r.metric_mode === "funcionario" ? parsePtBrClipboardNumber(r.metric_2026) : 0,
                  },
                  "total"
                );

                return (
                  <tr
                    key={r.key}
                    className={cn(
                      "transition-colors",
                      r.dirty ? "bg-amber-50/40" : "hover:bg-slate-50"
                    )}
                  >
                    {scope === "all" && (
                      <td className="py-1.5 px-2 font-black text-[10.5px] text-slate-600 whitespace-nowrap">
                        {groupLabel}
                      </td>
                    )}
                    <td className="py-1.5 px-1.5">
                      <input
                        type="text"
                        value={r.name}
                        onChange={(e) => updateCell(rowIdx, "name", e.target.value)}
                        className="w-32 font-bold text-slate-900 bg-white border border-slate-300 rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </td>
                    <td className="py-1.5 px-1.5">
                      <select
                        value={r.metric_mode}
                        onChange={(e) => updateCell(rowIdx, "metric_mode", e.target.value)}
                        className="bg-white border border-slate-300 rounded px-1.5 py-1 text-[11px] font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500"
                      >
                        <option value="tonelada">Tonelada</option>
                        <option value="funcionario">C. Func.</option>
                        <option value="none">Só Orç.</option>
                      </select>
                    </td>
                    {NUMERIC_COLUMNS.map((colKey) => {
                      const isLockedGlobalBudget =
                        r.card_scope === "global" && colKey === "budget_2027";
                      const cellValue = isLockedGlobalBudget
                        ? fmtInput(autoGlobalBudget2027)
                        : r[colKey];
                      return (
                        <td key={colKey} className="py-1.5 px-1">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={cellValue}
                            disabled={
                              isLockedGlobalBudget ||
                              (r.metric_mode === "none" &&
                                (colKey === "metric_2027" || colKey === "metric_2026")) ||
                              (isSupport &&
                                (colKey === "depreciation_2027" || colKey === "depreciation_2026"))
                            }
                            title={
                              isLockedGlobalBudget
                                ? "Orçamento 2027 somado automaticamente dos 5 grupos"
                                : undefined
                            }
                            onChange={(e) => updateCell(rowIdx, colKey, e.target.value)}
                            onPaste={(e) => handleExcelPaste(e, visiblePos, colKey)}
                            placeholder={isLockedGlobalBudget ? "Auto" : "0,00"}
                            className={cn(
                              "w-28 text-right font-semibold tabular-nums bg-white border rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:bg-slate-100 disabled:text-slate-500",
                              colKey.startsWith("depreciation")
                                ? "border-amber-200"
                                : colKey.endsWith("2027")
                                  ? "border-sky-200"
                                  : "border-slate-300"
                            )}
                          />
                        </td>
                      );
                    })}
                    <td className="py-1.5 px-2 text-right font-black text-slate-900 tabular-nums bg-slate-50">
                      {r.metric_mode === "tonelada" && liveMetrics.costPerKg.v2027 !== null
                        ? liveMetrics.costPerKg.v2027.toFixed(2).replace(".", ",")
                        : "-"}
                    </td>
                    <td className="py-1.5 px-2 text-right font-bold text-slate-700 tabular-nums bg-slate-50">
                      {r.metric_mode === "tonelada" && liveMetrics.costPerKg.v2026 !== null
                        ? liveMetrics.costPerKg.v2026.toFixed(2).replace(".", ",")
                        : "-"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* Adicionar novo card */}
          <div className="mt-4 pt-3 border-t border-slate-200 flex flex-wrap items-center gap-2">
            <span className="text-xs font-black text-slate-700">Adicionar novo card:</span>
            <select
              value={newGroup}
              onChange={(e) => {
                const gk = e.target.value as ExecutiveGroupKey;
                setNewGroup(gk);
                setNewMode(
                  EXECUTIVE_GROUPS.find((g) => g.key === gk)?.defaultMetricMode ?? "tonelada"
                );
              }}
              className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-800"
            >
              {EXECUTIVE_GROUPS.map((g) => (
                <option key={g.key} value={g.key}>
                  {g.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddCard();
                }
              }}
              placeholder="Nome da unidade..."
              className="bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-900 w-48 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
            <select
              value={newMode}
              onChange={(e) => setNewMode(e.target.value as ExecutiveMetricMode)}
              className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-800"
            >
              <option value="tonelada">Tonelada + R$/kg</option>
              <option value="funcionario">Custo Funcionário</option>
              <option value="none">Só Orçamento + Deprec.</option>
            </select>
            <button
              type="button"
              onClick={handleAddCard}
              className="glossy-pill glossy-pill-white px-3 py-1.5 text-xs gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Adicionar</span>
            </button>
          </div>
        </div>

        {/* Rodapé */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-semibold text-slate-600">
            {errorMsg ? (
              <span className="text-rose-700 font-bold">{errorMsg}</span>
            ) : dirtyCount > 0 ? (
              <span>
                <strong className="text-amber-700">{dirtyCount}</strong> quadro(s) alterado(s)
                aguardando gravação.
              </span>
            ) : (
              <span>Nenhuma alteração pendente.</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="glossy-pill glossy-pill-white px-4 py-2 text-xs cursor-pointer"
            >
              Fechar
            </button>
            <button
              type="button"
              onClick={handleSaveAll}
              disabled={saving}
              className="glossy-pill glossy-pill-blue px-5 py-2 text-xs gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>Salvar Tudo{dirtyCount > 0 ? ` (${dirtyCount})` : ""}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
