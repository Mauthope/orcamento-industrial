"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Cog,
  DollarSign,
  Factory,
  GitCompareArrows,
  Layers,
  Maximize2,
  Minimize2,
  Package,
  RefreshCw,
  Scale,
  Sprout,
  TrendingUp,
  Users,
} from "lucide-react";
import { SessionUser } from "@/types/budget";
import { EXECUTIVE_GROUPS, ExecutiveGroupKey } from "@/types/executive-cards";
import {
  ComparativeCardRecord,
  ComparativeCardUpsertInput,
} from "@/types/comparative-cards";
import {
  aggregateComparativeCards,
  computeComparativeCard,
} from "@/lib/budget/comparative-cards";
import { formatCurrency, formatTons, formatWeightKg } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import { AppHeader } from "@/components/navigation/app-header";
import { AppFooter } from "@/components/ui/footer";
import { MetricCard } from "@/components/ui/metric-card";
import { ComparativeCard } from "@/components/comparativo/comparative-card";

interface ComparativeClientProps {
  user: SessionUser;
  initialCards: ComparativeCardRecord[];
}

const GROUP_ICONS: Record<ExecutiveGroupKey, typeof Package> = {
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

function formatTrendPct(pct: number | null): string {
  if (pct === null || !Number.isFinite(pct)) return "-";
  const val = pct * 100;
  return `${val > 0 ? "+" : ""}${val.toFixed(2).replace(".", ",")}%`;
}

function formatRateValue(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return "-";
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val);
}

