import zlib from "node:zlib";
import { normalizeCcKey, resolveRafitecEntitySlug } from "@/lib/budget/rafitec-import";

export interface Parsed2027BudgetRow {
  entity_slug: string;
  year: number;
  month: number;
  entry_kind: "budgeted";
  is_projected: false;
  volume_kg: number;
  total_expense: number;
  depreciation_expense: number;
  rent_expense: number;
  investment_expense: number;
  improvement_expense: number;
  units_produced: number;
  industrialization_cost: number;
  employee_cost: number;
  notes: string | null;
}

export interface Parsed2027EntityResult {
  entitySlug: string;
  sourceFileName: string;
  sheetName: string;
  costCentersCount: number;
  rows: Parsed2027BudgetRow[];
  totals: {
    totalExpense: number;
    depreciationExpense: number;
    rentExpense: number;
    volumeKg: number;
    costPerKg: number | null;
    avgEmployeeCost: number | null;
  };
}

function round4(val: number): number {
  if (!Number.isFinite(val) || val <= 0) return 0;
  return Math.round(val * 10000) / 10000;
}

function decodeXmlEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

/**
 * Leitor ZIP minimalista (zero dependências externas) para arquivos .xlsx (OOXML).
 * Lê o End of Central Directory (PK\x05\x06) e extrai os XMLs internos em memória.
 */
function readZipEntries(buffer: Buffer): Map<string, Buffer> {
  const entries = new Map<string, Buffer>();

  // Localiza EOCD (End of Central Directory) de trás para frente
  let eocdOffset = -1;
  const minOffset = Math.max(0, buffer.length - 65557);
  for (let i = buffer.length - 22; i >= minOffset; i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error("Arquivo .xlsx inválido (cabeçalho ZIP EOCD não encontrado).");
  }

  const cdCount = buffer.readUInt16LE(eocdOffset + 10);
  let cdOffset = buffer.readUInt32LE(eocdOffset + 16);

  for (let idx = 0; idx < cdCount; idx++) {
    if (buffer.readUInt32LE(cdOffset) !== 0x02014b50) break;

    const method = buffer.readUInt16LE(cdOffset + 10);
    const compressedSize = buffer.readUInt32LE(cdOffset + 20);
    const nameLen = buffer.readUInt16LE(cdOffset + 28);
    const extraLen = buffer.readUInt16LE(cdOffset + 30);
    const commentLen = buffer.readUInt16LE(cdOffset + 32);
    const localHeaderOffset = buffer.readUInt32LE(cdOffset + 42);

    const fileName = buffer.toString("utf8", cdOffset + 46, cdOffset + 46 + nameLen);
    cdOffset += 46 + nameLen + extraLen + commentLen;

    if (buffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) continue;
    const localNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const compressed = buffer.subarray(dataStart, dataStart + compressedSize);

    if (method === 0) {
      entries.set(fileName, Buffer.from(compressed));
    } else if (method === 8) {
      entries.set(fileName, zlib.inflateRawSync(compressed));
    }
  }

  return entries;
}

const MONTH_HEADER_MAP: Record<string, number> = {
  JANEIRO: 1,
  FEVEREIRO: 2,
  MARCO: 3,
  ABRIL: 4,
  MAIO: 5,
  JUNHO: 6,
  JULHO: 7,
  AGOSTO: 8,
  SETEMBRO: 9,
  OUTUBRO: 10,
  NOVEMBRO: 11,
  DEZEMBRO: 12,
};

function parseWorksheetRows(
  sheetXml: string,
  sharedStrings: string[]
): Array<{ rnum: number; cells: Record<string, string> }> {
  const rows: Array<{ rnum: number; cells: Record<string, string> }> = [];

  for (const rm of sheetXml.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)) {
    const rnum = Number((rm[1].match(/\br="(\d+)"/) || [])[1] || 0);
    const cells: Record<string, string> = {};

    for (const cm of rm[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const cattrs = cm[1];
      const cinner = cm[2] || "";
      const ref = (cattrs.match(/\br="([A-Z]+)\d+"/) || [])[1] || "";
      if (!ref) continue;
      const t = (cattrs.match(/\bt="([^"]+)"/) || [])[1] || "";

      let val = "";
      const vm = cinner.match(/<v>([\s\S]*?)<\/v>/);
      if (vm) {
        val = t === "s" ? sharedStrings[Number(vm[1])] ?? "" : vm[1];
      } else {
        const tm = cinner.match(/<t\b[^>]*>([\s\S]*?)<\/t>/);
        if (tm) val = decodeXmlEntities(tm[1]);
      }

      const trimmed = String(val).trim();
      if (trimmed !== "") {
        cells[ref] = trimmed;
      }
    }

    rows.push({ rnum, cells });
  }

  return rows;
}

