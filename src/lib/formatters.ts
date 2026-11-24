export function formatCurrency(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return "R$ 0,00";
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatCompactCurrency(value: number): string {
  if (!Number.isFinite(value)) return "R$ 0";
  const abs = Math.abs(value);
  if (abs >= 1_000_000) {
    return `R$ ${(value / 1_000_000).toLocaleString("pt-BR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}M`;
  }
  if (abs >= 1_000) {
    return `R$ ${(value / 1_000).toLocaleString("pt-BR", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    })}k`;
  }
  return formatCurrency(value, 0);
}

export function formatUnitCurrency(value: number | null | undefined, unit = "kg"): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "-";
  return `R$ ${value.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  })}/${unit}`;
}

export function formatWeightKg(value: number): string {
  if (!Number.isFinite(value)) return "0 kg";
  return `${Math.round(value).toLocaleString("pt-BR")} kg`;
}

export function formatTons(kgValue: number): string {
  if (!Number.isFinite(kgValue)) return "0,0 t";
  return `${(kgValue / 1000).toLocaleString("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })} t`;
}

export function formatUnits(value: number): string {
  if (!Number.isFinite(value)) return "0 un";
  return `${Math.round(value).toLocaleString("pt-BR")} un`;
}

export function formatDeltaPct(delta: number | null | undefined): string {
  if (delta === null || delta === undefined || !Number.isFinite(delta)) return "N/D";
  const pct = delta * 100;
  const sign = pct > 0.005 ? "+" : "";
  return `${sign}${pct.toLocaleString("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`;
}

export function parseLocaleNumber(raw: string | number): number {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : 0;
  const cleaned = raw.trim().replace(/\s+/g, "");
  if (!cleaned) return 0;

  // Suporta formatos pt-BR (1.234,56) e en-US (1234.56)
  const hasComma = cleaned.includes(",");
  const hasDot = cleaned.includes(".");
  let normalized = cleaned;
  if (hasComma && hasDot) {
    normalized =
      cleaned.lastIndexOf(",") > cleaned.lastIndexOf(".")
        ? cleaned.replace(/\./g, "").replace(",", ".")
        : cleaned.replace(/,/g, "");
  } else if (hasComma) {
    normalized = cleaned.replace(",", ".");
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

const MONTH_NAMES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

const MONTH_SHORT = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

export function getMonthName(month: number): string {
  return MONTH_NAMES[month - 1] ?? `Mês ${month}`;
}

export function getMonthShort(month: number): string {
  return MONTH_SHORT[month - 1] ?? `M${month}`;
}

export function getSemesterLabel(year: number, semester: 1 | 2): string {
  return `${semester}º Sem ${year}`;
}
