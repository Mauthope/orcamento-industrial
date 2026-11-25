"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Building2,
  CheckCircle2,
  Cog,
  DollarSign,
  Factory,
  Layers,
  Maximize2,
  Minimize2,
  Package,
  Scale,
  Sprout,
  Table2,
  Users,
} from "lucide-react";
import { CostBasis, SessionUser } from "@/types/budget";
import {
  EXECUTIVE_GROUPS,
  ExecutiveGroupKey,
  ExecutiveManualCardRecord,
  ExecutiveManualCardUpsertInput,
} from "@/types/executive-cards";
import {
  aggregateExecutiveCards,
  computeExecutiveCardMetrics,
} from "@/lib/budget/executive-cards";
import {
  formatCompactCurrency,
  formatCurrency,
  formatDeltaPct,
  formatTons,
  formatUnitCurrency,
  formatWeightKg,
} from "@/lib/formatters";
import { AppHeader } from "@/components/navigation/app-header";
import { AppFooter } from "@/components/ui/footer";
import { MetricCard } from "@/components/ui/metric-card";
import { ExecutiveManualCard } from "@/components/resumo/executive-manual-card";
import { ExecutiveBatchEditorModal } from "@/components/resumo/executive-batch-editor-modal";
import { cn } from "@/lib/utils";

interface ExecutiveResumoClientProps {
  user: SessionUser;
  initialCards: ExecutiveManualCardRecord[];
}

const GROUP_ICONS: Record<ExecutiveGroupKey, React.ComponentType<{ className?: string }>> = {
  big_bag: Package,
  implamerica: Factory,
  curitiba: Sprout,
  xaxim: Cog,
  areas_apoio: Users,
};

const GROUP_ACTIVE_STYLES: Record<ExecutiveGroupKey, string> = {
  big_bag:
    "bg-gradient-to-br from-sky-700 via-sky-800 to-slate-900 text-white border-sky-400 shadow-lg shadow-sky-600/25 ring-2 ring-sky-400/60",
  implamerica:
    "bg-gradient-to-br from-indigo-700 via-indigo-800 to-slate-900 text-white border-indigo-400 shadow-lg shadow-indigo-600/25 ring-2 ring-indigo-400/60",
  curitiba:
    "bg-gradient-to-br from-emerald-700 via-emerald-800 to-slate-900 text-white border-emerald-400 shadow-lg shadow-emerald-600/25 ring-2 ring-emerald-400/60",
  xaxim:
    "bg-gradient-to-br from-amber-600 via-amber-700 to-slate-900 text-white border-amber-400 shadow-lg shadow-amber-600/25 ring-2 ring-amber-400/60",
  areas_apoio:
    "bg-gradient-to-br from-violet-700 via-violet-800 to-slate-900 text-white border-violet-400 shadow-lg shadow-violet-600/25 ring-2 ring-violet-400/60",
};

const GROUP_IDLE_ICON_STYLES: Record<ExecutiveGroupKey, string> = {
  big_bag: "bg-sky-100 text-sky-700 border-sky-200",
  implamerica: "bg-indigo-100 text-indigo-700 border-indigo-200",
  curitiba: "bg-emerald-100 text-emerald-700 border-emerald-200",
  xaxim: "bg-amber-100 text-amber-700 border-amber-200",
  areas_apoio: "bg-violet-100 text-violet-700 border-violet-200",
};

