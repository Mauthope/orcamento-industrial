import { EntityType, EntryKind, ProductLine } from "@/types/budget";

export interface RafitecEntitySeed {
  ccKey: string;
  slug: string;
  name: string;
  entity_type: EntityType;
  product_line: ProductLine;
  tracks_units: boolean;
  tracks_industrialization: boolean;
  industrialization_label: string;
  pis_cofins_rate: number;
  tracks_rent: boolean;
  tracks_investment: boolean;
  tracks_employee_cost?: boolean;
  sort_order: number;
}

export interface RafitecBudgetSeedRow {
  entity_slug: string;
  year: number;
  month: number;
  entry_kind: EntryKind;
  is_projected: boolean;
  volume_kg: number;
  total_expense: number;
  depreciation_expense: number;
  rent_expense: number;
  investment_expense: number;
  improvement_expense: number;
  units_produced: number;
  industrialization_cost: number;
  budgeted_reference_expense: number;
  notes: string | null;
}

export interface ParsedRafitecEntitySummary {
  slug: string;
  name: string;
  filiais: string[];
  realizedJanOctSum: number;
  activeMonthsCount: number;
  projectedMonthlyAvg: number;
  total2026Closing: number;
  budgeted2026Sum: number;
}

export interface ParsedRafitec2026Result {
  entities: RafitecEntitySeed[];
  budgets: RafitecBudgetSeedRow[];
  summaries: ParsedRafitecEntitySummary[];
  totals: {
    realizedJanOct: number;
    projectedNovDec: number;
    closing2026: number;
    budgeted2026: number;
  };
}

export function decodeCsvBuffer(buffer: Buffer): string {
  const utf8 = buffer.toString("utf8");
  if (utf8.includes("\uFFFD")) {
    return buffer.toString("latin1");
  }
  return utf8;
}

export function normalizeCcKey(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s*\/\s*/g, "/")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
}

