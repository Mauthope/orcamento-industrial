"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Cog,
  Factory,
  FileText,
  Maximize2,
  Minimize2,
  Package,
  RefreshCw,
  Sprout,
  Users,
} from "lucide-react";
import { SessionUser } from "@/types/budget";
import { EXECUTIVE_GROUPS, ExecutiveGroupKey } from "@/types/executive-cards";
import {
  ComparativeCardRecord,
  ComparativeCardUpsertInput,
} from "@/types/comparative-cards";
import { computeJustificationCardTotal } from "@/lib/budget/comparative-cards";
import { formatCurrency } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import { AppHeader } from "@/components/navigation/app-header";
import { AppFooter } from "@/components/ui/footer";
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
    "glass-navy text-white border-[#38BDF8]/55 ring-2 ring-[#00D2FF]/45",
  implamerica:
    "glass-navy text-white border-[#818CF8]/55 ring-2 ring-[#818CF8]/45",
  curitiba:
    "bg-gradient-to-br from-[#062E2C]/92 via-[#0F4C4A]/88 to-[#0B2A52]/90 backdrop-blur-xl text-white border-[#2DD4BF]/50 shadow-[0_24px_56px_-14px_rgba(4,47,46,0.45)] ring-2 ring-[#2DD4BF]/45",
  xaxim:
    "bg-gradient-to-br from-[#3B1E06]/92 via-[#78350F]/86 to-[#0B1F4D]/90 backdrop-blur-xl text-white border-amber-300/50 shadow-[0_24px_56px_-14px_rgba(69,26,3,0.45)] ring-2 ring-amber-400/45",
  areas_apoio:
    "bg-gradient-to-br from-[#1E1454]/92 via-[#3730A3]/86 to-[#0A2463]/90 backdrop-blur-xl text-white border-indigo-300/50 shadow-[0_24px_56px_-14px_rgba(30,20,84,0.48)] ring-2 ring-indigo-400/45",
};

const GROUP_IDLE_ICON_STYLES: Record<ExecutiveGroupKey, string> = {
  big_bag: "bg-gradient-to-br from-[#0F2B7B] to-[#00D2FF] text-white ring-2 ring-white/80 shadow-[0_8px_18px_-6px_rgba(15,43,123,0.45)]",
  implamerica: "bg-gradient-to-br from-[#0A2463] to-[#6366F1] text-white ring-2 ring-white/80 shadow-[0_8px_18px_-6px_rgba(67,56,202,0.45)]",
  curitiba: "bg-gradient-to-br from-[#0F766E] to-[#2DD4BF] text-white ring-2 ring-white/80 shadow-[0_8px_18px_-6px_rgba(13,148,136,0.45)]",
  xaxim: "bg-gradient-to-br from-[#B45309] to-[#F59E0B] text-white ring-2 ring-white/80 shadow-[0_8px_18px_-6px_rgba(180,83,9,0.45)]",
  areas_apoio: "bg-gradient-to-br from-[#4338CA] to-[#818CF8] text-white ring-2 ring-white/80 shadow-[0_8px_18px_-6px_rgba(67,56,202,0.45)]",
};

export function ComparativeClient({ user, initialCards }: ComparativeClientProps) {
  const [cards, setCards] = useState<ComparativeCardRecord[]>(initialCards);
  const [selectedGroup, setSelectedGroup] = useState<ExecutiveGroupKey>("implamerica");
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
        {/* Barra Superior */}
        <section className="chrome-card px-4 sm:px-6 py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-sky-100 text-sky-900 border border-sky-300">
                <FileText className="w-3 h-3" />
                BASE ISOLADA • JUSTIFICATIVA POR CONTA / INDICADOR
              </span>
              {feedbackMsg && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-100 text-emerald-900 border border-emerald-300">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {feedbackMsg}
                </span>
              )}
            </div>
            <h2 className="font-heading font-black text-xl sm:text-2xl text-slate-950 tracking-tight mt-1">
              Justificativa
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Adicione indicadores com <strong>+ Linha</strong> em cada unidade, informe o valor (R$ ou Qtd) e descreva a justificativa.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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

        {/* 5 Botões Grandes de Grupo */}
        <section className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {EXECUTIVE_GROUPS.map((group) => {
              const Icon = GROUP_ICONS[group.key];
              const isSelected = selectedGroup === group.key;
              const groupCards = cards.filter(
                (c) => c.group_key === group.key && c.is_active
              );
              const totalCurrency = groupCards.reduce(
                (acc, card) => acc + computeJustificationCardTotal(card.custom_rows),
                0
              );
              const totalLines = groupCards.reduce(
                (acc, card) => acc + card.custom_rows.length,
                0
              );

              return (
                <button
                  key={group.key}
                  type="button"
                  onClick={() => setSelectedGroup(group.key)}
                  aria-pressed={isSelected}
                  className={cn(
                    "text-left rounded-[22px] p-4 border transition-all duration-200 cursor-pointer flex flex-col justify-between gap-3 min-h-[122px] group",
                    isSelected
                      ? GROUP_ACTIVE_STYLES[group.key]
                      : "bg-white/70 backdrop-blur-xl hover:bg-white/88 border-white/85 hover:border-sky-300/80 shadow-[0_18px_40px_-14px_rgba(10,29,78,0.12)] hover:-translate-y-0.5 text-[#081940]"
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
                      {totalCurrency > 0
                        ? formatCurrency(totalCurrency, 2)
                        : totalLines > 0
                          ? `${totalLines} ${totalLines === 1 ? "linha" : "linhas"}`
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

          <div className="grid grid-cols-1 gap-4">
            {activeGroupCards.map((card) => (
              <ComparativeCard
                key={card.id}
                card={card}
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