export function ExecutiveResumoClient({ user, initialCards }: ExecutiveResumoClientProps) {
  const [cards, setCards] = useState<ExecutiveManualCardRecord[]>(initialCards);
  const [selectedGroup, setSelectedGroup] = useState<ExecutiveGroupKey>("implamerica");
  const [costBasis, setCostBasis] = useState<CostBasis>("total");
  const [showTons, setShowTons] = useState<boolean>(false);
  const [showGlobalConsolidated, setShowGlobalConsolidated] = useState<boolean>(true);
  const [batchOpen, setBatchOpen] = useState<boolean>(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const toggleFullscreen = async () => {
    if (isFullscreen || document.fullscreenElement) {
      setIsFullscreen(false);
      if (document.fullscreenElement) {
        await document.exitFullscreen().catch(() => {});
      }
      return;
    }

    setIsFullscreen(true);
    const el = containerRef.current;
    if (el?.requestFullscreen) {
      await el.requestFullscreen().catch(() => {
        // Fallback: mesmo sem Fullscreen nativo, mantém modo apresentação sem header/footer
      });
    }
  };

  const cardsByGroup = useMemo(() => {
    const map: Record<ExecutiveGroupKey, ExecutiveManualCardRecord[]> = {
      big_bag: [],
      implamerica: [],
      curitiba: [],
      xaxim: [],
      areas_apoio: [],
    };
    for (const c of cards) {
      if (map[c.group_key]) {
        map[c.group_key].push(c);
      }
    }
    return map;
  }, [cards]);

  const activeGroupMeta = useMemo(
    () => EXECUTIVE_GROUPS.find((g) => g.key === selectedGroup) ?? EXECUTIVE_GROUPS[0],
    [selectedGroup]
  );

  const activeGroupCards = useMemo(
    () => cardsByGroup[selectedGroup] ?? [],
    [cardsByGroup, selectedGroup]
  );

  const activeGroupConsolidated = useMemo(() => {
    if (activeGroupCards.length <= 1) return null;
    const allEmp = activeGroupCards.every((c) => c.metric_mode === "funcionario");
    const hasTon = activeGroupCards.some((c) => c.metric_mode === "tonelada");
    return aggregateExecutiveCards(activeGroupCards, {
      id: `consolidated-${selectedGroup}`,
      groupKey: selectedGroup,
      name: `Consolidado — ${activeGroupMeta.label}`,
      metricMode: hasTon ? "tonelada" : allEmp ? "funcionario" : "none",
      badge2027: `2027: ${activeGroupCards.length} unidades`,
      badge2026: "2026: Consolidado",
    });
  }, [activeGroupCards, activeGroupMeta.label, selectedGroup]);

  const globalConsolidated = useMemo(
    () =>
      aggregateExecutiveCards(cards, {
        id: "consolidated-global",
        groupKey: "implamerica",
        name: "Consolidado Geral (Todos os 5 Grupos)",
        metricMode: "tonelada",
        badge2027: `2027: ${cards.length} quadros`,
        badge2026: "2026: Consolidado",
      }),
    [cards]
  );

  const globalMetrics = useMemo(
    () => computeExecutiveCardMetrics(globalConsolidated, costBasis),
    [globalConsolidated, costBasis]
  );

  const globalNoDepMetrics = useMemo(
    () => computeExecutiveCardMetrics(globalConsolidated, "excl_depreciation"),
    [globalConsolidated]
  );

  const costBasisLabel =
    costBasis === "excl_depreciation" ? "Gasto S/ Depreciação" : "Gasto Total";

  const persistCards = async (payloads: ExecutiveManualCardUpsertInput[]) => {
    const res = await fetch("/api/executive-cards", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cards: payloads }),
    });
    const data = (await res.json().catch(() => null)) as
      | { cards?: ExecutiveManualCardRecord[]; error?: string }
      | null;

    if (!res.ok || !data?.cards) {
      throw new Error(data?.error || "Não foi possível salvar os dados.");
    }

    setCards(data.cards);
    setFeedbackMsg(
      payloads.length === 1
        ? `Quadro "${payloads[0].name}" salvo com sucesso.`
        : `${payloads.length} quadro(s) salvos com sucesso.`
    );
    window.setTimeout(() => setFeedbackMsg(null), 4000);
  };

  return (
    <div
      ref={containerRef}
      className={cn(
        "min-h-screen flex flex-col",
        isFullscreen && "bg-slate-50 overflow-y-auto"
      )}
    >
      {!isFullscreen && <AppHeader user={user} />}

      <main
        className={cn(
          "flex-1 w-full mx-auto px-3 sm:px-6 lg:px-8 space-y-6 transition-all",
          isFullscreen ? "max-w-[1600px] py-4" : "max-w-7xl py-6"
        )}
      >
        {/* Barra Superior de Ações */}
        <section className="chrome-card px-4 sm:px-6 py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-sky-100 text-sky-900 border border-sky-300">
                <Layers className="w-3 h-3" />
                BASE ISOLADA • QUADROS MANUAIS
              </span>
              {feedbackMsg && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-100 text-emerald-900 border border-emerald-300">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {feedbackMsg}
                </span>
              )}
            </div>
            <h2 className="font-heading font-black text-xl sm:text-2xl text-slate-950 tracking-tight mt-1">
              Resumo Diretoria — 2027 vs. 2026
            </h2>
            <p className="text-xs sm:text-sm font-medium text-slate-600">
              Selecione uma das 5 frentes abaixo para visualizar ou alimentar os quadros com Orçamento, Depreciação, Tonelada/Funcionário e R$/kg.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Com / Sem Depreciação */}
            <div
              className="inline-flex rounded-full bg-slate-100 p-1 border border-slate-300"
              role="group"
              aria-label="Base de Depreciação"
            >
              <button
                type="button"
                onClick={() => setCostBasis("total")}
                className={cn(
                  "px-3 py-1.5 rounded-full text-xs font-black transition-all cursor-pointer",
                  costBasis === "total"
                    ? "bg-slate-900 text-white shadow-xs"
                    : "text-slate-700 hover:text-slate-950"
                )}
              >
                Com Deprec.
              </button>
              <button
                type="button"
                onClick={() => setCostBasis("excl_depreciation")}
                className={cn(
                  "px-3 py-1.5 rounded-full text-xs font-black transition-all cursor-pointer",
                  costBasis === "excl_depreciation"
                    ? "bg-amber-500 text-white shadow-xs"
                    : "text-slate-700 hover:text-slate-950"
                )}
              >
                Sem Deprec.
              </button>
            </div>

            {/* kg / t */}
            <button
              type="button"
              onClick={() => setShowTons((prev) => !prev)}
              className="glossy-pill glossy-pill-white px-3.5 py-2 text-xs gap-1.5 cursor-pointer"
              title="Alternar exibição entre kg e toneladas"
            >
              <Scale className="w-3.5 h-3.5 text-slate-700" />
              <span>{showTons ? "Toneladas (t)" : "Quilos (kg)"}</span>
            </button>

            {/* Consolidado Geral */}
            <button
              type="button"
              onClick={() => setShowGlobalConsolidated((prev) => !prev)}
              className={cn(
                "glossy-pill px-3.5 py-2 text-xs gap-1.5 cursor-pointer",
                showGlobalConsolidated ? "glossy-pill-navy" : "glossy-pill-white"
              )}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Consolidado Geral</span>
            </button>

            {/* Planilha Rápida */}
            <button
              type="button"
              onClick={() => setBatchOpen(true)}
              className="glossy-pill glossy-pill-amber px-4 py-2 text-xs gap-1.5 cursor-pointer"
            >
              <Table2 className="w-4 h-4" />
              <span>Planilha Rápida</span>
            </button>

            {/* Tela Cheia (Modo Apresentação) */}
            <button
              type="button"
              onClick={() => {
                void toggleFullscreen();
              }}
              className={cn(
                "glossy-pill px-3.5 py-2 text-xs gap-1.5 cursor-pointer",
                isFullscreen ? "glossy-pill-navy" : "glossy-pill-white"
              )}
              title={isFullscreen ? "Sair da tela cheia (Esc)" : "Expandir em tela cheia para apresentação"}
              aria-pressed={isFullscreen}
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="w-4 h-4" />
                  <span>Sair da Tela Cheia</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-4 h-4 text-slate-700" />
                  <span>Tela Cheia</span>
                </>
              )}
            </button>
          </div>
        </section>

        {/* KPIs Executivos + Consolidado Geral */}
        {showGlobalConsolidated && (
          <section className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5">
              <MetricCard
                title="Custo Médio (R$/kg)"
                value={formatUnitCurrency(globalMetrics.costPerKg.v2027, "kg")}
                icon={Scale}
                accentColor="cyan"
                trend={{
                  value: `${formatDeltaPct(globalMetrics.costPerKg.pct)} vs Ano 2026`,
                  sentiment: globalMetrics.costPerKg.sentiment,
                }}
                subtitle={`${costBasisLabel} • Base: ${formatUnitCurrency(globalMetrics.costPerKg.v2026, "kg")}`}
              />

              <MetricCard
                title="Gasto Consolidado"
                value={formatCompactCurrency(globalMetrics.budget.v2027)}
                icon={DollarSign}
                accentColor="violet"
                trend={{
                  value: `${formatDeltaPct(globalMetrics.budget.pct)} vs Ano 2026`,
                  sentiment: globalMetrics.budget.sentiment,
                }}
                subtitle={`${formatCurrency(globalMetrics.budget.v2027)} (${costBasisLabel})`}
              />

              <MetricCard
                title="Volume do Escopo"
                value={formatWeightKg(globalMetrics.volumeKg.v2027)}
                icon={Layers}
                accentColor="emerald"
                trend={{
                  value: `${formatDeltaPct(globalMetrics.volumeKg.pct)} vs Ano 2026`,
                  sentiment: globalMetrics.volumeKg.sentiment,
                }}
                subtitle={`${formatTons(globalMetrics.volumeKg.v2027)} • Base: ${formatTons(globalMetrics.volumeKg.v2026)}`}
              />

              <MetricCard
                title="Custo S/ Depreciação"
                value={formatUnitCurrency(globalNoDepMetrics.costPerKg.v2027, "kg")}
                icon={Package}
                accentColor="amber"
                trend={{
                  value: `${formatDeltaPct(globalNoDepMetrics.costPerKg.pct)} vs Ano 2026`,
                  sentiment: globalNoDepMetrics.costPerKg.sentiment,
                }}
                subtitle={`Base Ano 2026: ${formatUnitCurrency(globalNoDepMetrics.costPerKg.v2026, "kg")}`}
              />
            </div>

            <ExecutiveManualCard
              card={globalConsolidated}
              costBasis={costBasis}
              showTons={showTons}
              isHero
              editable={false}
            />
          </section>
        )}

        {/* OS 5 BOTÕES GRANDES DE NAVEGAÇÃO */}
        <section
          aria-label="Frentes Operacionais"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"
        >
          {EXECUTIVE_GROUPS.map((group) => {
            const Icon = GROUP_ICONS[group.key];
            const list = cardsByGroup[group.key] ?? [];
            const isSelected = selectedGroup === group.key;
            const filledCount = list.filter(
              (c) => computeExecutiveCardMetrics(c, costBasis).hasAnyData
            ).length;
            const total2027 = list.reduce(
              (sum, c) => sum + computeExecutiveCardMetrics(c, costBasis).budget.v2027,
              0
            );

            return (
              <button
                key={group.key}
                type="button"
                onClick={() => setSelectedGroup(group.key)}
                aria-pressed={isSelected}
                className={cn(
                  "text-left rounded-2xl p-4 border transition-all duration-150 cursor-pointer flex flex-col justify-between min-h-[126px] group",
                  isSelected
                    ? GROUP_ACTIVE_STYLES[group.key]
                    : "bg-white/95 hover:bg-white border-slate-200/90 hover:border-sky-300 shadow-sm hover:shadow-md text-slate-900"
                )}
              >
                <div className="flex items-start justify-between gap-2 w-full">
                  <div
                    className={cn(
                      "w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 transition-transform group-hover:scale-105",
                      isSelected
                        ? "bg-white/15 border-white/25 text-white"
                        : GROUP_IDLE_ICON_STYLES[group.key]
                    )}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <span
                    className={cn(
                      "px-2 py-0.5 rounded-full text-[10px] font-black border whitespace-nowrap",
                      isSelected
                        ? "bg-white/15 text-white border-white/25"
                        : filledCount > 0
                          ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                          : "bg-slate-100 text-slate-600 border-slate-200"
                    )}
                  >
                    {filledCount}/{list.length} {list.length === 1 ? "card" : "cards"}
                  </span>
                </div>

                <div className="mt-3">
                  <p
                    className={cn(
                      "font-heading font-black text-lg leading-tight",
                      isSelected ? "text-white" : "text-slate-950"
                    )}
                  >
                    {group.label}
                  </p>
                  <p
                    className={cn(
                      "text-[11px] font-semibold mt-0.5 line-clamp-2",
                      isSelected ? "text-white/80" : "text-slate-500"
                    )}
                  >
                    {group.shortSubtitle}
                  </p>
                </div>

                <div
                  className={cn(
                    "mt-2.5 pt-2 border-t text-[11px] font-black tabular-nums flex items-center justify-between",
                    isSelected
                      ? "border-white/15 text-white/95"
                      : "border-slate-100 text-slate-700"
                  )}
                >
                  <span className={isSelected ? "text-white/70 font-bold" : "text-slate-400 font-bold"}>
                    2027
                  </span>
                  <span>{total2027 > 0 ? formatCurrency(total2027, 0) : "A preencher"}</span>
                </div>
              </button>
            );
          })}
        </section>

        {/* Área de Cards do Grupo Selecionado */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-sky-700" />
              <h3 className="font-heading font-black text-base sm:text-lg text-slate-950">
                {activeGroupMeta.label}
              </h3>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-slate-200/80 text-slate-800">
                {activeGroupCards.length} {activeGroupCards.length === 1 ? "quadro" : "quadros"}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setBatchOpen(true)}
              className="inline-flex items-center gap-1.5 text-xs font-black text-sky-700 hover:text-sky-900 cursor-pointer"
            >
              <Table2 className="w-3.5 h-3.5" />
              <span>Alimentar {activeGroupMeta.label} em grade</span>
            </button>
          </div>

          {/* Consolidado do Grupo (quando o grupo possui 2+ cards) */}
          {activeGroupConsolidated && (
            <ExecutiveManualCard
              card={activeGroupConsolidated}
              costBasis={costBasis}
              showTons={showTons}
              isHero
              editable={false}
            />
          )}

          {/* Cards Individuais */}
          <div
            className={cn(
              "grid gap-4",
              activeGroupCards.length === 1
                ? "grid-cols-1 max-w-4xl"
                : "grid-cols-1 xl:grid-cols-2"
            )}
          >
            {activeGroupCards.map((card) => (
              <ExecutiveManualCard
                key={card.id}
                card={card}
                costBasis={costBasis}
                showTons={showTons}
                editable
                onSaveCard={async (payload) => persistCards([payload])}
              />
            ))}
          </div>
        </section>
      </main>

      {!isFullscreen && <AppFooter />}

      {batchOpen && (
        <ExecutiveBatchEditorModal
          open={batchOpen}
          cards={cards}
          activeGroup={selectedGroup}
          onClose={() => setBatchOpen(false)}
          onSaveBatch={persistCards}
        />
      )}
    </div>
  );
}