export const RAFITEC_ENTITIES_CONFIG: RafitecEntitySeed[] = [
  {
    ccKey: "FABRICA CURITIBA",
    slug: "fabrica-curitiba",
    name: "Fábrica Curitiba",
    entity_type: "factory",
    product_line: "geral",
    tracks_units: false,
    tracks_industrialization: false,
    industrialization_label: "Industrialização",
    pis_cofins_rate: 0.0925,
    tracks_rent: false,
    tracks_investment: true,
    sort_order: 10,
  },
  {
    ccKey: "FABRICA 2",
    slug: "fabrica-2",
    name: "Fábrica 2",
    entity_type: "factory",
    product_line: "geral",
    tracks_units: false,
    tracks_industrialization: false,
    industrialization_label: "Industrialização",
    pis_cofins_rate: 0.0925,
    tracks_rent: false,
    tracks_investment: true,
    sort_order: 20,
  },
  {
    ccKey: "FABRICA 1",
    slug: "fabrica-1",
    name: "Fábrica 1",
    entity_type: "factory",
    product_line: "geral",
    tracks_units: false,
    tracks_industrialization: false,
    industrialization_label: "Industrialização",
    pis_cofins_rate: 0.0925,
    tracks_rent: false,
    tracks_investment: true,
    sort_order: 30,
  },
  {
    ccKey: "FABRICA ESPLANADA",
    slug: "fabrica-esplanada",
    name: "Fábrica Esplanada",
    entity_type: "big_bag",
    product_line: "bb_misto",
    tracks_units: true,
    tracks_industrialization: true,
    industrialization_label: "Industrialização de Big Bag",
    pis_cofins_rate: 0.0925,
    tracks_rent: false,
    tracks_investment: false,
    sort_order: 40,
  },
  {
    ccKey: "FABRICA IMPLAMERICA",
    slug: "fabrica-implamerica",
    name: "Fábrica Implamerica",
    entity_type: "factory",
    product_line: "geral",
    tracks_units: false,
    tracks_industrialization: false,
    industrialization_label: "Industrialização",
    pis_cofins_rate: 0.0925,
    tracks_rent: false,
    tracks_investment: true,
    sort_order: 50,
  },
  {
    ccKey: "FABRICA 3",
    slug: "fabrica-3",
    name: "Fábrica 3",
    entity_type: "big_bag",
    product_line: "bb_especial",
    tracks_units: true,
    tracks_industrialization: true,
    industrialization_label: "Industrialização de Big Bag",
    pis_cofins_rate: 0.0925,
    tracks_rent: false,
    tracks_investment: false,
    sort_order: 60,
  },
  {
    ccKey: "FABRICA BELTRAO",
    slug: "fabrica-beltrao",
    name: "Fábrica Beltrão",
    entity_type: "big_bag",
    product_line: "bb_fertilizante",
    tracks_units: true,
    tracks_industrialization: true,
    industrialization_label: "Industrialização de Big Bag",
    pis_cofins_rate: 0.0925,
    tracks_rent: false,
    tracks_investment: false,
    sort_order: 70,
  },
  {
    ccKey: "TERCEIROS",
    slug: "terceiros",
    name: "Terceiros",
    entity_type: "big_bag",
    product_line: "bb_misto",
    tracks_units: true,
    tracks_industrialization: true,
    industrialization_label: "Industrialização Terceiros",
    pis_cofins_rate: 0.0925,
    tracks_rent: false,
    tracks_investment: false,
    sort_order: 80,
  },
  {
    ccKey: "FABRICA AGRO",
    slug: "fabrica-agro",
    name: "Fábrica Agro",
    entity_type: "factory",
    product_line: "geral",
    tracks_units: false,
    tracks_industrialization: false,
    industrialization_label: "Industrialização",
    pis_cofins_rate: 0.0925,
    tracks_rent: false,
    tracks_investment: true,
    sort_order: 90,
  },
  {
    ccKey: "FABRICA GRAMA CURITIBA",
    slug: "fabrica-grama-curitiba",
    name: "Fábrica Grama Curitiba",
    entity_type: "factory",
    product_line: "geral",
    tracks_units: false,
    tracks_industrialization: false,
    industrialization_label: "Industrialização",
    pis_cofins_rate: 0.0925,
    tracks_rent: false,
    tracks_investment: true,
    sort_order: 100,
  },
  {
    ccKey: "FABRICA BIG BAG PARANA",
    slug: "fabrica-big-bag-parana",
    name: "Fábrica Big Bag Paraná",
    entity_type: "big_bag",
    product_line: "bb_misto",
    tracks_units: true,
    tracks_industrialization: true,
    industrialization_label: "Industrialização de Big Bag",
    pis_cofins_rate: 0.0925,
    tracks_rent: false,
    tracks_investment: false,
    sort_order: 110,
  },
  {
    ccKey: "PIRAQUARA",
    slug: "piraquara",
    name: "Piraquara",
    entity_type: "factory",
    product_line: "geral",
    tracks_units: false,
    tracks_industrialization: false,
    industrialization_label: "Industrialização",
    pis_cofins_rate: 0.0925,
    tracks_rent: false,
    tracks_investment: true,
    sort_order: 120,
  },
  {
    ccKey: "LOGISTICA",
    slug: "logistica",
    name: "Logística",
    entity_type: "support",
    product_line: "logistica",
    tracks_units: false,
    tracks_industrialization: false,
    industrialization_label: "Industrialização",
    pis_cofins_rate: 0.0925,
    tracks_rent: true,
    tracks_investment: false,
    tracks_employee_cost: true,
    sort_order: 130,
  },
  {
    ccKey: "GERAIS DAS FABRICAS",
    slug: "gerais-das-fabricas",
    name: "Gerais das Fábricas",
    entity_type: "support",
    product_line: "geral",
    tracks_units: false,
    tracks_industrialization: false,
    industrialization_label: "Industrialização",
    pis_cofins_rate: 0.0925,
    tracks_rent: true,
    tracks_investment: false,
    tracks_employee_cost: false,
    sort_order: 140,
  },
  {
    ccKey: "PCP/CLICHERIA",
    slug: "pcp-clicheria",
    name: "PCP/Clicheria",
    entity_type: "support",
    product_line: "clicheria",
    tracks_units: false,
    tracks_industrialization: false,
    industrialization_label: "Industrialização",
    pis_cofins_rate: 0.0925,
    tracks_rent: true,
    tracks_investment: false,
    tracks_employee_cost: true,
    sort_order: 150,
  },
  {
    ccKey: "COMITE LEAN",
    slug: "comite-lean",
    name: "Comitê Lean",
    entity_type: "support",
    product_line: "geral",
    tracks_units: false,
    tracks_industrialization: false,
    industrialization_label: "Industrialização",
    pis_cofins_rate: 0.0925,
    tracks_rent: false,
    tracks_investment: false,
    tracks_employee_cost: true,
    sort_order: 160,
  },
];

