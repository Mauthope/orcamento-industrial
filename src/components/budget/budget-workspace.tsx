"use client";

import React, { useCallback, useState } from "react";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Eraser,
  Loader2,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Wand2,
} from "lucide-react";
import {
  EntityRecord,
  EntryKind,
  LineAllocationRecord,
  MonthlyBudgetRecord,
  SessionUser,
} from "@/types/budget";
import { AppHeader } from "@/components/navigation/app-header";
import { AppFooter } from "@/components/ui/footer";
import {
  draftsToMonthlyRecords,
  MonthDraft,
  MonthlyBudgetGrid,
} from "@/components/budget/monthly-budget-grid";
import {
  AllocationDraft,
  MixedLineAllocationCard,
  toAllocationDrafts,
} from "@/components/budget/mixed-line-allocation-card";
import { EntityModal } from "@/components/budget/entity-modal";
import { cn } from "@/lib/utils";
import { parseLocaleNumber } from "@/lib/formatters";

export interface BudgetApiPayload {
  entity: EntityRecord;
  volumeSourceEntity: EntityRecord | null;
  year: number;
  semester: 1 | 2;
  equivalentYear: number;
  equivalentCustomLabel?: string;
  currentRows: MonthlyBudgetRecord[];
  equivalentRows: MonthlyBudgetRecord[];
  resolvedVolumeCurrent: Record<number, number>;
  resolvedVolumeEquivalent: Record<number, number>;
  resolvedVolumeSuggested: Record<number, number>;
  allocations: LineAllocationRecord[];
  isUninitializedSemester: boolean;
  suggestedRows: MonthlyBudgetRecord[];
  suggestedAllocations: LineAllocationRecord[];
  suggestionMeta: {
    providerName: string;
    historicalMonthsUsed: number;
    trendPct: number;
    basisDescription: string;
  };
}

interface BudgetWorkspaceProps {
  user: SessionUser;
  initialEntities: EntityRecord[];
  initialBudget: BudgetApiPayload | null;
}

function toDrafts(rows: MonthlyBudgetRecord[]): MonthDraft[] {
  return rows.map((r) => ({
    month: r.month,
    entry_kind: r.entry_kind,
    volume_kg: String(r.volume_kg),
    total_expense: String(r.total_expense),
    depreciation_expense: String(r.depreciation_expense),
    rent_expense: String(r.rent_expense),
    investment_expense: String(r.investment_expense),
    improvement_expense: String(r.improvement_expense),
    units_produced: String(r.units_produced),
    industrialization_cost: String(r.industrialization_cost),
    employee_cost: String(r.employee_cost ?? 0),
    budgeted_reference_expense: r.budgeted_reference_expense,
    notes: r.notes ?? "",
  }));
}

function resolveInitialDraftState(payload: BudgetApiPayload | null) {
  if (!payload) {
    return {
      drafts: [] as MonthDraft[],
      projectedMonths: [] as number[],
      allocDrafts: toAllocationDrafts([]),
      resolvedVol: {} as Record<number, number>,
    };
  }

  const shouldAutoPrefill =
    payload.isUninitializedSemester && payload.suggestionMeta.historicalMonthsUsed > 0;

  if (shouldAutoPrefill) {
    return {
      drafts: toDrafts(payload.suggestedRows),
      projectedMonths: payload.suggestedRows.map((r) => r.month),
      allocDrafts: toAllocationDrafts(
        payload.suggestedAllocations.length > 0 ? payload.suggestedAllocations : payload.allocations
      ),
      resolvedVol: payload.resolvedVolumeSuggested,
    };
  }

  return {
    drafts: toDrafts(payload.currentRows),
    projectedMonths: [] as number[],
    allocDrafts: toAllocationDrafts(payload.allocations),
    resolvedVol: payload.resolvedVolumeCurrent,
  };
}

