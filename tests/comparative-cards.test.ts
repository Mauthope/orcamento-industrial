import { describe, expect, it } from "vitest";
import {
  aggregateComparativeCards,
  computeComparativeCard,
} from "../src/lib/budget/comparative-cards";
import { ComparativeCardRecord } from "../src/types/comparative-cards";

function makeCard(
  overrides: Partial<ComparativeCardRecord> = {}
): ComparativeCardRecord {
  return {
    id: "card-1",
    group_key: "big_bag",
    slug: "beltrao",
    name: "Beltrão",
    toneladas_2026: 0,
    toneladas_2027: 0,
    beneficio_2026: 0,
    beneficio_2027: 0,
    energia_2026: 0,
    energia_2027: 0,
    manutencao_2026: 0,
    manutencao_2027: 0,
    materiais_2026: 0,
    materiais_2027: 0,
    salarios_2026: 0,
    salarios_2027: 0,
    depreciacao_2026: 0,
    depreciacao_2027: 0,
    justifications: {},
    sort_order: 10,
    is_active: true,
    ...overrides,
  };
}

describe("comparative-cards calculations", () => {
  it("calcula TOTAL, R$/KG, diferença e percentual exatamente como o modelo", () => {
    const modelCard = makeCard({
      toneladas_2026: 27009326,
      toneladas_2027: 30205680,
      beneficio_2026: 11135819.85,
      beneficio_2027: 14492662.56,
      energia_2026: 11207396.07,
      energia_2027: 13171526.84,
      manutencao_2026: 6789182.19,
      manutencao_2027: 8818369.04,
      materiais_2026: 7525615.62,
      materiais_2027: 8980027.95,
      salarios_2026: 29390701.35,
      salarios_2027: 41649216.99,
      depreciacao_2026: 6474645.92,
      depreciacao_2027: 7314083.1,
      justifications: {
        energia: "Reajuste tarifário estimado",
      },
    });

    const computed = computeComparativeCard(modelCard);

    expect(computed.total2026).toBeCloseTo(72523361.0, 2);
    expect(computed.total2027).toBeCloseTo(94425886.48, 2);
    expect(computed.costPerKg2026).toBeCloseTo(2.6851, 3);
    expect(computed.costPerKg2027).toBeCloseTo(3.1261, 3);

    const totalRow = computed.rows.find((r) => r.key === "total")!;
    expect(totalRow.diff).toBeCloseTo(21902525.48, 2);
    expect(totalRow.pct! * 100).toBeCloseTo(30.2, 1);

    const rateRow = computed.rows.find((r) => r.key === "custo_kg")!;
    expect(rateRow.diff).toBeCloseTo(0.441, 2);
    expect(rateRow.pct! * 100).toBeCloseTo(16.42, 1);

    const energiaRow = computed.rows.find((r) => r.key === "energia")!;
    expect(energiaRow.justification).toBe("Reajuste tarifário estimado");
  });

  it("retorna null para percentuais quando 2026 for zero", () => {
    const empty = makeCard({
      toneladas_2027: 1000,
      energia_2027: 5000,
    });

    const computed = computeComparativeCard(empty);
    const energiaRow = computed.rows.find((r) => r.key === "energia")!;
    expect(energiaRow.diff).toBe(5000);
    expect(energiaRow.pct).toBeNull();
    expect(computed.costPerKg2026).toBeNull();
    expect(computed.costPerKg2027).toBe(5);
  });

  it("agrega múltiplos quadros ativos ignorando inativos", () => {
    const c1 = makeCard({
      id: "1",
      toneladas_2026: 1000,
      toneladas_2027: 1200,
      energia_2026: 3000,
      energia_2027: 3600,
      salarios_2026: 7000,
      salarios_2027: 8400,
      is_active: true,
    });
    const c2 = makeCard({
      id: "2",
      toneladas_2026: 2000,
      toneladas_2027: 2800,
      energia_2026: 5000,
      energia_2027: 6400,
      depreciacao_2026: 1000,
      depreciacao_2027: 1200,
      is_active: true,
    });
    const inactive = makeCard({
      id: "3",
      toneladas_2026: 99999,
      energia_2026: 99999,
      is_active: false,
    });

    const agg = aggregateComparativeCards([c1, c2, inactive], {
      id: "global",
      groupKey: "big_bag",
      name: "Consolidado Geral",
    });

    const computed = computeComparativeCard(agg);
    expect(agg.toneladas_2026).toBe(3000);
    expect(agg.toneladas_2027).toBe(4000);
    expect(computed.total2026).toBe(16000);
    expect(computed.total2027).toBe(19600);
    expect(computed.costPerKg2026).toBeCloseTo(16000 / 3000, 4);
    expect(computed.costPerKg2027).toBeCloseTo(19600 / 4000, 4);
  });
});
