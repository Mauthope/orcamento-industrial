"use client";

import React, { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarCheck2,
  FileSpreadsheet,
  Filter,
  Loader2,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { CostBasis, DashboardResponse, PeriodScope, SessionUser } from "@/types/budget";
import { AppHeader } from "@/components/navigation/app-header";
import { AppFooter } from "@/components/ui/footer";
import { EntityMatrixOverview } from "@/components/dashboard/entity-matrix-overview";
import { ExecutiveKpiStrip } from "@/components/dashboard/executive-kpi-strip";
import { ClosingAndAlertsSection } from "@/components/dashboard/closing-and-alerts-section";
import { CovariateSimulator } from "@/components/dashboard/covariate-simulator";
import { SemesterComparisonChart } from "@/components/dashboard/semester-comparison-chart";
import { MonthlyEquivalentChart } from "@/components/dashboard/monthly-equivalent-chart";
import { ProductLineSummarySection } from "@/components/dashboard/product-line-summary";
import { EntityExecutiveTable } from "@/components/dashboard/entity-executive-table";
import { cn } from "@/lib/utils";

interface DashboardClientProps {
  user: SessionUser;
  initialData: DashboardResponse;
}

export function DashboardClient({ user, initialData }: DashboardClientProps) {
  const [data, setData] = useState<DashboardResponse>(initialData);
  const [year, setYear] = useState<number>(initialData.target.year);
  const [semester, setSemester] = useState<PeriodScope>(initialData.target.semester);
  const [entityFilter, setEntityFilter] = useState<string>(initialData.activeFilter || "all");
  const [costBasis, setCostBasis] = useState<CostBasis>("total");
  const [loading, setLoading] = useState<boolean>(false);

  const reloadDashboard = useCallback(
    async (
      nextYear: number,
      nextSemester: PeriodScope,
      nextFilter: string,
      nextBasis: CostBasis
    ) => {
      setLoading(true);
      try {
        const qs = new URLSearchParams({
          year: String(nextYear),
          semester: String(nextSemester),
          entityId: nextFilter,
          costBasis: nextBasis,
        });
        const res = await fetch(`/api/dashboard?${qs.toString()}`);
        if (res.ok) {
          const payload = (await res.json()) as DashboardResponse;
          setData(payload);
        }
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const handleSemesterChange = (nextSem: PeriodScope) => {
    setSemester(nextSem);
    reloadDashboard(year, nextSem, entityFilter, costBasis);
  };

  const handleYearChange = (nextYear: number) => {
    setYear(nextYear);
    reloadDashboard(nextYear, semester, entityFilter, costBasis);
  };

  const handleFilterChange = (val: string) => {
    setEntityFilter(val);
    reloadDashboard(year, semester, val, costBasis);
  };

  const handleCostBasisChange = (nextBasis: CostBasis) => {
    setCostBasis(nextBasis);
    reloadDashboard(year, semester, entityFilter, nextBasis);
  };

  const handleResetFilters = () => {
    setEntityFilter("all");
    setCostBasis("total");
    reloadDashboard(year, semester, "all", "total");
  };

  const {
    filteredFactoryRows,
    filteredSupportRows,
    chartRows,
    filteredProductLines,
    scopedForecastProfiles,
  } = useMemo(() => {
    const factoryAll = data.entities.filter(
      (e) => e.entityType === "factory" || e.entityType === "big_bag"
    );
    const supportEntities = data.entities.filter((e) => e.entityType === "support");
    const logisticsCount = supportEntities.filter((e) => e.productLine === "logistica").length;
    const supportAll =
      logisticsCount > 1 ? [data.logisticsConsolidated, ...supportEntities] : supportEntities;
    const allProfiles = data.forecasting.entityProfiles;

    if (entityFilter === "all") {
      return {
        filteredFactoryRows: factoryAll,
        filteredSupportRows: supportAll,
        chartRows:
          logisticsCount > 1
            ? [...factoryAll, data.logisticsConsolidated]
            : [...factoryAll, ...supportEntities],
        filteredProductLines: data.productLines,
        scopedForecastProfiles: allProfiles,
      };
    }

    if (entityFilter === "group:factory") {
      const rows = factoryAll.filter((e) => e.entityType === "factory");
      return {
        filteredFactoryRows: rows,
        filteredSupportRows: [],
        chartRows: rows,
        filteredProductLines: [],
        scopedForecastProfiles: allProfiles.filter((p) => p.entityType === "factory"),
      };
    }

    if (entityFilter === "group:bb_fertilizante") {
      const rows = factoryAll.filter(
        (e) => e.productLine === "bb_fertilizante" || e.productLine === "bb_misto"
      );
      return {
        filteredFactoryRows: rows,
        filteredSupportRows: [],
        chartRows: rows,
        filteredProductLines: data.productLines.filter((p) => p.key === "bb_fertilizante"),
        scopedForecastProfiles: allProfiles.filter(
          (p) => p.productLine === "bb_fertilizante" || p.productLine === "bb_misto"
        ),
      };
    }

    if (entityFilter === "group:bb_especial") {
      const rows = factoryAll.filter(
        (e) => e.productLine === "bb_especial" || e.productLine === "bb_misto"
      );
      return {
        filteredFactoryRows: rows,
        filteredSupportRows: [],
        chartRows: rows,
        filteredProductLines: data.productLines.filter((p) => p.key === "bb_especial"),
        scopedForecastProfiles: allProfiles.filter(
          (p) => p.productLine === "bb_especial" || p.productLine === "bb_misto"
        ),
      };
    }

    if (entityFilter === "group:logistica") {
      const logEntities = supportEntities.filter((e) => e.productLine === "logistica");
      const rows =
        logEntities.length > 1 ? [data.logisticsConsolidated, ...logEntities] : logEntities;
      return {
        filteredFactoryRows: [],
        filteredSupportRows: rows,
        chartRows: rows,
        filteredProductLines: [],
        scopedForecastProfiles: allProfiles.filter((p) => p.productLine === "logistica"),
      };
    }

    if (entityFilter === "group:support") {
      return {
        filteredFactoryRows: [],
        filteredSupportRows: supportAll,
        chartRows: supportAll,
        filteredProductLines: [],
        scopedForecastProfiles: allProfiles.filter((p) => p.entityType === "support"),
      };
    }

    const matchFactory = factoryAll.filter((e) => e.entityId === entityFilter);
    const matchSupport = supportEntities.filter((e) => e.entityId === entityFilter);
    return {
      filteredFactoryRows: matchFactory,
      filteredSupportRows: matchSupport,
      chartRows: [...matchFactory, ...matchSupport],
      filteredProductLines: [],
      scopedForecastProfiles: allProfiles.filter((p) => p.entityId === entityFilter),
    };
  }, [data, entityFilter]);

  const selectableYears = useMemo(() => {
    const set = new Set<number>(
      [...data.availableYears, 2026, 2027].filter((y) => y >= 2026)
    );
    return Array.from(set).sort((a, b) => b - a);
  }, [data.availableYears]);

  const costBasisLabel = costBasis === "excl_depreciation" ? "S/ Depreciação" : "Gasto Total";
  const hasSecondaryFilter = entityFilter !== "all" || costBasis !== "total";
  const pairLabel =
    data.comparisonMode === "closing_vs_budget"
      ? `${data.target.shortLabel} vs ${data.equivalent.shortLabel}`
      : `${data.target.year} vs ${data.equivalent.year}`;
  const periodModeTitle =
    semester === 0
      ? `Comparativo Anual (${pairLabel})`
      : `Comparativo ${semester}º Semestre (${pairLabel})`;

  return (
    <div className="min-h-screen flex flex-col justify-between">
      <AppHeader user={user} />

      <main className="max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-6 flex-1">
        {/* Barra Executiva de Filtros Diretos */}
        <section className="chrome-card p-4 sm:p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-sky-50 text-sky-950 border border-sky-300">
                  <CalendarCheck2 className="w-3.5 h-3.5 text-sky-700" />
                  {periodModeTitle} • {data.selectedEntityLabel}
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-violet-100 text-violet-950 border border-violet-300">
                  <Sparkles className="w-3.5 h-3.5 text-violet-700" />
                  Cor Violeta = Projeções e Simulações Estatísticas
                </span>
                {loading && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-700">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Atualizando...
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 font-semibold mt-1.5">
                Escolha o período comparativo (Ano Completo, 1º ou 2º Semestre), o ano de referência e a entidade desejada.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
              {hasSecondaryFilter && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="glossy-pill glossy-pill-red px-3.5 py-2 text-xs gap-1.5 min-h-[44px]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Limpar Filtros</span>
                </button>
              )}

              <Link
                href="/orcamento"
                className="glossy-pill glossy-pill-amber px-4 py-2 text-xs gap-1.5 min-h-[44px]"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Alimentar Orçamento / Entidades</span>
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-3 border-t border-slate-200 items-end">
            {/* 1. Ano Completo vs 1º Semestre vs 2º Semestre */}
            <div className="md:col-span-5">
              <span className="block text-[11px] uppercase tracking-wider font-extrabold text-slate-600 mb-1">
                Período Comparativo
              </span>
              <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Período Comparativo">
                <button
                  type="button"
                  onClick={() => handleSemesterChange(0)}
                  className={cn(
                    "glossy-pill px-2.5 py-2 text-xs min-h-[44px]",
                    semester === 0 ? "glossy-pill-blue" : "glossy-pill-white"
                  )}
                >
                  Ano Completo
                </button>
                <button
                  type="button"
                  onClick={() => handleSemesterChange(1)}
                  className={cn(
                    "glossy-pill px-2.5 py-2 text-xs min-h-[44px]",
                    semester === 1 ? "glossy-pill-blue" : "glossy-pill-white"
                  )}
                >
                  1º Semestre
                </button>
                <button
                  type="button"
                  onClick={() => handleSemesterChange(2)}
                  className={cn(
                    "glossy-pill px-2.5 py-2 text-xs min-h-[44px]",
                    semester === 2 ? "glossy-pill-blue" : "glossy-pill-white"
                  )}
                >
                  2º Semestre
                </button>
              </div>
            </div>

            {/* 2. Ano de Referência */}
            <div className="md:col-span-2">
              <label
                htmlFor="dash-year"
                className="block text-[11px] uppercase tracking-wider font-extrabold text-slate-600 mb-1"
              >
                {year === 2026 ? "Ciclo (2026 vs Orç.)" : `Ano (${year} vs ${year - 1})`}
              </label>
              <select
                id="dash-year"
                value={year}
                onChange={(e) => handleYearChange(Number(e.target.value))}
                className="w-full text-base md:text-xs px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-950 font-extrabold focus:outline-none focus:ring-2 focus:ring-sky-500 min-h-[44px]"
              >
                {selectableYears.map((y) => (
                  <option key={y} value={y}>
                    {y === 2026 ? "2026 vs Orç. 2026" : `${y} vs ${y - 1}`}
                  </option>
                ))}
              </select>
            </div>

            {/* 3. Escopo / Entidade */}
            <div className="md:col-span-3">
              <label
                htmlFor="dash-entity"
                className="block text-[11px] uppercase tracking-wider font-extrabold text-slate-600 mb-1 flex items-center gap-1"
              >
                <Filter className="w-3 h-3 text-sky-700" />
                Escopo / Entidade
              </label>
              <select
                id="dash-entity"
                value={entityFilter}
                onChange={(e) => handleFilterChange(e.target.value)}
                className="w-full text-base md:text-xs px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-950 font-extrabold focus:outline-none focus:ring-2 focus:ring-sky-500 min-h-[44px]"
              >
                <option value="all">Todas as Entidades (Consolidado)</option>
                <option value="group:factory">Somente Fábricas Próprias</option>
                <option value="group:bb_fertilizante">Linha Big Bag Fertilizante</option>
                <option value="group:bb_especial">Linha Big Bag Especiais</option>
                <option value="group:logistica">Geral Logística e Unidades</option>
                <option value="group:support">Todos Centros de Apoio e Logística</option>
                <optgroup label="Entidade Específica">
                  {data.entities.map((ent) => (
                    <option key={ent.entityId} value={ent.entityId}>
                      {ent.name}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            {/* 4. Base de Análise */}
            <div className="md:col-span-2">
              <span className="block text-[11px] uppercase tracking-wider font-extrabold text-slate-600 mb-1 flex items-center gap-1">
                <SlidersHorizontal className="w-3 h-3 text-sky-700" />
                Base de Análise
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => handleCostBasisChange("total")}
                  className={cn(
                    "glossy-pill px-2 py-2 text-xs min-h-[44px]",
                    costBasis === "total" ? "glossy-pill-navy" : "glossy-pill-white"
                  )}
                >
                  Total
                </button>
                <button
                  type="button"
                  onClick={() => handleCostBasisChange("excl_depreciation")}
                  className={cn(
                    "glossy-pill px-2 py-2 text-xs min-h-[44px]",
                    costBasis === "excl_depreciation" ? "glossy-pill-navy" : "glossy-pill-white"
                  )}
                >
                  S/ Deprec.
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* VISÃO PRINCIPAL: Quadro Geral Consolidado + Uma Tabela Individual para Cada Entidade */}
        <EntityMatrixOverview
          consolidatedRow={data.consolidatedOverviewRow}
          factoryRows={filteredFactoryRows}
          supportRows={filteredSupportRows}
          targetShortLabel={data.target.shortLabel}
          equivalentShortLabel={data.equivalent.shortLabel}
          periodScope={data.target.semester}
          costBasis={costBasis}
          scopeLabel={data.selectedEntityLabel}
        />

        {/* KPIs Executivos Sintéticos */}
        <ExecutiveKpiStrip data={data} costBasisLabel={costBasisLabel} />

        {/* Consolidado por Linha de Big Bag */}
        <ProductLineSummarySection
          lines={filteredProductLines}
          targetLabel={data.target.label}
          equivalentLabel={data.equivalent.label}
        />

        {/* Projeção de Fechamento + Alertas de Desvio P10–P90 (Destaque Violeta) */}
        <ClosingAndAlertsSection
          forecasting={data.forecasting}
          scopedProfiles={scopedForecastProfiles}
          targetYear={data.target.year}
          targetSemester={data.target.semester}
          scopeLabel={data.selectedEntityLabel}
          costBasisLabel={costBasisLabel}
        />

        {/* Simulador de Cenários com Covariáveis Externas (Destaque Violeta) */}
        <CovariateSimulator
          scopedProfiles={scopedForecastProfiles}
          scopeLabel={data.selectedEntityLabel}
          targetLabel={data.target.label}
          costBasisLabel={costBasisLabel}
        />

        {/* Gráfico Comparativo por Entidade */}
        <SemesterComparisonChart
          rows={chartRows}
          targetLabel={data.target.label}
          equivalentLabel={data.equivalent.label}
          costBasis={costBasis}
        />

        {/* Evolução Mês a Mês Equivalente */}
        <MonthlyEquivalentChart
          series={data.monthlySeries}
          targetLabel={data.target.label}
          equivalentLabel={data.equivalent.label}
          scopeLabel={data.selectedEntityLabel}
        />

        {/* Tabela Consolidada Horizontal: Fábricas e Big Bags */}
        <EntityExecutiveTable
          title="Resumo Horizontal — Fábricas e Terceiros Big Bag"
          subtitle={`Comparativo de ${data.target.label} frente a ${data.equivalent.label}`}
          iconKind="factory"
          rows={filteredFactoryRows}
          forecastProfiles={data.forecasting.entityProfiles}
          targetLabel={data.target.label}
          equivalentLabel={data.equivalent.label}
          costBasis={costBasis}
        />

        {/* Tabela Consolidada Horizontal: Apoio e Logística */}
        <EntityExecutiveTable
          title="Resumo Horizontal — Centros de Apoio e Logística"
          subtitle={`Comparativo de ${data.target.label} frente a ${data.equivalent.label}`}
          iconKind="support"
          rows={filteredSupportRows}
          forecastProfiles={data.forecasting.entityProfiles}
          targetLabel={data.target.label}
          equivalentLabel={data.equivalent.label}
          costBasis={costBasis}
        />
      </main>

      <AppFooter />
    </div>
  );
}