const ALIAS_TO_SLUG: Record<string, string> = {
  "FABRICA 01": "fabrica-1",
  "FABRICA 02": "fabrica-2",
  "FABRICA 03": "fabrica-3",
  "FARBICA AGRO": "fabrica-agro",
  "BELTRAO": "fabrica-beltrao",
  "ESPLANADA": "fabrica-esplanada",
  "IMPLAMERICA": "fabrica-implamerica",
  "MANAUS": "fabrica-implamerica",
  "CLICHERIA": "pcp-clicheria",
  "PCP CLICHERIA": "pcp-clicheria",
  "BIG BAG PARANA": "fabrica-big-bag-parana",
  "GRAMA CURITIBA": "fabrica-grama-curitiba",
  "AGRO": "fabrica-agro",
  "LEAN": "comite-lean",
};

export function resolveRafitecEntitySlug(rawName: string): string | null {
  const key = normalizeCcKey(rawName);
  const direct = RAFITEC_ENTITIES_CONFIG.find(
    (c) => c.ccKey === key || normalizeCcKey(c.name) === key || c.slug.toUpperCase() === key
  );
  if (direct) return direct.slug;
  return ALIAS_TO_SLUG[key] ?? null;
}

function parsePtBrDecimal(raw: string | undefined): number {
  if (!raw) return 0;
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  const val = Number(trimmed.replace(",", "."));
  return Number.isFinite(val) ? val : 0;
}

function round4(val: number): number {
  if (!Number.isFinite(val) || val <= 0) return 0;
  return Math.round(val * 10000) / 10000;
}

