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
  RefreshCw,
  Scale,
  Sprout,
  Users,
} from "lucide-react";
import { CostBasis, SessionUser } from "@/types/budget";
import {
  EXECUTIVE_GROUPS,
  ExecutiveGroupKey,
  ExecutiveManualCardRecord,
  ExecutiveManualCardUpsertInput,
  GROUP_VISUAL_THEMES,
  isTrabalhistaCard,
} from "@/types/executive-cards";
import {
  aggregateExecutiveCards,
  computeExecutiveCardMetrics,
  computeGlobalTotalsFromUnitCards,
} from "@/lib/budget/executive-cards";
import {
  formatCompactCurrency,
  formatCurrency,
  formatDeltaPct,
  formatUnitCurrency,
  formatWeightKg,
} from "@/lib/formatters";
import { AppHeader } from "@/components/navigation/app-header";
import { AppFooter } from "@/components/ui/footer";
import { MetricCard } from "@/components/ui/metric-card";
import { ExecutiveManualCard } from "@/components/resumo/executive-manual-card";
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

// Edição habilitada para os usuários em todos os cards (incluindo consolidados e campos calculados)
const RESUMO_EDITING_ENABLED = true;

function nearlyEqualAmount(a: number, b: number): boolean {
  return Math.abs(a - b) < 0.01;
}

function hasAnyRateOverride(card: ExecutiveManualCardRecord | null | undefined): boolean {
  if (!card) return false;
  return (
    card.cost_per_kg_2026_override != null ||
    card.cost_per_kg_2027_override != null ||
    card.cost_per_kg_excl_dep_2026_override != null ||
    card.cost_per_kg_excl_dep_2027_override != null
  );
}