export function BudgetWorkspace({ user, initialEntities, initialBudget }: BudgetWorkspaceProps) {
  const initialResolved = resolveInitialDraftState(initialBudget);

  const [entities, setEntities] = useState<EntityRecord[]>(initialEntities);
  const [selectedEntityId, setSelectedEntityId] = useState<string>(initialEntities[0]?.id ?? "");
  const [searchTerm, setSearchTerm] = useState("");
  const [years, setYears] = useState<number[]>([2026, 2027]);
  const [year, setYear] = useState<number>(initialBudget?.year ?? 2026);
  const [semester, setSemester] = useState<1 | 2>(initialBudget?.semester ?? 2);
  const [bulkEntryKind, setBulkEntryKind] = useState<EntryKind>(
    initialBudget?.currentRows[0]?.entry_kind ?? "budgeted"
  );

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; message: string } | null>(null);

  const [volumeSourceEntity, setVolumeSourceEntity] = useState<EntityRecord | null>(
    initialBudget?.volumeSourceEntity ?? null
  );
  const [equivalentYear, setEquivalentYear] = useState<number>(initialBudget?.equivalentYear ?? 2026);
  const [equivalentCustomLabel, setEquivalentCustomLabel] = useState<string | undefined>(
    initialBudget?.equivalentCustomLabel
  );
  const [drafts, setDrafts] = useState<MonthDraft[]>(initialResolved.drafts);
  const [projectedMonths, setProjectedMonths] = useState<number[]>(initialResolved.projectedMonths);
  const [suggestedRows, setSuggestedRows] = useState<MonthlyBudgetRecord[]>(
    initialBudget?.suggestedRows ?? []
  );
  const [suggestedAllocations, setSuggestedAllocations] = useState<LineAllocationRecord[]>(
    initialBudget?.suggestedAllocations ?? []
  );
  const [suggestionMeta, setSuggestionMeta] = useState<BudgetApiPayload["suggestionMeta"] | null>(
    initialBudget?.suggestionMeta ?? null
  );

  const [equivalentRows, setEquivalentRows] = useState<MonthlyBudgetRecord[]>(
    initialBudget?.equivalentRows ?? []
  );
  const [resolvedVolCurrent, setResolvedVolCurrent] = useState<Record<number, number>>(
    initialResolved.resolvedVol
  );
  const [resolvedVolSuggested, setResolvedVolSuggested] = useState<Record<number, number>>(
    initialBudget?.resolvedVolumeSuggested ?? {}
  );
  const [resolvedVolEquivalent, setResolvedVolEquivalent] = useState<Record<number, number>>(
    initialBudget?.resolvedVolumeEquivalent ?? {}
  );
  const [allocDrafts, setAllocDrafts] = useState<
    Record<"bb_especial" | "bb_fertilizante", AllocationDraft>
  >(initialResolved.allocDrafts);

  const [entityModalOpen, setEntityModalOpen] = useState(false);
  const [editingEntity, setEditingEntity] = useState<EntityRecord | null>(null);

  const activeEntity = entities.find((e) => e.id === selectedEntityId) ?? entities[0] ?? null;

  const loadSemesterBudget = useCallback(
    async (entId: string, targetYear: number, targetSem: 1 | 2) => {
      if (!entId) return;
      setLoading(true);
      setFeedback(null);
      try {
        const qs = new URLSearchParams({
          entityId: entId,
          year: String(targetYear),
          semester: String(targetSem),
        });
        const res = await fetch(`/api/budgets?${qs.toString()}`);
        const json = (await res.json()) as BudgetApiPayload & { error?: string };
        if (!res.ok) {
          setFeedback({ type: "err", message: json.error || "Erro ao carregar orçamento." });
          return;
        }

        const resolved = resolveInitialDraftState(json);

        setVolumeSourceEntity(json.volumeSourceEntity);
        setEquivalentYear(json.equivalentYear);
        setEquivalentCustomLabel(json.equivalentCustomLabel);
        setDrafts(resolved.drafts);
        setProjectedMonths(resolved.projectedMonths);
        setSuggestedRows(json.suggestedRows);
        setSuggestedAllocations(json.suggestedAllocations);
        setSuggestionMeta(json.suggestionMeta);
        setBulkEntryKind(resolved.drafts[0]?.entry_kind ?? "budgeted");
        setEquivalentRows(json.equivalentRows);
        setResolvedVolCurrent(resolved.resolvedVol);
        setResolvedVolSuggested(json.resolvedVolumeSuggested);
        setResolvedVolEquivalent(json.resolvedVolumeEquivalent);
        setAllocDrafts(resolved.allocDrafts);
      } catch {
        setFeedback({ type: "err", message: "Falha de conexão ao carregar dados." });
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const handleEntityChange = (nextId: string) => {
    setSelectedEntityId(nextId);
    loadSemesterBudget(nextId, year, semester);
  };

  const handleYearChange = (nextYear: number) => {
    setYear(nextYear);
    if (selectedEntityId) loadSemesterBudget(selectedEntityId, nextYear, semester);
  };

  const handleSemesterChange = (nextSem: 1 | 2) => {
    setSemester(nextSem);
    if (selectedEntityId) loadSemesterBudget(selectedEntityId, year, nextSem);
  };

  const handleJumpToNextProjectedSemester = () => {
    const nextYear = 2027;
    const nextSem: 1 | 2 = 1;
    if (!years.includes(nextYear)) {
      setYears((prev) => [...prev, nextYear].sort((a, b) => a - b));
    }
    setYear(nextYear);
    setSemester(nextSem);
    if (selectedEntityId) loadSemesterBudget(selectedEntityId, nextYear, nextSem);
  };

  const handleApplySuggestion = () => {
    if (suggestedRows.length === 0) return;
    setDrafts(toDrafts(suggestedRows));
    setProjectedMonths(suggestedRows.map((r) => r.month));
    setResolvedVolCurrent(resolvedVolSuggested);
    if (suggestedAllocations.length > 0) {
      setAllocDrafts(toAllocationDrafts(suggestedAllocations));
    }
    setBulkEntryKind("budgeted");
  };

  const handleClearZeroGrid = () => {
    setDrafts((prev) =>
      prev.map((d) => ({
        ...d,
        entry_kind: "budgeted",
        volume_kg: "0",
        total_expense: "0",
        depreciation_expense: "0",
        rent_expense: "0",
        investment_expense: "0",
        improvement_expense: "0",
        units_produced: "0",
        industrialization_cost: "0",
      }))
    );
    setProjectedMonths([]);
  };

  const handleDraftChange = (
    month: number,
    field: keyof Omit<MonthDraft, "month" | "entry_kind" | "budgeted_reference_expense">,
    value: string
  ) => {
    setDrafts((prev) => prev.map((d) => (d.month === month ? { ...d, [field]: value } : d)));
    setProjectedMonths((prev) => prev.filter((m) => m !== month));
  };

  const handleToggleMonthKind = (month: number) => {
    const nextCycle = (curr: EntryKind): EntryKind =>
      curr === "realized" ? "projected" : curr === "projected" ? "budgeted" : "realized";

    setDrafts((prev) =>
      prev.map((d) =>
        d.month === month ? { ...d, entry_kind: nextCycle(d.entry_kind) } : d
      )
    );
    setProjectedMonths((prev) => prev.filter((m) => m !== month));
  };

  const handleToggleBulkKind = () => {
    const nextKind: EntryKind =
      bulkEntryKind === "realized"
        ? "projected"
        : bulkEntryKind === "projected"
          ? "budgeted"
          : "realized";
    setBulkEntryKind(nextKind);
    setDrafts((prev) => prev.map((d) => ({ ...d, entry_kind: nextKind })));
    setProjectedMonths([]);
  };

  const handleReplicatePrevious = (targetMonth: number) => {
    setDrafts((prev) => {
      const idx = prev.findIndex((d) => d.month === targetMonth);
      if (idx <= 0) return prev;
      const source = prev[idx - 1];
      return prev.map((d) =>
        d.month === targetMonth ? { ...source, month: targetMonth } : d
      );
    });
    setProjectedMonths((prev) => prev.filter((m) => m !== targetMonth));
  };

  const handleDistributeExpense = (totalVal: number) => {
    const each = (totalVal / 6).toFixed(2);
    setDrafts((prev) => prev.map((d) => ({ ...d, total_expense: each })));
    setProjectedMonths([]);
  };

  const handleAllocChange = (
    line: "bb_especial" | "bb_fertilizante",
    field: keyof Omit<AllocationDraft, "product_line">,
    value: string
  ) => {
    setAllocDrafts((prev) => ({
      ...prev,
      [line]: { ...prev[line], [field]: value },
    }));
  };

  const handleSaveSemester = async () => {
    if (!activeEntity) return;
    setSaving(true);
    setFeedback(null);

    try {
      const rows = draftsToMonthlyRecords(activeEntity.id, year, drafts);
      const allocations =
        activeEntity.product_line === "bb_misto"
          ? [
              {
                product_line: "bb_fertilizante" as const,
                volume_kg: Math.max(0, parseLocaleNumber(allocDrafts.bb_fertilizante.volume_kg)),
                total_expense: Math.max(0, parseLocaleNumber(allocDrafts.bb_fertilizante.total_expense)),
                units_produced: Math.max(0, parseLocaleNumber(allocDrafts.bb_fertilizante.units_produced)),
              },
              {
                product_line: "bb_especial" as const,
                volume_kg: Math.max(0, parseLocaleNumber(allocDrafts.bb_especial.volume_kg)),
                total_expense: Math.max(0, parseLocaleNumber(allocDrafts.bb_especial.total_expense)),
                units_produced: Math.max(0, parseLocaleNumber(allocDrafts.bb_especial.units_produced)),
              },
            ]
          : undefined;

      const res = await fetch("/api/budgets", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entityId: activeEntity.id,
          year,
          semester,
          rows,
          allocations,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({ type: "err", message: json.error || "Erro ao salvar semestre." });
        return;
      }

      await loadSemesterBudget(activeEntity.id, year, semester);
      setFeedback({
        type: "ok",
        message: `Orçamento de ${activeEntity.name} (${semester}º Sem ${year}) oficializado e salvo no Supabase.`,
      });
    } catch {
      setFeedback({ type: "err", message: "Erro de comunicação ao salvar orçamento." });
    } finally {
      setSaving(false);
    }
  };

  const handleEntitySaved = (saved: EntityRecord, isNew: boolean) => {
    setEntities((prev) => {
      if (isNew) return [...prev, saved];
      return prev.map((e) => (e.id === saved.id ? saved : e));
    });
    setSelectedEntityId(saved.id);
    loadSemesterBudget(saved.id, year, semester);
  };

  const filteredEntities = entities.filter((e) =>
    e.name.toLowerCase().includes(searchTerm.trim().toLowerCase())
  );

  const handleAddNextYear = () => {
    const next = Math.max(...years) + 1;
    setYears((prev) => [...prev, next]);
    handleYearChange(next);
  };

  return (
    <div className="min-h-screen flex flex-col justify-between">
      <AppHeader
        user={user}
        onOpenNewEntity={() => {
          setEditingEntity(null);
          setEntityModalOpen(true);
        }}
      />

      <main className="max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-5 flex-1">
        {/* Seletor de Entidade e Período */}
        <section className="chrome-card p-4 sm:p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="font-heading font-black text-base sm:text-lg text-slate-950 flex items-center gap-2">
                <Building2 className="w-5 h-5 text-sky-700 shrink-0" />
                <span>Alimentação de Orçamento por Entidade</span>
              </h2>
              <p className="text-xs text-slate-600 font-semibold mt-0.5">
                Semestres novos são pré-preenchidos automaticamente com projeção estatística destacada em violeta.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleJumpToNextProjectedSemester}
                className="glossy-pill glossy-pill-violet px-3.5 py-2 text-xs gap-1.5 min-h-[44px]"
                title="Abrir 1º Semestre 2027 com pré-preenchimento projetado"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>Pré-preencher 1º Sem 2027</span>
              </button>

              {activeEntity && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingEntity(activeEntity);
                    setEntityModalOpen(true);
                  }}
                  className="glossy-pill glossy-pill-white px-3.5 py-2 text-xs gap-1.5 min-h-[44px]"
                >
                  <Pencil className="w-3.5 h-3.5 text-slate-700" />
                  <span>Configurar Entidade</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setEditingEntity(null);
                  setEntityModalOpen(true);
                }}
                className="glossy-pill glossy-pill-amber px-4 py-2 text-xs gap-1.5 min-h-[44px]"
              >
                <Plus className="w-4 h-4 stroke-[3]" />
                <span>Adicionar Entidade</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-200">
            <div className="lg:col-span-2">
              <label
                htmlFor="entity-select"
                className="block text-[11px] uppercase tracking-wider font-extrabold text-slate-600 mb-1"
              >
                Entidade Selecionada
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Filtrar entidade..."
                    className="w-full text-base md:text-xs pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-950 font-semibold min-h-[44px]"
                  />
                </div>
                <select
                  id="entity-select"
                  value={selectedEntityId}
                  onChange={(e) => handleEntityChange(e.target.value)}
                  className="flex-1 text-base md:text-xs px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-950 font-extrabold min-h-[44px]"
                >
                  {filteredEntities.map((ent) => (
                    <option key={ent.id} value={ent.id}>
                      {ent.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="budget-year"
                className="block text-[11px] uppercase tracking-wider font-extrabold text-slate-600 mb-1"
              >
                Ano
              </label>
              <div className="flex gap-1.5">
                <select
                  id="budget-year"
                  value={year}
                  onChange={(e) => handleYearChange(Number(e.target.value))}
                  className="flex-1 text-base md:text-xs px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-950 font-extrabold min-h-[44px]"
                >
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddNextYear}
                  className="glossy-pill glossy-pill-white px-3 text-xs min-h-[44px]"
                  title="Adicionar próximo ano com pré-preenchimento projetado"
                >
                  +Ano
                </button>
              </div>
            </div>

            <div>
              <span className="block text-[11px] uppercase tracking-wider font-extrabold text-slate-600 mb-1">
                Semestre & Lote
              </span>
              <div className="grid grid-cols-3 gap-1">
                <button
                  type="button"
                  onClick={() => handleSemesterChange(1)}
                  className={cn(
                    "glossy-pill px-2 py-2 text-[11px] min-h-[44px]",
                    semester === 1 ? "glossy-pill-blue" : "glossy-pill-white"
                  )}
                >
                  1º Sem
                </button>
                <button
                  type="button"
                  onClick={() => handleSemesterChange(2)}
                  className={cn(
                    "glossy-pill px-2 py-2 text-[11px] min-h-[44px]",
                    semester === 2 ? "glossy-pill-blue" : "glossy-pill-white"
                  )}
                >
                  2º Sem
                </button>
                <button
                  type="button"
                  onClick={handleToggleBulkKind}
                  className={cn(
                    "glossy-pill px-2 py-2 text-[11px] min-h-[44px]",
                    bulkEntryKind === "budgeted"
                      ? "glossy-pill-amber"
                      : bulkEntryKind === "projected"
                        ? "glossy-pill-violet"
                        : "glossy-pill-navy"
                  )}
                  title="Alternar todos os 6 meses entre Realizado, Projetado e Orçado"
                >
                  {bulkEntryKind === "budgeted"
                    ? "6m Orç."
                    : bulkEntryKind === "projected"
                      ? "6m Proj."
                      : "6m Real."}
                </button>
              </div>
            </div>
          </div>

          {/* Barra de Projeção Estatística (sempre visível e em destaque Violeta quando há histórico) */}
          {suggestionMeta && suggestionMeta.historicalMonthsUsed > 0 && (
            <div className="projection-surface p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-violet-600 text-white shadow-xs">
                    <Sparkles className="w-3 h-3" />
                    {projectedMonths.length > 0
                      ? "PRÉ-PREENCHIMENTO PROJETADO ATIVO"
                      : "SUGESTÃO ESTATÍSTICA DISPONÍVEL"}
                  </span>
                  <span className="text-[11px] font-extrabold text-violet-950">
                    Motor: {suggestionMeta.providerName}
                  </span>
                </div>
                <p className="text-xs font-semibold text-violet-950/90">
                  {suggestionMeta.basisDescription} Valores em violeta são estimativos e só entram como orçamento oficial após salvar.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleApplySuggestion}
                  className="glossy-pill glossy-pill-violet px-3.5 py-2 text-xs gap-1.5 min-h-[44px]"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>
                    {projectedMonths.length > 0 ? "Restaurar Projeção" : "Aplicar Projeção na Grade"}
                  </span>
                </button>
                {projectedMonths.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearZeroGrid}
                    className="glossy-pill glossy-pill-white px-3 py-2 text-xs gap-1.5 min-h-[44px]"
                  >
                    <Eraser className="w-3.5 h-3.5 text-slate-700" />
                    <span>Zerar Grade</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {feedback && (
            <div
              role="status"
              className={cn(
                "flex items-center gap-2 text-xs font-bold rounded-xl px-3.5 py-2.5 border",
                feedback.type === "ok"
                  ? "bg-emerald-50 text-emerald-950 border-emerald-200"
                  : "bg-rose-50 text-rose-900 border-rose-200"
              )}
            >
              {feedback.type === "ok" ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}
        </section>

        {loading || !activeEntity ? (
          <div className="chrome-card p-10 flex items-center justify-center gap-2 text-sm font-bold text-slate-600">
            <Loader2 className="w-5 h-5 animate-spin text-sky-600" />
            <span>Carregando grade mensal do semestre...</span>
          </div>
        ) : (
          <>
            <MonthlyBudgetGrid
              entity={activeEntity}
              volumeSourceEntity={volumeSourceEntity}
              year={year}
              semester={semester}
              equivalentYear={equivalentYear}
              equivalentCustomLabel={equivalentCustomLabel}
              drafts={drafts}
              projectedMonths={projectedMonths}
              equivalentRows={equivalentRows}
              resolvedVolumeCurrent={resolvedVolCurrent}
              resolvedVolumeEquivalent={resolvedVolEquivalent}
              saving={saving}
              onDraftChange={handleDraftChange}
              onToggleMonthKind={handleToggleMonthKind}
              onReplicatePreviousMonth={handleReplicatePrevious}
              onDistributeExpense={handleDistributeExpense}
              onSave={handleSaveSemester}
            />

            {activeEntity.product_line === "bb_misto" && (
              <MixedLineAllocationCard
                entityName={activeEntity.name}
                year={year}
                semester={semester}
                drafts={allocDrafts}
                onChange={handleAllocChange}
              />
            )}
          </>
        )}
      </main>

      <AppFooter />

      {entityModalOpen && (
        <EntityModal
          key={editingEntity?.id ?? "new-entity"}
          isOpen={entityModalOpen}
          onClose={() => setEntityModalOpen(false)}
          editingEntity={editingEntity}
          allEntities={entities}
          onSaved={handleEntitySaved}
        />
      )}
    </div>
  );
}