export function parseRafitec2026Csv(csvContent: string): ParsedRafitec2026Result {
  const lines = csvContent.split(/\r?\n/);
  const accumulators = new Map<
    string,
    {
      filiais: Set<string>;
      realJanOct: number[];
      orcJanDec: number[];
    }
  >();

  for (const cfg of RAFITEC_ENTITIES_CONFIG) {
    accumulators.set(cfg.slug, {
      filiais: new Set(),
      realJanOct: Array(10).fill(0),
      orcJanDec: Array(12).fill(0),
    });
  }

  let insideFooter = false;
  for (let r = 2; r < lines.length; r++) {
    const line = lines[r];
    if (!line) continue;
    if (line.startsWith('"Filtros')) {
      insideFooter = true;
      continue;
    }
    if (insideFooter) continue;

    const cols = line.split(";");
    const filial = (cols[0] ?? "").trim();
    const cc = (cols[1] ?? "").trim();
    if (!filial || filial.toUpperCase() === "TOTAL") continue;
    if (!cc || cc.toUpperCase() === "TOTAL") continue;

    const slug = resolveRafitecEntitySlug(cc);
    if (!slug) {
      throw new Error(`Centro de custo não mapeado no CSV: "${cc}" (Filial: "${filial}")`);
    }

    const acc = accumulators.get(slug)!;
    acc.filiais.add(filial);

    for (let m = 1; m <= 10; m++) {
      const orcVal = parsePtBrDecimal(cols[2 + (m - 1) * 2]);
      const realVal = parsePtBrDecimal(cols[3 + (m - 1) * 2]);
      acc.orcJanDec[m - 1] += orcVal;
      acc.realJanOct[m - 1] += realVal;
    }

    // Coluna 22 = 11/2026-ORÇADO; Coluna 23 = 11/2026-REALIZADO (ignorado p/ usar média projetada); Coluna 24 = 12/2026-ORÇADO
    acc.orcJanDec[10] += parsePtBrDecimal(cols[22]);
    acc.orcJanDec[11] += parsePtBrDecimal(cols[24]);
  }

  const budgets: RafitecBudgetSeedRow[] = [];
  const summaries: ParsedRafitecEntitySummary[] = [];

  let totalRealizedJanOct = 0;
  let totalProjectedNovDec = 0;
  let totalBudgeted2026 = 0;

  for (const cfg of RAFITEC_ENTITIES_CONFIG) {
    const acc = accumulators.get(cfg.slug)!;
    const cleanJanOct = acc.realJanOct.map((v) => round4(Math.max(0, v)));
    const cleanOrc = acc.orcJanDec.map((v) => round4(Math.max(0, v)));

    const activeMonths = cleanJanOct.filter((v) => v > 1);
    const projectedAvg =
      activeMonths.length > 0
        ? round4(activeMonths.reduce((s, v) => s + v, 0) / activeMonths.length)
        : 0;

    const sumJanOct = cleanJanOct.reduce((s, v) => s + v, 0);
    const sumOrc12 = cleanOrc.reduce((s, v) => s + v, 0);
    const closing2026 = sumJanOct + projectedAvg * 2;

    totalRealizedJanOct += sumJanOct;
    totalProjectedNovDec += projectedAvg * 2;
    totalBudgeted2026 += sumOrc12;

    summaries.push({
      slug: cfg.slug,
      name: cfg.name,
      filiais: Array.from(acc.filiais),
      realizedJanOctSum: Number(sumJanOct.toFixed(2)),
      activeMonthsCount: activeMonths.length,
      projectedMonthlyAvg: Number(projectedAvg.toFixed(2)),
      total2026Closing: Number(closing2026.toFixed(2)),
      budgeted2026Sum: Number(sumOrc12.toFixed(2)),
    });

    for (let m = 1; m <= 10; m++) {
      budgets.push({
        entity_slug: cfg.slug,
        year: 2026,
        month: m,
        entry_kind: "realized",
        is_projected: false,
        volume_kg: 0,
        total_expense: cleanJanOct[m - 1],
        depreciation_expense: 0,
        rent_expense: 0,
        investment_expense: 0,
        improvement_expense: 0,
        units_produced: 0,
        industrialization_cost: 0,
        budgeted_reference_expense: cleanOrc[m - 1],
        notes: null,
      });
    }

    for (const m of [11, 12]) {
      budgets.push({
        entity_slug: cfg.slug,
        year: 2026,
        month: m,
        entry_kind: "projected",
        is_projected: true,
        volume_kg: 0,
        total_expense: projectedAvg,
        depreciation_expense: 0,
        rent_expense: 0,
        investment_expense: 0,
        improvement_expense: 0,
        units_produced: 0,
        industrialization_cost: 0,
        budgeted_reference_expense: cleanOrc[m - 1],
        notes: `Valor projetado pela média dos ${activeMonths.length} meses ativos de 2026`,
      });
    }
  }

  return {
    entities: RAFITEC_ENTITIES_CONFIG,
    budgets,
    summaries,
    totals: {
      realizedJanOct: Number(totalRealizedJanOct.toFixed(2)),
      projectedNovDec: Number(totalProjectedNovDec.toFixed(2)),
      closing2026: Number((totalRealizedJanOct + totalProjectedNovDec).toFixed(2)),
      budgeted2026: Number(totalBudgeted2026.toFixed(2)),
    },
  };
}

export interface RafitecProductionPatchRow {
  entity_slug: string;
  year: number;
  month: number;
  tracks_employee_cost: boolean;
  volume_kg: number;
  budgeted_reference_volume_kg: number;
  employee_cost: number;
  budgeted_reference_employee_cost: number;
}

export interface ParsedRafitecProductionResult {
  rows: RafitecProductionPatchRow[];
  entitiesProcessed: string[];
  employeeCostSlugs: string[];
  productionSlugs: string[];
}

