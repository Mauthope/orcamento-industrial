"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Building2,
  CheckCircle2,
  Cog,
  DollarSign,
  Factory,
  GitCompare,
  Layers,
  Maximize2,
  Minimize2,
  Package,
  Presentation,
  RefreshCw,
  Scale,
  Sprout,
  Users,
} from "lucide-react";
import { CostBasis, SessionUser } from "@/types/budget";
import {
  EXECUTIVE_GROUPS,
  ExecutiveCardBaselineSnapshot,
  ExecutiveGroupKey,
  ExecutiveManualCardRecord,
  ExecutiveManualCardUpsertInput,
  GROUP_VISUAL_THEMES,
  isTrabalhistaCard,
} from "@/types/executive-cards";
import {
  computeExecutiveCardMetrics,
  isUnitExecutiveCard,
  resolveGlobalConsolidatedCard,
  resolveGroupConsolidatedCard,
} from "@/lib/budget/executive-cards";
import { canEditResumoUnitGroup, RESUMO_EDITING_ENABLED } from "@/lib/budget/editing-flags";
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
  baselineSnapshot?: ExecutiveCardBaselineSnapshot | null;
}

const GROUP_ICONS: Record<ExecutiveGroupKey, React.ComponentType<{ className?: string }>> = {
  big_bag: Package,
  implamerica: Factory,
  curitiba: Sprout,
  xaxim: Cog,
  areas_apoio: Users,
};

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

function makeZeroedBaselineCard(card: ExecutiveManualCardRecord): ExecutiveManualCardRecord {
  return {
    ...card,
    budget_2027: 0,
    budget_2026: 0,
    support_areas_2027: 0,
    support_areas_2026: 0,
    reclamatoria_2027: 0,
    reclamatoria_2026: 0,
    depreciation_2027: 0,
    depreciation_2026: 0,
    volume_kg_2027: 0,
    volume_kg_2026: 0,
    employee_cost_2027: 0,
    employee_cost_2026: 0,
    cost_per_kg_2026_override: null,
    cost_per_kg_2027_override: null,
    cost_per_kg_excl_dep_2026_override: null,
    cost_per_kg_excl_dep_2027_override: null,
  };
}

function buildResumoViewData(
  sourceCards: ExecutiveManualCardRecord[],
  selectedGroup: ExecutiveGroupKey,
  includeTrabalhista: boolean
) {
  const unitCards = sourceCards.filter(isUnitExecutiveCard);
  const unitCardsBySlug = new Map<string, ExecutiveManualCardRecord>();
  const cardsByGroup: Record<ExecutiveGroupKey, ExecutiveManualCardRecord[]> = {
    big_bag: [],
    implamerica: [],
    curitiba: [],
    xaxim: [],
    areas_apoio: [],
  };

  for (const card of unitCards) {
    unitCardsBySlug.set(card.slug, card);
    if (cardsByGroup[card.group_key]) {
      cardsByGroup[card.group_key].push(card);
    }
  }

  const activeGroupCards = cardsByGroup[selectedGroup] ?? [];
  const targetGroupSlug = `consolidated-${selectedGroup}`;
  const savedGroupConsolidated =
    sourceCards.find(
      (c) =>
        c.slug === targetGroupSlug ||
        (c.card_scope === "group_consolidated" && c.group_key === selectedGroup)
    ) ?? null;

  const { autoCard: groupAutoConsolidated, effectiveCard: activeGroupConsolidated } =
    resolveGroupConsolidatedCard(
      selectedGroup,
      activeGroupCards,
      savedGroupConsolidated,
      includeTrabalhista
    );

  const savedGlobalCard =
    sourceCards.find((c) => c.card_scope === "global" || c.slug === "consolidado-geral") ?? null;
  const { autoTotals: globalAutoTotals, globalCard } = resolveGlobalConsolidatedCard(
    unitCards,
    savedGlobalCard,
    includeTrabalhista
  );

  return {
    unitCards,
    unitCardsBySlug,
    cardsByGroup,
    activeGroupCards,
    savedGroupConsolidated,
    groupAutoConsolidated,
    activeGroupConsolidated,
    savedGlobalCard,
    globalAutoTotals,
    globalCard,
  };
}

