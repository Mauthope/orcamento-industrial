"use client";

import React from "react";
import { Split } from "lucide-react";
import { LineAllocationRecord } from "@/types/budget";
import { formatUnitCurrency, parseLocaleNumber } from "@/lib/formatters";
import { safeDivide } from "@/lib/budget/calculations";

export interface AllocationDraft {
  product_line: "bb_especial" | "bb_fertilizante";
  volume_kg: string;
  total_expense: string;
  units_produced: string;
}

interface MixedLineAllocationCardProps {
  entityName: string;
  year: number;
  semester: 1 | 2;
  drafts: Record<"bb_especial" | "bb_fertilizante", AllocationDraft>;
  onChange: (line: "bb_especial" | "bb_fertilizante", field: keyof Omit<AllocationDraft, "product_line">, value: string) => void;
}

export function toAllocationDrafts(
  allocations: LineAllocationRecord[]
): Record<"bb_especial" | "bb_fertilizante", AllocationDraft> {
  const find = (line: "bb_especial" | "bb_fertilizante") =>
    allocations.find((a) => a.product_line === line);

  const esp = find("bb_especial");
  const fert = find("bb_fertilizante");

  return {
    bb_especial: {
      product_line: "bb_especial",
      volume_kg: esp ? String(esp.volume_kg) : "0",
      total_expense: esp ? String(esp.total_expense) : "0",
      units_produced: esp ? String(esp.units_produced) : "0",
    },
    bb_fertilizante: {
      product_line: "bb_fertilizante",
      volume_kg: fert ? String(fert.volume_kg) : "0",
      total_expense: fert ? String(fert.total_expense) : "0",
      units_produced: fert ? String(fert.units_produced) : "0",
    },
  };
}

export function MixedLineAllocationCard({
  entityName,
  year,
  semester,
  drafts,
  onChange,
}: MixedLineAllocationCardProps) {
  const lines: { key: "bb_fertilizante" | "bb_especial"; title: string }[] = [
    { key: "bb_fertilizante", title: "Parcela Big Bag Fertilizante" },
    { key: "bb_especial", title: "Parcela Big Bag Especial" },
  ];

  return (
    <section className="chrome-card p-4 sm:p-5 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-slate-200">
        <div>
          <h3 className="font-heading font-black text-sm sm:text-base text-slate-950 flex items-center gap-2">
            <Split className="w-4 h-4 text-sky-700 shrink-0" />
            <span>Rateio Semestral por Linha — {entityName} ({semester}º Sem {year})</span>
          </h3>
          <p className="text-xs text-slate-600 font-semibold">
            Usado para compor os consolidados de Big Bag Fertilizante e Big Bag Especiais no Dashboard.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {lines.map(({ key, title }) => {
          const item = drafts[key];
          const vol = parseLocaleNumber(item.volume_kg);
          const exp = parseLocaleNumber(item.total_expense);
          const un = parseLocaleNumber(item.units_produced);

          return (
            <div key={key} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-heading font-black text-xs sm:text-sm text-slate-900">
                  {title}
                </span>
                <span className="text-[11px] font-bold text-sky-800 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-full">
                  {formatUnitCurrency(safeDivide(exp, vol), "kg")} • {formatUnitCurrency(safeDivide(exp, un), "un")}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[10px] uppercase font-bold text-slate-600 mb-1">
                    Volume (kg)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={item.volume_kg}
                    onChange={(e) => onChange(key, "volume_kg", e.target.value)}
                    className="w-full text-base md:text-xs px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-950 font-semibold min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] uppercase font-bold text-slate-600 mb-1">
                    Gastos Total (R$)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={item.total_expense}
                    onChange={(e) => onChange(key, "total_expense", e.target.value)}
                    className="w-full text-base md:text-xs px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-950 font-semibold min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] uppercase font-bold text-slate-600 mb-1">
                    Unidades
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={item.units_produced}
                    onChange={(e) => onChange(key, "units_produced", e.target.value)}
                    className="w-full text-base md:text-xs px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-950 font-semibold min-h-[44px]"
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