export function ComparativeClient({ user, initialCards }: ComparativeClientProps) {
  const [cards, setCards] = useState<ComparativeCardRecord[]>(initialCards);
  const [selectedGroup, setSelectedGroup] = useState<ExecutiveGroupKey>("implamerica");
  const [showTons, setShowTons] = useState<boolean>(false);
  const [showGlobalConsolidated, setShowGlobalConsolidated] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const refreshLatestCards = async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/comparative-cards", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { cards?: ComparativeCardRecord[] };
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
        await document.exitFullscreen().catch(() => undefined);
      }
      return;
    }

    setIsFullscreen(true);
    if (containerRef.current?.requestFullscreen) {
      await containerRef.current.requestFullscreen().catch(() => undefined);
    }
  };

  const activeGroupMeta = useMemo(
    () => EXECUTIVE_GROUPS.find((g) => g.key === selectedGroup) ?? EXECUTIVE_GROUPS[0],
    [selectedGroup]
  );

  const activeGroupCards = useMemo(
    () =>
      cards
        .filter((c) => c.group_key === selectedGroup && c.is_active)
        .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)),
    [cards, selectedGroup]
  );

  const groupConsolidatedCard = useMemo(() => {
    if (activeGroupCards.length <= 1) return null;
    return aggregateComparativeCards(activeGroupCards, {
      id: `group-consolidated-${selectedGroup}`,
      groupKey: selectedGroup,
      name: `Consolidado — ${activeGroupMeta.label}`,
    });
  }, [activeGroupCards, activeGroupMeta.label, selectedGroup]);

  const globalCard = useMemo(
    () =>
      aggregateComparativeCards(cards, {
        id: "global-comparative",
        groupKey: "big_bag",
        name: "Consolidado Geral (Todos os 5 Grupos)",
      }),
    [cards]
  );

  const globalMetrics = useMemo(
    () => computeComparativeCard(globalCard),
    [globalCard]
  );

  const totalRow = useMemo(
    () => globalMetrics.rows.find((r) => r.key === "total"),
    [globalMetrics.rows]
  );
  const volumeRow = useMemo(
    () => globalMetrics.rows.find((r) => r.key === "toneladas"),
    [globalMetrics.rows]
  );
  const rateRow = useMemo(
    () => globalMetrics.rows.find((r) => r.key === "custo_kg"),
    [globalMetrics.rows]
  );

  const noDepPct = useMemo(() => {
    const r26 = globalMetrics.costPerKgExclDep2026;
    const r27 = globalMetrics.costPerKgExclDep2027;
    if (r26 === null || r27 === null || r26 <= 0) return null;
    return (r27 - r26) / r26;
  }, [globalMetrics.costPerKgExclDep2026, globalMetrics.costPerKgExclDep2027]);

  const persistCards = async (payloads: ComparativeCardUpsertInput[]) => {
    const res = await fetch("/api/comparative-cards", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cards: payloads }),
    });
    const data = (await res.json().catch(() => null)) as
      | { cards?: ComparativeCardRecord[]; error?: string }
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
        {/* Barra Superior */}
        <section className="chrome-card px-4 sm:px-6 py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-sky-100 text-sky-900 border border-sky-300">
                <GitCompareArrows className="w-3 h-3" />
                BASE ISOLADA • COMPARATIVO POR CONTA
              </span>
              {feedbackMsg && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-100 text-emerald-900 border border-emerald-300">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {feedbackMsg}
                </span>
              )}
            </div>
            <h2 className="font-heading font-black text-xl sm:text-2xl text-slate-950 tracking-tight mt-1">
              Comparativo — 2026 vs. 2027
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Preencha os valores de 2026, 2027 e a justificativa por conta. Diferença, % e consolidados atualizam automaticamente.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowTons((v) => !v)}
              className="glossy-pill glossy-pill-white px-3 py-2 text-xs gap-1.5 min-h-[40px]"
            >
              <span>Unidade:</span>
              <span className="font-black text-sky-800">{showTons ? "t" : "kg"}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowGlobalConsolidated((v) => !v)}
              className={cn(
                "glossy-pill px-3 py-2 text-xs gap-1.5 min-h-[40px]",
                showGlobalConsolidated ? "glossy-pill-navy" : "glossy-pill-white"
              )}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Consolidado Geral</span>
            </button>

            <button
              type="button"
              onClick={refreshLatestCards}
              disabled={refreshing}
              className="glossy-pill glossy-pill-white px-3 py-2 text-xs gap-1.5 min-h-[40px]"
              title="Buscar dados mais recentes no banco"
            >
              <RefreshCw className={cn("w-3.5 h-3.5", refreshing && "animate-spin")} />
              <span>Atualizar</span>
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              className={cn(
                "glossy-pill px-3.5 py-2 text-xs gap-1.5 min-h-[40px]",
                isFullscreen ? "glossy-pill-navy" : "glossy-pill-white"
              )}
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>Sair Tela Cheia</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Tela Cheia</span>
                </>
              )}
            </button>
          </div>
        </section>

        {/* 4 KPIs Superiores */}
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <MetricCard
            title="R$/KG Consolidado (2027)"
            value={
              globalMetrics.costPerKg2027 !== null
                ? `R$ ${formatRateValue(globalMetrics.costPerKg2027)}`
                : "-"
            }
            subtitle={
              globalMetrics.costPerKg2026 !== null
                ? `2026: R$ ${formatRateValue(globalMetrics.costPerKg2026)}`
                : "Preencha toneladas e contas"
            }
            icon={TrendingUp}
            accentColor="cyan"
            trend={
              rateRow && rateRow.pct !== null
                ? { value: formatTrendPct(rateRow.pct), sentiment: rateRow.sentiment }
                : undefined
            }
          />

          <MetricCard
            title="Total Geral 2027"
            value={
              globalMetrics.total2027 > 0
                ? formatCurrency(globalMetrics.total2027, 2)
                : "-"
            }
            subtitle={
              globalMetrics.total2026 > 0
                ? `2026: ${formatCurrency(globalMetrics.total2026, 2)}`
                : "Soma automática dos 5 grupos"
            }
            icon={DollarSign}
            accentColor="violet"
            trend={
              totalRow && totalRow.pct !== null
                ? { value: formatTrendPct(totalRow.pct), sentiment: totalRow.sentiment }
                : undefined
            }
          />

          <MetricCard
            title="Toneladas Projetadas 2027"
            value={
              globalMetrics.toneladas2027 > 0
                ? showTons
                  ? formatTons(globalMetrics.toneladas2027)
                  : formatWeightKg(globalMetrics.toneladas2027)
                : "-"
            }
            subtitle={
              globalMetrics.toneladas2026 > 0
                ? `2026: ${
                    showTons
                      ? formatTons(globalMetrics.toneladas2026)
                      : formatWeightKg(globalMetrics.toneladas2026)
                  }`
                : "Volume somado dos cards"
            }
            icon={Scale}
            accentColor="emerald"
            trend={
              volumeRow && volumeRow.pct !== null
                ? { value: formatTrendPct(volumeRow.pct), sentiment: volumeRow.sentiment }
                : undefined
            }
          />

          <MetricCard
            title="R$/KG S/ Depreciação (2027)"
            value={
              globalMetrics.costPerKgExclDep2027 !== null
                ? `R$ ${formatRateValue(globalMetrics.costPerKgExclDep2027)}`
                : "-"
            }
            subtitle={
              globalMetrics.costPerKgExclDep2026 !== null
                ? `2026: R$ ${formatRateValue(globalMetrics.costPerKgExclDep2026)}`
                : "Exclui linha de depreciação"
            }
            icon={Layers}
            accentColor="amber"
            trend={
              noDepPct !== null
                ? {
                    value: formatTrendPct(noDepPct),
                    sentiment:
                      Math.abs(noDepPct) < 0.0005
                        ? "neutral"
                        : noDepPct < 0
                          ? "positive"
                          : "negative",
                  }
                : undefined
            }
          />
        </section>

        {/* Consolidado Geral Automático */}
        {showGlobalConsolidated && (
          <section className="space-y-3">
            <ComparativeCard
              card={globalCard}
              showTons={showTons}
              isHero
              editable={false}
            />
          </section>
        )}

        {/* 5 Botões Grandes de Grupo */}
        <section className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {EXECUTIVE_GROUPS.map((group) => {
              const Icon = GROUP_ICONS[group.key];
              const isSelected = selectedGroup === group.key;
              const groupCards = cards.filter(
                (c) => c.group_key === group.key && c.is_active
              );
              const agg = aggregateComparativeCards(groupCards, {
                id: `pill-${group.key}`,
                groupKey: group.key,
                name: group.label,
              });
              const aggMetrics = computeComparativeCard(agg);

              return (
                <button
                  key={group.key}
                  type="button"
                  onClick={() => setSelectedGroup(group.key)}
                  aria-pressed={isSelected}
                  className={cn(
                    "text-left rounded-2xl p-4 border transition-all duration-150 cursor-pointer flex flex-col justify-between gap-3 min-h-[122px] group",
                    isSelected
                      ? GROUP_ACTIVE_STYLES[group.key]
                      : "bg-white/95 hover:bg-white border-slate-200/90 hover:border-sky-300 shadow-sm hover:shadow-md text-slate-900"
                  )}
                >
                  <div className="flex items-start justify-between gap-2 w-full">
                    <span
                      className={cn(
                        "w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 transition-transform group-hover:scale-105",
                        isSelected
                          ? "bg-white/15 border-white/25 text-white"
                          : GROUP_IDLE_ICON_STYLES[group.key]
                      )}
                    >
                      <Icon className="w-5 h-5" />
                    </span>
                    <span
                      className={cn(
                        "text-[11px] font-extrabold px-2 py-0.5 rounded-full border",
                        isSelected
                          ? "bg-white/15 text-white border-white/25"
                          : "bg-slate-100 text-slate-700 border-slate-200"
                      )}
                    >
                      {groupCards.length} {groupCards.length === 1 ? "quadro" : "quadros"}
                    </span>
                  </div>

                  <div>
                    <div className="font-heading font-black text-base tracking-tight leading-tight">
                      {group.label}
                    </div>
                    <div
                      className={cn(
                        "text-[11px] mt-1 font-semibold truncate",
                        isSelected ? "text-slate-200" : "text-slate-500"
                      )}
                    >
                      {aggMetrics.total2027 > 0
                        ? `2027: ${formatCurrency(aggMetrics.total2027, 2)}`
                        : group.shortSubtitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <div>
              <h3 className="font-heading font-black text-lg text-slate-950">
                {activeGroupMeta.label}
              </h3>
              <p className="text-xs text-slate-600">{activeGroupMeta.shortSubtitle}</p>
            </div>
          </div>

          {groupConsolidatedCard && (
            <div className="space-y-2">
              <ComparativeCard
                card={groupConsolidatedCard}
                showTons={showTons}
                isHero
                editable={false}
              />
            </div>
          )}

          <div className="grid grid-cols-1 gap-4">
            {activeGroupCards.map((card) => (
              <ComparativeCard
                key={card.id}
                card={card}
                showTons={showTons}
                editable
                onSaveCard={async (payload) => persistCards([payload])}
              />
            ))}
          </div>
        </section>
      </main>

      {!isFullscreen && <AppFooter />}
    </div>
  );
}
