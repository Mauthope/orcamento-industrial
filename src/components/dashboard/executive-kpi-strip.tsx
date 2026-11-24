import React from "react";
import { DollarSign, Layers, Package, Scale } from "lucide-react";
import { DashboardResponse } from "@/types/budget";
import { MetricCard } from "@/components/ui/metric-card";
import {
  formatCompactCurrency,
  formatCurrency,
  formatDeltaPct,
  formatTons,
  formatUnitCurrency,
  formatWeightKg,
} from "@/lib/formatters";

interface ExecutiveKpiStripProps {
  data: DashboardResponse;
  costBasisLabel: string;
}

export function ExecutiveKpiStrip({ data, costBasisLabel }: ExecutiveKpiStripProps) {
  const { kpis, equivalent } = data;
  const hasUnits =
    kpis.avgBigBagUnitCost.current !== null || kpis.avgBigBagUnitCost.equivalent !== null;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5">
      <MetricCard
        title="Custo Médio (R$/kg)"
        value={formatUnitCurrency(kpis.avgCostPerKg.current, "kg")}
        icon={Scale}
        accentColor="cyan"
        trend={{
          value: `${formatDeltaPct(kpis.avgCostPerKg.delta.delta)} vs ${equivalent.label}`,
          sentiment: kpis.avgCostPerKg.delta.sentiment,
        }}
        subtitle={`${costBasisLabel} • Base: ${formatUnitCurrency(kpis.avgCostPerKg.equivalent, "kg")}`}
      />

      <MetricCard
        title="Gasto Consolidado"
        value={formatCompactCurrency(kpis.totalExpense.current)}
        icon={DollarSign}
        accentColor="violet"
        trend={{
          value: `${formatDeltaPct(kpis.totalExpense.delta.delta)} vs ${equivalent.label}`,
          sentiment: kpis.totalExpense.delta.sentiment,
        }}
        subtitle={`${formatCurrency(kpis.totalExpense.current)} (${costBasisLabel})`}
      />

      <MetricCard
        title="Volume do Escopo"
        value={formatWeightKg(kpis.totalVolumeKg.current)}
        icon={Layers}
        accentColor="emerald"
        trend={{
          value: `${formatDeltaPct(kpis.totalVolumeKg.delta.delta)} vs ${equivalent.label}`,
          sentiment: kpis.totalVolumeKg.delta.sentiment,
        }}
        subtitle={`${formatTons(kpis.totalVolumeKg.current)} • Base: ${formatTons(kpis.totalVolumeKg.equivalent)}`}
      />

      {hasUnits ? (
        <MetricCard
          title="Custo Big Bags (R$/un)"
          value={formatUnitCurrency(kpis.avgBigBagUnitCost.current, "un")}
          icon={Package}
          accentColor="amber"
          trend={{
            value: `${formatDeltaPct(kpis.avgBigBagUnitCost.delta.delta)} vs ${equivalent.label}`,
            sentiment: kpis.avgBigBagUnitCost.delta.sentiment,
          }}
          subtitle={`Base ${equivalent.label}: ${formatUnitCurrency(kpis.avgBigBagUnitCost.equivalent, "un")}`}
        />
      ) : (
        <MetricCard
          title="Custo S/ Depreciação"
          value={formatUnitCurrency(kpis.avgCostExclDep.current, "kg")}
          icon={Package}
          accentColor="amber"
          trend={{
            value: `${formatDeltaPct(kpis.avgCostExclDep.delta.delta)} vs ${equivalent.label}`,
            sentiment: kpis.avgCostExclDep.delta.sentiment,
          }}
          subtitle={`Base ${equivalent.label}: ${formatUnitCurrency(kpis.avgCostExclDep.equivalent, "kg")}`}
        />
      )}
    </div>
  );
}