export function parseRafitec2026ProductionCsv(csvContent: string): ParsedRafitecProductionResult {
  const lines = csvContent.split(/\r?\n/);

  const buckets = new Map<
    string,
    {
      hasProduction: boolean;
      hasEmployeeCost: boolean;
      realProd: (number | null)[];
      projProd: (number | null)[];
      orcProd: (number | null)[];
      realEmp: (number | null)[];
      orcEmp: (number | null)[];
    }
  >();

  let currentSlug: string | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const cols = line.split(",");
    const c0 = (cols[0] ?? "").trim();
    const c1 = (cols[1] ?? "").trim();
    const c2 = (cols[2] ?? "").trim();

    // Linha de cabeçalho de entidade: "FÁBRICA 01,,"
    if (c0 && c1 === "" && c2 === "") {
      const slug = resolveRafitecEntitySlug(c0);
      if (!slug) {
        throw new Error(`Entidade não mapeada no CSV de produção: "${c0}"`);
      }
      currentSlug = slug;
      if (!buckets.has(slug)) {
        buckets.set(slug, {
          hasProduction: false,
          hasEmployeeCost: false,
          realProd: Array(12).fill(null),
          projProd: Array(12).fill(null),
          orcProd: Array(12).fill(null),
          realEmp: Array(12).fill(null),
          orcEmp: Array(12).fill(null),
        });
      }
      continue;
    }

    if (c0.toUpperCase() === "TIPO" || !currentSlug) continue;

    const tipoNorm = normalizeCcKey(c0);
    const match = c1.match(/^(\d{2})\/(\d{4})-(.+)$/);
    if (!match) continue;
    const month = Number(match[1]);
    const year = Number(match[2]);
    const kindStr = normalizeCcKey(match[3]);
    if (year !== 2026 || month < 1 || month > 12) continue;

    const val =
      !c2 || c2.toLowerCase().includes("em branco")
        ? null
        : Number(c2.replace(",", "."));
    const numericVal = val !== null && Number.isFinite(val) ? round4(Math.max(0, val)) : null;

    const bucket = buckets.get(currentSlug)!;
    if (tipoNorm === "PRODUCAO") {
      bucket.hasProduction = true;
      if (kindStr === "REALIZADO") bucket.realProd[month - 1] = numericVal;
      else if (kindStr === "PROJETADO") bucket.projProd[month - 1] = numericVal;
      else if (kindStr === "ORCADO") bucket.orcProd[month - 1] = numericVal;
    } else if (tipoNorm === "CUSTO FUNCIONARIO") {
      bucket.hasEmployeeCost = true;
      if (kindStr === "REALIZADO") bucket.realEmp[month - 1] = numericVal;
      else if (kindStr === "ORCADO") bucket.orcEmp[month - 1] = numericVal;
    }
  }

  const rows: RafitecProductionPatchRow[] = [];
  const employeeCostSlugs: string[] = [];
  const productionSlugs: string[] = [];

  for (const [slug, b] of buckets.entries()) {
    const isEmployeeEntity = b.hasEmployeeCost && !b.hasProduction;
    if (isEmployeeEntity) employeeCostSlugs.push(slug);
    else if (b.hasProduction) productionSlugs.push(slug);

    // Calcula média dos meses ativos (Jan–Out) para projetar Nov e Dez/2026 mantendo consistência com os gastos
    const activeProd = b.realProd
      .slice(0, 10)
      .filter((v): v is number => v !== null && v > 0);
    const avgProjProd =
      activeProd.length > 0
        ? round4(activeProd.reduce((s, v) => s + v, 0) / activeProd.length)
        : 0;

    const activeEmp = b.realEmp
      .slice(0, 10)
      .filter((v): v is number => v !== null && v > 0);
    const avgProjEmp =
      activeEmp.length > 0
        ? round4(activeEmp.reduce((s, v) => s + v, 0) / activeEmp.length)
        : 0;

    for (let m = 1; m <= 12; m++) {
      const isNovDec = m >= 11;
      const vol = isEmployeeEntity
        ? 0
        : isNovDec
          ? (b.projProd[m - 1] ?? avgProjProd)
          : (b.realProd[m - 1] ?? 0);
      const refVol = isEmployeeEntity ? 0 : (b.orcProd[m - 1] ?? 0);
      const emp = isEmployeeEntity
        ? isNovDec
          ? avgProjEmp
          : (b.realEmp[m - 1] ?? 0)
        : 0;
      const refEmp = isEmployeeEntity ? (b.orcEmp[m - 1] ?? 0) : 0;

      rows.push({
        entity_slug: slug,
        year: 2026,
        month: m,
        tracks_employee_cost: isEmployeeEntity,
        volume_kg: vol,
        budgeted_reference_volume_kg: refVol,
        employee_cost: emp,
        budgeted_reference_employee_cost: refEmp,
      });
    }
  }

  return {
    rows,
    entitiesProcessed: Array.from(buckets.keys()),
    employeeCostSlugs,
    productionSlugs,
  };
}