export function ExecutiveResumoClient({ user, initialCards }: ExecutiveResumoClientProps) {
  const [cards, setCards] = useState<ExecutiveManualCardRecord[]>(initialCards);
  const [selectedGroup, setSelectedGroup] = useState<ExecutiveGroupKey>("implamerica");
  const [costBasis, setCostBasis] = useState<CostBasis>("total");
  const [includeTrabalhista, setIncludeTrabalhista] = useState<boolean>(false);
  const [showTons, setShowTons] = useState<boolean>(false);
  const [showGlobalConsolidated, setShowGlobalConsolidated] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const refreshLatestCards = async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/executive-cards", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { cards?: ExecutiveManualCardRecord[] };
        if (data.cards) {
          setCards(data.cards);
        }
      }
    } finally {
      setRefreshing(false);
    }
  };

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

  const unitCards = useMemo(
    () =>
      cards.filter(
        (c) =>
          c.card_scope !== "global" &&
          c.card_scope !== "group_consolidated" &&
          c.slug !== "consolidado-geral" &&
          !c.slug.startsWith("consolidated-")
      ),
    [cards]
  );

  const cardsByGroup = useMemo(() => {
    const map: Record<ExecutiveGroupKey, ExecutiveManualCardRecord[]> = {
      big_bag: [],
      implamerica: [],
      curitiba: [],
      xaxim: [],
      areas_apoio: [],
    };
    for (const c of unitCards) {
      if (map[c.group_key]) {
        map[c.group_key].push(c);
      }
    }
    return map;
  }, [unitCards]);

  const activeGroupMeta = useMemo(
    () => EXECUTIVE_GROUPS.find((g) => g.key === selectedGroup) ?? EXECUTIVE_GROUPS[0],
    [selectedGroup]
  );

  const activeGroupCards = useMemo(
    () => cardsByGroup[selectedGroup] ?? [],
    [cardsByGroup, selectedGroup]
  );

  const groupAutoConsolidated = useMemo(() => {
    const includedCards = activeGroupCards.filter(
      (c) => includeTrabalhista || !isTrabalhistaCard(c)
    );
    if (includedCards.length <= 1) return null;
    const hasEmp = includedCards.some((c) => c.metric_mode === "funcionario");
    const hasTon = includedCards.some((c) => c.metric_mode === "tonelada");
    return aggregateExecutiveCards(includedCards, {
      id: `consolidated-${selectedGroup}`,
      groupKey: selectedGroup,
      name: `Consolidado — ${activeGroupMeta.label}`,
      metricMode: hasTon ? "tonelada" : hasEmp ? "funcionario" : "none",
      badge2027: `2027: ${includedCards.length} unidades`,
      badge2026: "2026: Consolidado",
      includeTrabalhista,
    });
  }, [activeGroupCards, activeGroupMeta.label, includeTrabalhista, selectedGroup]);

  const savedGroupConsolidated = useMemo(() => {
    const targetSlug = `consolidated-${selectedGroup}`;
    return (
      cards.find(
        (c) =>
          c.slug === targetSlug ||
          (c.card_scope === "group_consolidated" && c.group_key === selectedGroup)
      ) ?? null
    );
  }, [cards, selectedGroup]);

  const activeGroupConsolidated = useMemo(() => {
    if (!groupAutoConsolidated) return null;
    if (savedGroupConsolidated?.manual_override) {
      return savedGroupConsolidated;
    }
    if (savedGroupConsolidated) {
      return {
        ...groupAutoConsolidated,
        id: savedGroupConsolidated.id,
        cost_per_kg_2026_override: savedGroupConsolidated.cost_per_kg_2026_override ?? null,
        cost_per_kg_2027_override: savedGroupConsolidated.cost_per_kg_2027_override ?? null,
        cost_per_kg_excl_dep_2026_override:
          savedGroupConsolidated.cost_per_kg_excl_dep_2026_override ?? null,
        cost_per_kg_excl_dep_2027_override:
          savedGroupConsolidated.cost_per_kg_excl_dep_2027_override ?? null,
        notes: savedGroupConsolidated.notes,
      };
    }
    return groupAutoConsolidated;
  }, [groupAutoConsolidated, savedGroupConsolidated]);

  const globalAutoTotals = useMemo(
    () => computeGlobalTotalsFromUnitCards(unitCards, { includeTrabalhista }),
    [unitCards, includeTrabalhista]
  );

  const savedGlobalCard = useMemo(
    () =>
      cards.find((c) => c.card_scope === "global" || c.slug === "consolidado-geral") ?? null,
    [cards]
  );

  const globalCard = useMemo<ExecutiveManualCardRecord>(() => {
    if (savedGlobalCard) {
      if (savedGlobalCard.manual_override) {
        return savedGlobalCard;
      }
      return {
        ...savedGlobalCard,
        budget_2027: globalAutoTotals.budget2027,
        budget_2026: globalAutoTotals.budget2026,
        depreciation_2027: globalAutoTotals.depreciation2027,
        depreciation_2026: globalAutoTotals.depreciation2026,
      };
    }
    return {
      id: "",
      group_key: "implamerica",
      slug: "consolidado-geral",
      name: "Consolidado Geral (Todos os 5 Grupos)",
      metric_mode: "tonelada",
      card_scope: "global",
      manual_override: false,
      budget_2027: globalAutoTotals.budget2027,
      budget_2026: globalAutoTotals.budget2026,
      depreciation_2027: globalAutoTotals.depreciation2027,
      depreciation_2026: globalAutoTotals.depreciation2026,
      volume_kg_2027: 0,
      volume_kg_2026: 0,
      employee_cost_2027: 0,
      employee_cost_2026: 0,
      badge_2027: "2027: Orçado",
      badge_2026: "2026: Real. + Proj.",
      notes: null,
      sort_order: 1,
      is_active: true,
    };
  }, [savedGlobalCard, globalAutoTotals]);

  const globalMetrics = useMemo(
    () => computeExecutiveCardMetrics(globalCard, costBasis),
    [globalCard, costBasis]
  );

  const globalNoDepMetrics = useMemo(
    () => computeExecutiveCardMetrics(globalCard, "excl_depreciation"),
    [globalCard]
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
        isFullscreen && "bg-[#EEF3FB] overflow-y-auto"
      )}
    >
      {!isFullscreen && <AppHeader user={user} />}

      <main
        className={cn(
          "flex-1 w-full mx-auto px-3 sm:px-6 lg:px-8 space-y-6 transition-all",
          isFullscreen ? "max-w-[1600px] py-4" : "max-w-[1440px] py-6"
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

            {/* Sem / c/ Trabalhista */}
            <div
              className="inline-flex rounded-full bg-slate-100 p-1 border border-slate-300"
              role="group"
              aria-label="Incluir Reclamatória Trabalhista nos totais"
            >
              <button
                type="button"
                onClick={() => setIncludeTrabalhista(false)}
                className={cn(
                  "px-3 py-1.5 rounded-full text-xs font-black transition-all cursor-pointer",
                  !includeTrabalhista
                    ? "bg-slate-900 text-white shadow-xs"
                    : "text-slate-700 hover:text-slate-950"
                )}
              >
                Sem Trabalhista
              </button>
              <button
                type="button"
                onClick={() => setIncludeTrabalhista(true)}
                className={cn(
                  "px-3 py-1.5 rounded-full text-xs font-black transition-all cursor-pointer",
                  includeTrabalhista
                    ? "bg-violet-600 text-white shadow-xs"
                    : "text-slate-700 hover:text-slate-950"
                )}
                title="Contabilizar o card Investimento e melhoria/Reclamatória Trabalhista nos totalizadores"
              >
                c/ Trabalhista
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

            {/* Atualizar Dados */}
            <button
              type="button"
              onClick={() => {
                void refreshLatestCards();
              }}
              disabled={refreshing}
              className="glossy-pill glossy-pill-white px-3 py-2 text-xs gap-1.5 cursor-pointer disabled:opacity-60"
              title="Sincronizar últimos dados salvos pelos usuários"
            >
              <RefreshCw className={cn("w-3.5 h-3.5 text-slate-700", refreshing && "animate-spin")} />
              <span className="hidden sm:inline">Atualizar</span>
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

        {/* KPIs Executivos + Consolidado Geral (editável manualmente) */}
        {showGlobalConsolidated && (
          <section className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5">
              <MetricCard
                title="Custo Médio (R$/kg)"
                value={
                  globalMetrics.costPerKg.v2027 !== null
                    ? formatUnitCurrency(globalMetrics.costPerKg.v2027, "kg")
                    : "-"
                }
                icon={Scale}
                accentColor="cyan"
                trend={{
                  value: `${formatDeltaPct(globalMetrics.costPerKg.pct)} vs Ano 2026`,
                  sentiment: globalMetrics.costPerKg.sentiment,
                }}
                subtitle={`${costBasisLabel} • Base: ${
                  globalMetrics.costPerKg.v2026 !== null
                    ? formatUnitCurrency(globalMetrics.costPerKg.v2026, "kg")
                    : "-"
                }`}
              />

              <MetricCard
                title="Gasto Consolidado"
                value={
                  globalMetrics.budget.v2027 > 0
                    ? formatCompactCurrency(globalMetrics.budget.v2027)
                    : "-"
                }
                icon={DollarSign}
                accentColor="violet"
                trend={{
                  value: `${formatDeltaPct(globalMetrics.budget.pct)} vs Ano 2026`,
                  sentiment: globalMetrics.budget.sentiment,
                }}
                subtitle={`Base Ano 2026: ${
                  globalMetrics.budget.v2026 > 0
                    ? formatCurrency(globalMetrics.budget.v2026, 0)
                    : "-"
                }`}
              />

              <MetricCard
                title="Volume do Escopo"
                value={
                  globalMetrics.volumeKg.v2027 > 0
                    ? formatWeightKg(globalMetrics.volumeKg.v2027)
                    : "-"
                }
                icon={Layers}
                accentColor="emerald"
                trend={{
                  value: `${formatDeltaPct(globalMetrics.volumeKg.pct)} vs Ano 2026`,
                  sentiment: globalMetrics.volumeKg.sentiment,
                }}
                subtitle={`Base Ano 2026: ${
                  globalMetrics.volumeKg.v2026 > 0
                    ? formatWeightKg(globalMetrics.volumeKg.v2026)
                    : "-"
                }`}
              />

              <MetricCard
                title="Custo S/ Depreciação"
                value={
                  globalNoDepMetrics.costPerKg.v2027 !== null
                    ? formatUnitCurrency(globalNoDepMetrics.costPerKg.v2027, "kg")
                    : "-"
                }
                icon={Package}
                accentColor="amber"
                trend={{
                  value: `${formatDeltaPct(globalNoDepMetrics.costPerKg.pct)} vs Ano 2026`,
                  sentiment: globalNoDepMetrics.costPerKg.sentiment,
                }}
                subtitle={`Base Ano 2026: ${
                  globalNoDepMetrics.costPerKg.v2026 !== null
                    ? formatUnitCurrency(globalNoDepMetrics.costPerKg.v2026, "kg")
                    : "-"
                }`}
              />
            </div>

            <ExecutiveManualCard
              key={globalCard.slug}
              card={globalCard}
              costBasis={costBasis}
              showTons={showTons}
              isHero
              editable={RESUMO_EDITING_ENABLED}
              statusBadge={
                savedGlobalCard?.manual_override
                  ? { label: "Editado manualmente", active: true }
                  : undefined
              }
              onSaveCard={async (payload) => {
                const matchesAutoTotals =
                  nearlyEqualAmount(payload.budget_2027, globalAutoTotals.budget2027) &&
                  nearlyEqualAmount(payload.budget_2026, globalAutoTotals.budget2026) &&
                  nearlyEqualAmount(payload.depreciation_2027, globalAutoTotals.depreciation2027) &&
                  nearlyEqualAmount(payload.depreciation_2026, globalAutoTotals.depreciation2026);
                await persistCards([
                  {
                    ...payload,
                    id: savedGlobalCard?.id || undefined,
                    slug: "consolidado-geral",
                    card_scope: "global",
                    manual_override: !matchesAutoTotals,
                  },
                ]);
              }}
              onRestoreAuto={
                savedGlobalCard?.manual_override || hasAnyRateOverride(savedGlobalCard)
                  ? async () =>
                      persistCards([
                        {
                          ...globalCard,
                          id: savedGlobalCard?.id || undefined,
                          slug: "consolidado-geral",
                          card_scope: "global",
                          manual_override: false,
                          budget_2027: globalAutoTotals.budget2027,
                          budget_2026: globalAutoTotals.budget2026,
                          depreciation_2027: globalAutoTotals.depreciation2027,
                          depreciation_2026: globalAutoTotals.depreciation2026,
                          cost_per_kg_2026_override: null,
                          cost_per_kg_2027_override: null,
                          cost_per_kg_excl_dep_2026_override: null,
                          cost_per_kg_excl_dep_2027_override: null,
                        },
                      ])
                  : undefined
              }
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
              (sum, c) =>
                !includeTrabalhista && isTrabalhistaCard(c)
                  ? sum
                  : sum +
                    computeExecutiveCardMetrics(c, costBasis).budget.v2027 +
                    (c.support_areas_2027 ?? 0) +
                    (c.reclamatoria_2027 ?? 0),
              0
            );

            return (
              <button
                key={group.key}
                type="button"
                onClick={() => setSelectedGroup(group.key)}
                aria-pressed={isSelected}
                className={cn(
                  "text-left rounded-[22px] p-4 border transition-all duration-200 cursor-pointer flex flex-col justify-between min-h-[126px] group",
                  isSelected
                    ? GROUP_VISUAL_THEMES[group.key].activeCard
                    : "bg-white/70 backdrop-blur-xl hover:bg-white/88 border-white/85 hover:border-sky-300/80 shadow-[0_18px_40px_-14px_rgba(10,29,78,0.12)] hover:-translate-y-0.5 text-[#081940]"
                )}
              >
                <div className="flex items-start justify-between gap-2 w-full">
                  <div
                    className={cn(
                      "w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 transition-transform group-hover:scale-105",
                      isSelected
                        ? "bg-white/15 border-white/25 text-white"
                        : GROUP_VISUAL_THEMES[group.key].idleIcon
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
          </div>

          {/* Consolidado do Grupo (quando o grupo possui 2+ cards) */}
          {activeGroupConsolidated && groupAutoConsolidated && (
            <ExecutiveManualCard
              key={activeGroupConsolidated.slug}
              card={activeGroupConsolidated}
              costBasis={costBasis}
              showTons={showTons}
              isHero
              heroCardClassName={GROUP_VISUAL_THEMES[selectedGroup].consolidatedCard}
              heroHeaderClassName={GROUP_VISUAL_THEMES[selectedGroup].consolidatedHeader}
              heroIconClassName={GROUP_VISUAL_THEMES[selectedGroup].consolidatedIcon}
              editable={RESUMO_EDITING_ENABLED}
              statusBadge={
                savedGroupConsolidated?.manual_override
                  ? { label: "Editado manualmente", active: true }
                  : undefined
              }
              onSaveCard={async (payload) => {
                const matchesAutoTotals =
                  nearlyEqualAmount(payload.budget_2027, groupAutoConsolidated.budget_2027) &&
                  nearlyEqualAmount(payload.budget_2026, groupAutoConsolidated.budget_2026) &&
                  nearlyEqualAmount(
                    payload.depreciation_2027,
                    groupAutoConsolidated.depreciation_2027
                  ) &&
                  nearlyEqualAmount(
                    payload.depreciation_2026,
                    groupAutoConsolidated.depreciation_2026
                  ) &&
                  nearlyEqualAmount(payload.volume_kg_2027, groupAutoConsolidated.volume_kg_2027) &&
                  nearlyEqualAmount(payload.volume_kg_2026, groupAutoConsolidated.volume_kg_2026) &&
                  nearlyEqualAmount(
                    payload.employee_cost_2027,
                    groupAutoConsolidated.employee_cost_2027
                  ) &&
                  nearlyEqualAmount(
                    payload.employee_cost_2026,
                    groupAutoConsolidated.employee_cost_2026
                  );
                await persistCards([
                  {
                    ...payload,
                    id: savedGroupConsolidated?.id || undefined,
                    group_key: selectedGroup,
                    slug: `consolidated-${selectedGroup}`,
                    card_scope: "group_consolidated",
                    manual_override: !matchesAutoTotals,
                    sort_order: savedGroupConsolidated?.sort_order ?? 5,
                  },
                ]);
              }}
              onRestoreAuto={
                savedGroupConsolidated?.manual_override ||
                hasAnyRateOverride(savedGroupConsolidated)
                  ? async () =>
                      persistCards([
                        {
                          ...groupAutoConsolidated,
                          id: savedGroupConsolidated?.id || undefined,
                          group_key: selectedGroup,
                          slug: `consolidated-${selectedGroup}`,
                          card_scope: "group_consolidated",
                          manual_override: false,
                          cost_per_kg_2026_override: null,
                          cost_per_kg_2027_override: null,
                          cost_per_kg_excl_dep_2026_override: null,
                          cost_per_kg_excl_dep_2027_override: null,
                          sort_order: savedGroupConsolidated?.sort_order ?? 5,
                        },
                      ])
                  : undefined
              }
            />
          )}

          {/* Cards Individuais */}
          <div
            className={cn(
              "grid gap-4",
              activeGroupCards.length === 1
                ? "grid-cols-1 max-w-4xl"
                : "grid-cols-1 lg:grid-cols-2"
            )}
          >
            {activeGroupCards.map((card) => (
              <ExecutiveManualCard
                key={card.id}
                card={card}
                costBasis={costBasis}
                showTons={showTons}
                editable={RESUMO_EDITING_ENABLED}
                statusBadge={
                  isTrabalhistaCard(card)
                    ? includeTrabalhista
                      ? { label: "c/ Trabalhista (nos totais)", active: true }
                      : { label: "Fora dos totais (ative c/ Trabalhista)", active: false }
                    : undefined
                }
                onSaveCard={async (payload) => persistCards([payload])}
                onRestoreAuto={
                  hasAnyRateOverride(card)
                    ? async () =>
                        persistCards([
                          {
                            ...card,
                            cost_per_kg_2026_override: null,
                            cost_per_kg_2027_override: null,
                            cost_per_kg_excl_dep_2026_override: null,
                            cost_per_kg_excl_dep_2027_override: null,
                          },
                        ])
                    : undefined
                }
              />
            ))}
          </div>
        </section>
      </main>

      {!isFullscreen && <AppFooter />}
    </div>
  );
}