export function ExecutiveResumoClient({
  user,
  initialCards,
  baselineSnapshot = null,
}: ExecutiveResumoClientProps) {
  const [cards, setCards] = useState<ExecutiveManualCardRecord[]>(initialCards);
  const [selectedGroup, setSelectedGroup] = useState<ExecutiveGroupKey>("implamerica");
  const [costBasis, setCostBasis] = useState<CostBasis>("total");
  const [includeTrabalhista, setIncludeTrabalhista] = useState<boolean>(false);
  const [showTons, setShowTons] = useState<boolean>(false);
  const [showGlobalConsolidated, setShowGlobalConsolidated] = useState<boolean>(true);
  const [showComparativo, setShowComparativo] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [presentationMode, setPresentationMode] = useState<boolean>(false);
  const [expandedCardKey, setExpandedCardKey] = useState<string | null>(null);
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
      if (e.key === "Escape") {
        if (expandedCardKey !== null) {
          setExpandedCardKey(null);
          return;
        }
        if (!document.fullscreenElement) {
          setIsFullscreen(false);
        }
      }
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [expandedCardKey]);

  const enterFullscreen = async () => {
    setIsFullscreen(true);
    const el = containerRef.current;
    if (el?.requestFullscreen && !document.fullscreenElement) {
      await el.requestFullscreen().catch(() => {
        // Fallback: mesmo sem Fullscreen nativo, oculta header/footer
      });
    }
  };

  const exitFullscreen = async () => {
    setIsFullscreen(false);
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
    }
  };

  const toggleFullscreen = async () => {
    if (isFullscreen || document.fullscreenElement) {
      await exitFullscreen();
      return;
    }
    await enterFullscreen();
  };

  const togglePresentationMode = async () => {
    if (presentationMode) {
      setPresentationMode(false);
      setExpandedCardKey(null);
      await exitFullscreen();
      return;
    }
    setPresentationMode(true);
    setExpandedCardKey(null);
    await enterFullscreen();
  };

  const toggleExpandCard = (cardKey: string) => {
    if (!presentationMode) return;
    setExpandedCardKey((prev) => (prev === cardKey ? null : cardKey));
  };

  const activeGroupMeta = useMemo(
    () => EXECUTIVE_GROUPS.find((g) => g.key === selectedGroup) ?? EXECUTIVE_GROUPS[0],
    [selectedGroup]
  );

  const liveView = useMemo(
    () => buildResumoViewData(cards, selectedGroup, includeTrabalhista),
    [cards, selectedGroup, includeTrabalhista]
  );

  const baselineView = useMemo(
    () =>
      showComparativo && baselineSnapshot
        ? buildResumoViewData(baselineSnapshot.cards, selectedGroup, includeTrabalhista)
        : null,
    [showComparativo, baselineSnapshot, selectedGroup, includeTrabalhista]
  );

  const {
    cardsByGroup,
    activeGroupCards,
    savedGroupConsolidated,
    groupAutoConsolidated,
    activeGroupConsolidated,
    savedGlobalCard,
    globalAutoTotals,
    globalCard,
  } = liveView;

  const expandedCardConfig = useMemo(() => {
    if (!presentationMode || !expandedCardKey) return null;

    if (expandedCardKey === "global") {
      return {
        card: globalCard,
        baselineCard: baselineView?.globalCard ?? null,
        showSavepointVariance: true,
        isHero: true,
        statusBadge: savedGlobalCard?.manual_override
          ? { label: "Editado manualmente", active: true }
          : undefined,
      };
    }

    if (expandedCardKey === "group-consolidated" && activeGroupConsolidated) {
      return {
        card: activeGroupConsolidated,
        baselineCard: baselineView?.activeGroupConsolidated ?? null,
        showSavepointVariance: true,
        isHero: true,
        heroCardClassName: GROUP_VISUAL_THEMES[selectedGroup].consolidatedCard,
        heroHeaderClassName: GROUP_VISUAL_THEMES[selectedGroup].consolidatedHeader,
        heroIconClassName: GROUP_VISUAL_THEMES[selectedGroup].consolidatedIcon,
        statusBadge: savedGroupConsolidated?.manual_override
          ? { label: "Editado manualmente", active: true }
          : undefined,
      };
    }

    if (expandedCardKey.startsWith("unit:")) {
      const targetSlug = expandedCardKey.slice(5);
      const unitCard = activeGroupCards.find((c) => c.slug === targetSlug);
      if (!unitCard) return null;
      return {
        card: unitCard,
        baselineCard: baselineView
          ? (baselineView.unitCardsBySlug.get(unitCard.slug) ?? makeZeroedBaselineCard(unitCard))
          : null,
        showSavepointVariance: !activeGroupConsolidated,
        isHero: false,
        statusBadge: isTrabalhistaCard(unitCard)
          ? includeTrabalhista
            ? { label: "c/ Trabalhista (nos totais)", active: true }
            : { label: "Fora dos totais (ative c/ Trabalhista)", active: false }
          : undefined,
      };
    }

    return null;
  }, [
    presentationMode,
    expandedCardKey,
    globalCard,
    baselineView,
    savedGlobalCard,
    activeGroupConsolidated,
    selectedGroup,
    savedGroupConsolidated,
    activeGroupCards,
    includeTrabalhista,
  ]);

  const globalMetrics = useMemo(
    () => computeExecutiveCardMetrics(globalCard, costBasis),
    [globalCard, costBasis]
  );

  const globalNoDepMetrics = useMemo(
    () => computeExecutiveCardMetrics(globalCard, "excl_depreciation"),
    [globalCard]
  );

  const baselineGlobalMetrics = useMemo(
    () =>
      baselineView
        ? computeExecutiveCardMetrics(baselineView.globalCard, costBasis)
        : null,
    [baselineView, costBasis]
  );

  const baselineGlobalNoDepMetrics = useMemo(
    () =>
      baselineView
        ? computeExecutiveCardMetrics(baselineView.globalCard, "excl_depreciation")
        : null,
    [baselineView]
  );

  const computeGroupTotal2027 = (list: ExecutiveManualCardRecord[]) =>
    list.reduce(
      (sum, c) =>
        !includeTrabalhista && isTrabalhistaCard(c)
          ? sum
          : sum +
            computeExecutiveCardMetrics(c, costBasis).budget.v2027 +
            (c.support_areas_2027 ?? 0) +
            (c.reclamatoria_2027 ?? 0),
      0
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
        <section className="chrome-card px-4 sm:px-5 py-3 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Filtros de base */}
            <div className="flex flex-wrap items-center gap-2">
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
            </div>

            {/* Ações e visualizações */}
            <div className="flex flex-wrap items-center gap-2">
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

            {/* Comparativo Savepoint */}
            <button
              type="button"
              onClick={() => {
                if (baselineSnapshot) {
                  setShowComparativo((prev) => !prev);
                }
              }}
              disabled={!baselineSnapshot}
              aria-pressed={showComparativo}
              title={
                baselineSnapshot
                  ? showComparativo
                    ? `Ocultar números do ${baselineSnapshot.label}`
                    : `Exibir números do ${baselineSnapshot.label} junto aos valores atuais`
                  : "Savepoint comparativo não disponível no momento"
              }
              className={cn(
                "glossy-pill px-3.5 py-2 text-xs gap-1.5 cursor-pointer",
                showComparativo ? "glossy-pill-amber" : "glossy-pill-white"
              )}
            >
              <GitCompare
                className={cn(
                  "w-3.5 h-3.5",
                  showComparativo ? "text-white" : "text-[#C2410C]"
                )}
              />
              <span>Comparativo</span>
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

            {/* Modo Apresentação (otimizado + tela cheia) */}
            <button
              type="button"
              onClick={() => {
                void togglePresentationMode();
              }}
              className={cn(
                "glossy-pill px-3.5 py-2 text-xs gap-1.5 cursor-pointer",
                presentationMode ? "glossy-pill-blue" : "glossy-pill-white"
              )}
              title={
                presentationMode
                  ? "Desativar Modo Apresentação e voltar à visualização completa"
                  : "Ativar Modo Apresentação (tela cheia, R$/kg em destaque, fontes maiores e clique para ampliar quadros)"
              }
              aria-pressed={presentationMode}
            >
              <Presentation
                className={cn(
                  "w-4 h-4",
                  presentationMode ? "text-white" : "text-[#2563EB]"
                )}
              />
              <span>{presentationMode ? "Sair Apresentação" : "Modo Apresentação"}</span>
            </button>

            {/* Tela Cheia (apenas expande tela mantendo layout atual) */}
            <button
              type="button"
              onClick={() => {
                void toggleFullscreen();
              }}
              className={cn(
                "glossy-pill px-3.5 py-2 text-xs gap-1.5 cursor-pointer",
                isFullscreen && !presentationMode ? "glossy-pill-navy" : "glossy-pill-white"
              )}
              title={isFullscreen ? "Sair da tela cheia (Esc)" : "Expandir apenas em tela cheia"}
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
          </div>

          {(presentationMode || (showComparativo && baselineSnapshot) || feedbackMsg) && (
            <div className="flex items-center gap-2 flex-wrap pt-0.5 border-t border-slate-200/70">
              {presentationMode && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-blue-50 text-[#1D4ED8] border border-blue-300">
                  <Presentation className="w-3.5 h-3.5" />
                  Modo Apresentação ativo • R$/kg em 1º • Clique em qualquer quadro para ampliar
                </span>
              )}
              {showComparativo && baselineSnapshot && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-orange-50 text-[#C2410C] border border-orange-300">
                  <span className="h-2 w-2 rounded-full bg-[#EA580C]" />
                  Comparativo ativo • Laranja = {baselineSnapshot.label} • Verde/Vermelho (consolidados / Implamerica) = Savepoint − Atual
                </span>
              )}
              {feedbackMsg && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-100 text-emerald-900 border border-emerald-300">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {feedbackMsg}
                </span>
              )}
            </div>
          )}
        </section>

        {/* KPIs Executivos + Consolidado Geral (editável manualmente) */}
        {showGlobalConsolidated && (
          <section className="space-y-4">
            <div
              className={cn(
                "grid gap-4 sm:gap-5",
                presentationMode
                  ? "grid-cols-1 md:grid-cols-3"
                  : "grid-cols-1 sm:grid-cols-2 xl:grid-cols-4"
              )}
            >
              <MetricCard
                title="Custo Médio (R$/kg)"
                presentationMode={presentationMode}
                value={
                  globalMetrics.costPerKg.v2027 !== null
                    ? formatUnitCurrency(globalMetrics.costPerKg.v2027, "kg")
                    : "-"
                }
                comparisonText={
                  baselineGlobalMetrics
                    ? baselineGlobalMetrics.costPerKg.v2027 !== null
                      ? formatUnitCurrency(baselineGlobalMetrics.costPerKg.v2027, "kg")
                      : "-"
                    : undefined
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
                presentationMode={presentationMode}
                value={
                  globalMetrics.budget.v2027 > 0
                    ? formatCompactCurrency(globalMetrics.budget.v2027)
                    : "-"
                }
                comparisonText={
                  baselineGlobalMetrics
                    ? baselineGlobalMetrics.budget.v2027 > 0
                      ? formatCompactCurrency(baselineGlobalMetrics.budget.v2027)
                      : "-"
                    : undefined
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
                presentationMode={presentationMode}
                value={
                  globalMetrics.volumeKg.v2027 > 0
                    ? formatWeightKg(globalMetrics.volumeKg.v2027)
                    : "-"
                }
                comparisonText={
                  baselineGlobalMetrics
                    ? baselineGlobalMetrics.volumeKg.v2027 > 0
                      ? formatWeightKg(baselineGlobalMetrics.volumeKg.v2027)
                      : "-"
                    : undefined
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

              {!presentationMode && (
                <MetricCard
                  title="Custo S/ Depreciação"
                  value={
                    globalNoDepMetrics.costPerKg.v2027 !== null
                      ? formatUnitCurrency(globalNoDepMetrics.costPerKg.v2027, "kg")
                      : "-"
                  }
                  comparisonText={
                    baselineGlobalNoDepMetrics
                      ? baselineGlobalNoDepMetrics.costPerKg.v2027 !== null
                        ? formatUnitCurrency(baselineGlobalNoDepMetrics.costPerKg.v2027, "kg")
                        : "-"
                      : undefined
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
              )}
            </div>

            <ExecutiveManualCard
              key={globalCard.slug}
              card={globalCard}
              baselineCard={baselineView?.globalCard ?? null}
              showSavepointVariance
              presentationMode={presentationMode}
              onToggleExpand={presentationMode ? () => toggleExpandCard("global") : undefined}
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
            const total2027 = computeGroupTotal2027(list);
            const baselineTotal2027 = baselineView
              ? computeGroupTotal2027(baselineView.cardsByGroup[group.key] ?? [])
              : null;

            return (
              <button
                key={group.key}
                type="button"
                onClick={() => {
                  setSelectedGroup(group.key);
                  setExpandedCardKey(null);
                }}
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
                      "font-heading font-black leading-tight",
                      presentationMode ? "text-xl" : "text-lg",
                      isSelected ? "text-white" : "text-slate-950"
                    )}
                  >
                    {group.label}
                  </p>
                  {!presentationMode && (
                    <p
                      className={cn(
                        "text-[11px] font-semibold mt-0.5 line-clamp-2",
                        isSelected ? "text-white/80" : "text-slate-500"
                      )}
                    >
                      {group.shortSubtitle}
                    </p>
                  )}
                </div>

                <div
                  className={cn(
                    "mt-2.5 pt-2 border-t font-black font-sans tabular-nums lining-nums flex items-start justify-between gap-2",
                    presentationMode ? "text-sm" : "text-[11px]",
                    isSelected
                      ? "border-white/15 text-white/95"
                      : "border-slate-100 text-slate-700"
                  )}
                >
                  <span className={isSelected ? "text-white/70 font-bold" : "text-slate-400 font-bold"}>
                    2027
                  </span>
                  <div className="text-right">
                    <div>{total2027 > 0 ? formatCurrency(total2027, 0) : "A preencher"}</div>
                    {baselineTotal2027 !== null && (
                      <div
                        className={cn(
                          "text-[11px] font-bold font-sans tabular-nums lining-nums leading-tight mt-0.5",
                          isSelected ? "text-amber-200" : "text-[#C2410C]"
                        )}
                        title="Total 2027 salvo no Savepoint"
                      >
                        {baselineTotal2027 > 0 ? formatCurrency(baselineTotal2027, 0) : "R$ 0"}
                      </div>
                    )}
                  </div>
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
              baselineCard={baselineView?.activeGroupConsolidated ?? null}
              showSavepointVariance
              presentationMode={presentationMode}
              onToggleExpand={
                presentationMode ? () => toggleExpandCard("group-consolidated") : undefined
              }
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
                ? presentationMode
                  ? "grid-cols-1"
                  : "grid-cols-1 max-w-4xl"
                : "grid-cols-1 lg:grid-cols-2"
            )}
          >
            {activeGroupCards.map((card) => (
              <ExecutiveManualCard
                key={card.id}
                card={card}
                baselineCard={
                  baselineView
                    ? (baselineView.unitCardsBySlug.get(card.slug) ?? makeZeroedBaselineCard(card))
                    : null
                }
                showSavepointVariance={!activeGroupConsolidated}
                presentationMode={presentationMode}
                isFullWidth={activeGroupCards.length === 1}
                onToggleExpand={
                  presentationMode ? () => toggleExpandCard(`unit:${card.slug}`) : undefined
                }
                costBasis={costBasis}
                showTons={showTons}
                editable={canEditResumoUnitGroup(card.group_key)}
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

      {/* Overlay Spotlight para quadro expandido no Modo Apresentação */}
      {presentationMode && expandedCardConfig && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Visualização ampliada: ${expandedCardConfig.card.name}`}
          onClick={() => setExpandedCardKey(null)}
          className="fixed inset-0 z-50 bg-[#DDE9F8]/80 backdrop-blur-md flex flex-col items-center justify-center p-3 sm:p-6 overflow-y-auto overscroll-contain animate-in fade-in duration-150"
        >
          <div
            className="w-[95vw] max-w-[1380px] my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <ExecutiveManualCard
              card={expandedCardConfig.card}
              baselineCard={expandedCardConfig.baselineCard}
              showSavepointVariance={expandedCardConfig.showSavepointVariance}
              isHero={expandedCardConfig.isHero}
              heroCardClassName={expandedCardConfig.heroCardClassName}
              heroHeaderClassName={expandedCardConfig.heroHeaderClassName}
              heroIconClassName={expandedCardConfig.heroIconClassName}
              statusBadge={expandedCardConfig.statusBadge}
              presentationMode
              isExpanded
              onToggleExpand={() => setExpandedCardKey(null)}
              costBasis={costBasis}
              showTons={showTons}
              editable={false}
            />
          </div>
          <p className="mt-4 text-center text-xs sm:text-sm font-extrabold text-[#0F2B7B] bg-white/90 px-4 py-1.5 rounded-full border border-sky-200/90 shadow-xs select-none">
            Clique novamente no quadro, fora dele ou pressione Esc para voltar ao lugar
          </p>
        </div>
      )}
    </div>
  );
}
