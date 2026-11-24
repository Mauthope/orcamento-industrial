"use client";

import React, { useCallback, useState } from "react";
import Link from "next/link";
import {
  ArrowLeftRight,
  CalendarCheck2,
  FileSpreadsheet,
  Filter,
  Loader2,
  SlidersHorizontal,
} from "lucide-react";
import { CostBasis, DashboardResponse, SessionUser } from "@/types/budget";
import { AppHeader } from "@/components/navigation/app-header";
import { AppFooter } from "@/components/ui/footer";
import { ExecutiveKpiStrip } from "@/components/dashboard/executive-kpi-strip";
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
  const [semester, setSemester] = useState<1 | 2>(initialData.target.semester);
  const [entityFilter, setEntityFilter] = useState<string>("all");
  const [costBasis, setCostBasis] = useState<CostBasis>("total");
  const [showSequential, setShowSequential] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);

  const reloadDashboard = useCallback(
    async (
      nextYear: number,
      nextSemester: 1 | 2,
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

  const handlePeriodChange = (val: string) => {
    const [yStr, sStr] = val.split(":");
    const nextYear = Number(yStr);
    const nextSem = Number(sStr) === 1 ? (1 as const) : (2 as const);
    setYear(nextYear);
    setSemester(nextSem);
    reloadDashboard(nextYear, nextSem, entityFilter, costBasis);
  };

  const handleFilterChange = (val: string) => {
    setEntityFilter(val);
    reloadDashboard(year, semester, val, costBasis);
  };

  const handleCostBasisChange = (nextBasis: CostBasis) => {
    setCostBasis(nextBasis);
    reloadDashboard(year, semester, entityFilter, nextBasis);
  };

  const factoryAndBigBagRows = data.entities.filter(
    (e) => e.entityType === "factory" || e.entityType === "big_bag"
  );
  const supportRows = [
    data.logisticsConsolidated,
    ...data.entities.filter((e) => e.entityType === "support"),
  ];

  const costBasisLabel = costBasis === "excl_depreciation" ? "S/ Depreciação" : "Gasto Total";

  return (
    <div className="min-h-screen flex flex-col justify-between">
      <AppHeader user={user} />

      <main className="max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-5 flex-1">
        {/* Barra Executiva de Controles e Comparativo Semestral */}
        <section className="chrome-card p-4 sm:p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-sky-50 text-sky-900 border border-sky-300">
                  <CalendarCheck2 className="w-3.5 h-3.5" />
                  Comparativo Principal: {data.target.label} vs {data.equivalent.label}
                </span>
                {loading && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-700">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Atualizando...
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 font-semibold mt-1.5">
                Visão exclusiva da Diretoria Industrial confrontando cada semestre com seu equivalente do ano anterior.
              </p>
            </div>

            <Link
              href="/orcamento"
              className="glossy-pill glossy-pill-amber px-4 py-2 text-xs gap-1.5 min-h-[44px] self-start lg:self-auto"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Alimentar Orçamento / Entidades</span>
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-200">
            {/* Seletor de Semestre Alvo */}
            <div>
              <label
                htmlFor="dash-period"
                className="block text-[11px] uppercase tracking-wider font-extrabold text-slate-600 mb-1"
              >
                Semestre Alvo
              </label>
              <select
                id="dash-period"
                value={`${year}:${semester}`}
                onChange={(e) => handlePeriodChange(e.target.value)}
                className="w-full text-base md:text-xs px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-950 font-extrabold focus:outline-none focus:ring-2 focus:ring-sky-500 min-h-[44px]"
              >
                {data.availablePeriods.map((p) => (
                  <option key={`${p.year}:${p.semester}`} value={`${p.year}:${p.semester}`}>
                    {p.label} {p.hasData ? "" : "(Sem lançamentos)"}
                  </option>
                ))}
              </select>
            </div>

            {/* Filtro de Entidade ou Grupo */}
            <div>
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
                className="w-full text-base md:text-xs px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-950 font-extrabold focus:outline-none focus:ring-2 focus:ring-sky-500 min-h-[44px]"
              >
                <option value="all">Consolidado Geral (Fábrica 02 + Big Bags)</option>
                <option value="group:factory">Somente Fábricas Próprias</option>
                <option value="group:bb_fertilizante">Linha Big Bag Fertilizante</option>
                <option value="group:bb_especial">Linha Big Bag Especiais</option>
                <option value="group:logistica">Geral Logística (Consolidado)</option>
                <optgroup label="Entidade Individual">
                  {data.entities.map((ent) => (
                    <option key={ent.entityId} value={ent.entityId}>
                      {ent.name}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            {/* Base de Custo */}
            <div>
              <span className="block text-[11px] uppercase tracking-wider font-extrabold text-slate-600 mb-1 flex items-center gap-1">
                <SlidersHorizontal className="w-3 h-3 text-sky-700" />
                Base de Análise
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => handleCostBasisChange("total")}
                  className={cn(
                    "glossy-pill px-2.5 py-2 text-xs min-h-[44px]",
                    costBasis === "total" ? "glossy-pill-blue" : "glossy-pill-white"
                  )}
                >
                  Total
                </button>
                <button
                  type="button"
                  onClick={() => handleCostBasisChange("excl_depreciation")}
                  className={cn(
                    "glossy-pill px-2.5 py-2 text-xs min-h-[44px]",
                    costBasis === "excl_depreciation" ? "glossy-pill-blue" : "glossy-pill-white"
                  )}
                >
                  S/ Deprec.
                </button>
              </div>
            </div>

            {/* Comparativo Adicional vs Semestre Anterior */}
            <div>
              <span className="block text-[11px] uppercase tracking-wider font-extrabold text-slate-600 mb-1 flex items-center gap-1">
                <ArrowLeftRight className="w-3 h-3 text-sky-700" />
                Referência Extra
              </span>
              <button
                type="button"
                onClick={() => setShowSequential((prev) => !prev)}
                className={cn(
                  "glossy-pill w-full px-3 py-2 text-xs min-h-[44px]",
                  showSequential ? "glossy-pill-navy" : "glossy-pill-white"
                )}
              >
                {showSequential
                  ? `Exibindo vs ${data.previous.label}`
                  : `Incluir vs ${data.previous.label}`}
              </button>
            </div>
          </div>
        </section>

        {/* 1. KPIs Executivos */}
        <ExecutiveKpiStrip data={data} costBasisLabel={costBasisLabel} />

        {/* 2. Gráfico Comparativo por Entidade (Semestre Equivalente) */}
        <SemesterComparisonChart
          rows={[...factoryAndBigBagRows, data.logisticsConsolidated]}
          targetLabel={data.target.label}
          equivalentLabel={data.equivalent.label}
          costBasis={costBasis}
        />

        {/* 3. Evolução Mês a Mês Equivalente */}
        <MonthlyEquivalentChart
          series={data.monthlySeries}
          targetLabel={data.target.label}
          equivalentLabel={data.equivalent.label}
          scopeLabel={data.selectedEntityLabel}
        />

        {/* 4. Consolidado Big Bag Fertilizante vs Especiais vs Total */}
        <ProductLineSummarySection
          lines={data.productLines}
          targetLabel={data.target.label}
          equivalentLabel={data.equivalent.label}
          previousLabel={data.previous.label}
          showSequentialComparison={showSequential}
        />

        {/* 5. Matriz Executiva: Fábricas e Terceiros Big Bag */}
        <EntityExecutiveTable
          title="Desempenho por Fábrica e Terceiro Big Bag"
          subtitle={`Comparativo de ${data.target.label} frente a ${data.equivalent.label}`}
          iconKind="factory"
          rows={factoryAndBigBagRows}
          targetLabel={data.target.label}
          equivalentLabel={data.equivalent.label}
          previousLabel={data.previous.label}
          showSequentialComparison={showSequential}
          costBasis={costBasis}
        />

        {/* 6. Matriz Executiva: Apoio e Logística (com Geral Logística consolidado) */}
        <EntityExecutiveTable
          title="Centros de Apoio e Logística (Fábrica 02)"
          subtitle="Geral Logística consolidado automaticamente a partir de Logística, Expedição e Apontamento"
          iconKind="support"
          rows={supportRows}
          targetLabel={data.target.label}
          equivalentLabel={data.equivalent.label}
          previousLabel={data.previous.label}
          showSequentialComparison={showSequential}
          costBasis={costBasis}
        />
      </main>

      <AppFooter />
    </div>
  );
}