export function parseRafitec2027Xlsx(
  buffer: Buffer,
  fileName: string,
  options?: { overrideEntitySlug?: string; year?: number }
): Parsed2027EntityResult {
  const year = options?.year ?? 2027;
  const entries = readZipEntries(buffer);

  const ssBuf = entries.get("xl/sharedStrings.xml");
  const sharedStrings: string[] = [];
  if (ssBuf) {
    const ssXml = ssBuf.toString("utf8");
    for (const m of ssXml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) {
      const parts: string[] = [];
      for (const tm of m[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)) {
        parts.push(decodeXmlEntities(tm[1]));
      }
      sharedStrings.push(parts.join(""));
    }
  }

  const wbXml = entries.get("xl/workbook.xml")?.toString("utf8") ?? "";
  const relsXml = entries.get("xl/_rels/workbook.xml.rels")?.toString("utf8") ?? "";
  const relMap: Record<string, string> = {};
  for (const m of relsXml.matchAll(/<Relationship\b[^>]*\bId="([^"]+)"[^>]*\bTarget="([^"]+)"/g)) {
    relMap[m[1]] = m[2];
  }
  for (const m of relsXml.matchAll(/<Relationship\b[^>]*\bTarget="([^"]+)"[^>]*\bId="([^"]+)"/g)) {
    relMap[m[2]] = m[1];
  }

  const sheets: Array<{ name: string; target: string }> = [];
  for (const m of wbXml.matchAll(/<sheet\b([^>]+)\/>/g)) {
    const attrs = m[1];
    const name = decodeXmlEntities((attrs.match(/\bname="([^"]+)"/) || [])[1] || "");
    const rid = (attrs.match(/\br:id="([^"]+)"/) || [])[1] || "";
    let target = relMap[rid] || "";
    if (target && !target.startsWith("xl/")) target = "xl/" + target.replace(/^\/+/, "");
    sheets.push({ name, target });
  }

  // Encontra a aba detalhada que contém os 12 meses (Janeiro..Dezembro) e linhas de GASTO FIXO
  let chosenSheet: { name: string; rows: Array<{ rnum: number; cells: Record<string, string> }> } | null =
    null;
  let monthColByMonth: Record<number, string> = {};

  for (const sh of sheets) {
    const xmlBuf = entries.get(sh.target);
    if (!xmlBuf) continue;
    const rows = parseWorksheetRows(xmlBuf.toString("utf8"), sharedStrings);
    const headerRow = rows.find((r) =>
      Object.values(r.cells).some((v) => normalizeCcKey(v) === "JANEIRO")
    );
    if (!headerRow) continue;

    const foundMonths: Record<number, string> = {};
    for (const [col, rawVal] of Object.entries(headerRow.cells)) {
      const mNum = MONTH_HEADER_MAP[normalizeCcKey(rawVal)];
      if (mNum && !foundMonths[mNum]) {
        foundMonths[mNum] = col;
      }
    }

    const hasGastoFixo = rows.some((r) => normalizeCcKey(r.cells.I ?? "") === "GASTO FIXO");
    if (Object.keys(foundMonths).length >= 12 && hasGastoFixo) {
      chosenSheet = { name: sh.name, rows };
      monthColByMonth = foundMonths;
      break;
    }
  }

  if (!chosenSheet) {
    throw new Error(
      `Não foi localizada aba de orçamento mensal (Janeiro..Dezembro + GASTO FIXO) em "${fileName}".`
    );
  }

  const baseName = fileName.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");
  const detectedFromColA = chosenSheet.rows
    .map((r) => r.cells.A ?? "")
    .find((v) => Boolean(v && normalizeCcKey(v) !== "FABRICA" && resolveRafitecEntitySlug(v)));

  const entitySlug =
    options?.overrideEntitySlug ??
    resolveRafitecEntitySlug(baseName) ??
    (detectedFromColA ? resolveRafitecEntitySlug(detectedFromColA) : null);

  if (!entitySlug) {
    throw new Error(`Não foi possível identificar a entidade oficial para o arquivo "${fileName}".`);
  }

  const monthExpense = Array(12).fill(0);
  const monthVolume = Array(12).fill(0);
  const monthDep = Array(12).fill(0);
  const monthRent = Array(12).fill(0);
  const monthHeadcount = Array(12).fill(0);
  const monthEmpWeighted = Array(12).fill(0);
  let costCentersCount = 0;

  // Para custo por funcionário ponderado por CC, acompanha o último headcount do bloco atual
  let currentCcHeadcount = Array(12).fill(0);

  for (const r of chosenSheet.rows) {
    const labelI = normalizeCcKey(r.cells.I ?? "");
    const pacoteG = normalizeCcKey(r.cells.G ?? "");
    const contaH = (r.cells.H ?? "").trim();

    if (labelI === "GASTO FIXO") {
      costCentersCount += 1;
      currentCcHeadcount = Array(12).fill(0);
      for (let m = 1; m <= 12; m++) {
        const val = Number(r.cells[monthColByMonth[m]] ?? 0) || 0;
        monthExpense[m - 1] += val;
      }
      continue;
    }

    if (labelI === "CAPACIDADE PRODUTIVA") {
      // Desconsidera volume de RECUPERADORA (reprocessamento de aparas/refugo, não produção final)
      const ccMeta = normalizeCcKey(
        `${r.cells.D ?? ""} ${r.cells.E ?? ""} ${r.cells.F ?? ""}`
      );
      if (ccMeta.includes("RECUPERAD")) {
        continue;
      }
      for (let m = 1; m <= 12; m++) {
        const val = Number(r.cells[monthColByMonth[m]] ?? 0) || 0;
        monthVolume[m - 1] += val;
      }
      continue;
    }

    if (labelI === "NUMERO DE FUNCIONARIOS") {
      for (let m = 1; m <= 12; m++) {
        const val = Number(r.cells[monthColByMonth[m]] ?? 0) || 0;
        currentCcHeadcount[m - 1] = val;
        monthHeadcount[m - 1] += val;
      }
      continue;
    }

    if (labelI === "CUSTO POR FUNCIONARIO") {
      for (let m = 1; m <= 12; m++) {
        const val = Number(r.cells[monthColByMonth[m]] ?? 0) || 0;
        const hc = currentCcHeadcount[m - 1];
        if (val > 0 && hc > 0) {
          monthEmpWeighted[m - 1] += val * hc;
        }
      }
      continue;
    }

    if (contaH && normalizeCcKey(contaH) !== "C. CONTABIL") {
      if (pacoteG.includes("DEPRECIA")) {
        for (let m = 1; m <= 12; m++) {
          const val = Number(r.cells[monthColByMonth[m]] ?? 0) || 0;
          monthDep[m - 1] += val;
        }
      } else if (pacoteG.includes("ALUGU")) {
        for (let m = 1; m <= 12; m++) {
          const val = Number(r.cells[monthColByMonth[m]] ?? 0) || 0;
          monthRent[m - 1] += val;
        }
      }
    }
  }

  const rows: Parsed2027BudgetRow[] = [];
  let sumExp = 0;
  let sumDep = 0;
  let sumRent = 0;
  let sumVol = 0;
  let sumEmp = 0;
  let empMonths = 0;

  for (let m = 1; m <= 12; m++) {
    const exp = round4(monthExpense[m - 1]);
    const vol = round4(monthVolume[m - 1]);
    const dep = round4(monthDep[m - 1]);
    const rent = round4(monthRent[m - 1]);
    const emp =
      monthHeadcount[m - 1] > 0
        ? round4(monthEmpWeighted[m - 1] / monthHeadcount[m - 1])
        : 0;

    sumExp += exp;
    sumDep += dep;
    sumRent += rent;
    sumVol += vol;
    if (emp > 0) {
      sumEmp += emp;
      empMonths += 1;
    }

    rows.push({
      entity_slug: entitySlug,
      year,
      month: m,
      entry_kind: "budgeted",
      is_projected: false,
      volume_kg: vol,
      total_expense: exp,
      depreciation_expense: dep,
      rent_expense: rent,
      investment_expense: 0,
      improvement_expense: 0,
      units_produced: 0,
      industrialization_cost: 0,
      employee_cost: vol > 0 ? 0 : emp,
      notes: `Importado de ${fileName} (${costCentersCount} CCs)`,
    });
  }

  return {
    entitySlug,
    sourceFileName: fileName,
    sheetName: chosenSheet.name,
    costCentersCount,
    rows,
    totals: {
      totalExpense: Number(sumExp.toFixed(2)),
      depreciationExpense: Number(sumDep.toFixed(2)),
      rentExpense: Number(sumRent.toFixed(2)),
      volumeKg: Number(sumVol.toFixed(2)),
      costPerKg: sumVol > 0 ? Number((sumExp / sumVol).toFixed(4)) : null,
      avgEmployeeCost: empMonths > 0 ? Number((sumEmp / empMonths).toFixed(2)) : null,
    },
  };
}
