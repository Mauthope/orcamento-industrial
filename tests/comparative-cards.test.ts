import { describe, expect, it } from "vitest";
import {
  aggregateComparativeCards,
  computeComparativeCard,
  computeJustificationCardTotal,
} from "../src/lib/budget/comparative-cards";
import {
  canEditJustificativaGroup,
  RESUMO_EDITING_ENABLED,
} from "../src/lib/budget/editing-flags";
import { ComparativeCardRecord, JustificationRowItem } from "../src/types/comparative-cards";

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
    custom_rows: [],
    sort_order: 10,
    is_active: true,
    ...overrides,
  };
}

describe("justificativa / comparative-cards calculations", () => {
  it("soma apenas linhas em R$ no TOTAL (ignorando linhas em Qtd como MÃO DE OBRA = 17)", () => {
    const rows: JustificationRowItem[] = [
      {
        id: "1",
        label: "RECUPERADORA",
        unit: "currency",
        value: 758648.96,
        justification: "MDO e INSUMOS",
      },
      {
        id: "2",
        label: "ENERGIA",
        unit: "currency",
        value: 3690916.68,
        justification: "RULLI , RECUPERADORA e SACARIA E AUMENTOS DE PRODUÇÃO DAS DEMAIS",
      },
      {
        id: "3",
        label: "DEPRECIAÇÃO",
        unit: "currency",
        value: 1882614.47,
        justification: "RECUPERADORA, CONTRUÇÕES",
      },
      {
        id: "4",
        label: "LEAN",
        unit: "currency",
        value: 456877.24,
        justification: "Setor novo",
      },
      {
        id: "5",
        label: "MÃO DE OBRA",
        unit: "quantity",
        value: 17,
        justification: "5-Recup/ 10-Rulli Lona / 2-Lean",
      },
    ];

    expect(computeJustificationCardTotal(rows)).toBeCloseTo(6789057.35, 2);
  });

  it("retorna zero quando não há linhas ou há apenas linhas de quantidade", () => {
    expect(computeJustificationCardTotal([])).toBe(0);
    expect(
      computeJustificationCardTotal([
        { id: "1", label: "MÃO DE OBRA", unit: "quantity", value: 17, justification: "" },
      ])
    ).toBe(0);
  });

  it("mantém cálculo comparativo e agregação retrocompatíveis", () => {
    const c1 = makeCard({
      id: "1",
      toneladas_2026: 1000,
      toneladas_2027: 1200,
      energia_2026: 3000,
      energia_2027: 3600,
      is_active: true,
    });
    const agg = aggregateComparativeCards([c1], {
      id: "g",
      groupKey: "big_bag",
      name: "Geral",
    });
    const computed = computeComparativeCard(agg);
    expect(computed.total2026).toBe(3000);
    expect(computed.total2027).toBe(3600);
  });

  it("libera edição na aba Justificativa apenas para Implamerica mantendo /resumo bloqueado", () => {
    expect(RESUMO_EDITING_ENABLED).toBe(false);
    expect(canEditJustificativaGroup("implamerica")).toBe(true);
    expect(canEditJustificativaGroup("big_bag")).toBe(false);
    expect(canEditJustificativaGroup("curitiba")).toBe(false);
    expect(canEditJustificativaGroup("xaxim")).toBe(false);
    expect(canEditJustificativaGroup("areas_apoio")).toBe(false);
  });
});
