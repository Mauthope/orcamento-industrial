"use client";

import React, { useMemo, useState } from "react";
import {
  Building2,
  Check,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  Pencil,
  Users,
  X,
} from "lucide-react";
import { CostBasis } from "@/types/budget";
import {
  ExecutiveDeltaPair,
  ExecutiveManualCardRecord,
  ExecutiveManualCardUpsertInput,
  ExecutiveMetricMode,
  ExecutiveRatePair,
  isTrabalhistaCard,
} from "@/types/executive-cards";
import {
  computeExecutiveCardMetrics,
  computeNumericSavepointVariance,
  computeRateSavepointVariance,
  parsePtBrClipboardNumber,
  SavepointVarianceResult,
} from "@/lib/budget/executive-cards";
import { formatCurrency, formatTons, formatWeightKg } from "@/lib/formatters";
import { cn } from "@/lib/utils";

interface ExecutiveManualCardProps {
  card: ExecutiveManualCardRecord;
  costBasis: CostBasis;
  showTons: boolean;
  isHero?: boolean;
  heroCardClassName?: string;
  heroHeaderClassName?: string;
  heroIconClassName?: string;
  editable?: boolean;
  lockedBudget2027?: boolean;
  lockedBudget2026?: boolean;
  lockedDepreciation?: boolean;
  statusBadge?: { label: string; active: boolean };
  baselineCard?: ExecutiveManualCardRecord | null;
  showSavepointVariance?: boolean;
  presentationMode?: boolean;
  isFullWidth?: boolean;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
  onSaveCard?: (payload: ExecutiveManualCardUpsertInput) => Promise<void>;
  onRestoreAuto?: () => Promise<void>;
}

type CardDisplaySize = "default" | "presentation" | "presentation_wide" | "expanded";

const CARD_SIZE_STYLES: Record<
  CardDisplaySize,
  {
    tableText: string;
    thRow: string;
    thPad: string;
    thBadge: string;
    tdLabel: string;
    tdValue: string;
    tdValue2026Font: string;
    tdDiff: string;
    tdCpkLabel: string;
    tdCpkValue: string;
    tdCpkDiff: string;
    tdPct: string;
    headerPad: string;
    headerIconBox: string;
    headerIcon: string;
    hintText: string;
    varianceText: string;
    pillText: string;
    subtitleText: string;
  }
> = {
  default: {
    tableText: "text-[10.5px] xl:text-xs",
    thRow: "text-[10px]",
    thPad: "py-2.5 px-1.5 xl:px-2.5",
    thBadge: "px-1.5 xl:px-2 py-0.5 text-[10px] xl:text-[10.5px]",
    tdLabel: "py-2.5 px-2.5 sm:px-3",
    tdValue: "py-2 px-2 sm:px-2.5",
    tdValue2026Font: "font-mono",
    tdDiff: "py-2.5 px-2 sm:px-2.5",
    tdCpkLabel: "py-2.5 px-2.5 sm:px-3 font-extrabold",
    tdCpkValue: "py-2 px-2 sm:px-2.5 text-xs sm:text-sm font-mono",
    tdCpkDiff: "py-2.5 px-2 sm:px-2.5 font-mono",
    tdPct: "py-2.5 px-2",
    headerPad: "px-4 py-3.5",
    headerIconBox: "w-9 h-9",
    headerIcon: "w-4 h-4",
    hintText: "text-[11px]",
    varianceText: "text-[10.5px] px-1.5 py-0.5",
    pillText: "px-2 py-0.5 text-[10.5px]",
    subtitleText: "text-[9.5px]",
  },
  presentation: {
    tableText: "text-[11px] xl:text-[12.5px] 2xl:text-[13.5px] font-sans",
    thRow: "text-[10px] xl:text-[11px]",
    thPad: "py-2.5 px-1.5 xl:px-2",
    thBadge: "px-1.5 xl:px-2 py-0.5 text-[10px] xl:text-[11px]",
    tdLabel: "py-3 px-2 xl:px-2.5 text-[11px] xl:text-xs",
    tdValue: "py-3 px-1.5 xl:px-2 text-[11.5px] xl:text-[12.5px] 2xl:text-[13.5px] font-sans lining-nums",
    tdValue2026Font: "font-sans lining-nums",
    tdDiff: "py-3 px-1.5 xl:px-2 text-[11.5px] xl:text-[12.5px] 2xl:text-[13.5px] font-sans lining-nums",
    tdCpkLabel: "py-3.5 px-2 xl:px-2.5 text-xs xl:text-sm font-black",
    tdCpkValue: "py-3.5 px-1.5 xl:px-2 text-sm sm:text-base xl:text-lg font-sans lining-nums",
    tdCpkDiff: "py-3.5 px-1.5 xl:px-2 text-xs sm:text-sm xl:text-base font-sans lining-nums",
    tdPct: "py-3 px-1 xl:px-1.5",
    headerPad: "px-4 py-3",
    headerIconBox: "w-9 h-9",
    headerIcon: "w-4 h-4",
    hintText: "text-[10.5px] xl:text-[11.5px]",
    varianceText: "text-[10px] xl:text-[11px] px-1.5 py-0.5",
    pillText: "px-1.5 xl:px-2 py-0.5 text-[10.5px] xl:text-[11.5px]",
    subtitleText: "text-[10px]",
  },
  presentation_wide: {
    tableText: "text-[13px] sm:text-sm xl:text-[16px] font-sans",
    thRow: "text-[11px] sm:text-xs",
    thPad: "py-3 px-2.5 xl:px-4",
    thBadge: "px-2.5 py-0.5 text-xs sm:text-[13px]",
    tdLabel: "py-3.5 px-3 sm:px-5 text-xs sm:text-sm xl:text-base",
    tdValue: "py-3.5 px-2.5 sm:px-4 text-sm sm:text-base xl:text-[17px] font-sans lining-nums",
    tdValue2026Font: "font-sans lining-nums",
    tdDiff: "py-3.5 px-2.5 sm:px-4 text-sm sm:text-base xl:text-[17px] font-sans lining-nums",
    tdCpkLabel: "py-4 px-3 sm:px-5 text-sm sm:text-base xl:text-lg font-black",
    tdCpkValue: "py-4 px-2.5 sm:px-4 text-lg sm:text-xl xl:text-2xl font-sans lining-nums",
    tdCpkDiff: "py-4 px-2.5 sm:px-4 text-base sm:text-lg xl:text-xl font-sans lining-nums",
    tdPct: "py-3.5 px-2.5 sm:px-3",
    headerPad: "px-5 sm:px-6 py-3.5",
    headerIconBox: "w-10 h-10",
    headerIcon: "w-5 h-5",
    hintText: "text-xs sm:text-sm",
    varianceText: "text-xs px-2 py-0.5",
    pillText: "px-2.5 py-1 text-xs sm:text-sm",
    subtitleText: "text-[11px]",
  },
  expanded: {
    tableText: "text-lg sm:text-xl font-sans",
    thRow: "text-sm sm:text-base",
    thPad: "py-4 px-4 sm:px-6",
    thBadge: "px-3.5 py-1 text-base sm:text-lg",
    tdLabel: "py-5 sm:py-6 px-5 sm:px-7 text-base sm:text-xl",
    tdValue: "py-5 sm:py-6 px-4 sm:px-6 text-lg sm:text-2xl font-sans lining-nums",
    tdValue2026Font: "font-sans lining-nums",
    tdDiff: "py-5 sm:py-6 px-4 sm:px-6 text-lg sm:text-2xl font-sans lining-nums",
    tdCpkLabel: "py-6 sm:py-7 px-5 sm:px-7 text-lg sm:text-2xl font-black",
    tdCpkValue: "py-6 sm:py-7 px-4 sm:px-6 text-2xl sm:text-4xl font-sans lining-nums",
    tdCpkDiff: "py-6 sm:py-7 px-4 sm:px-6 text-xl sm:text-3xl font-sans lining-nums",
    tdPct: "py-5 sm:py-6 px-3.5 sm:px-5",
    headerPad: "px-6 sm:px-8 py-5 sm:py-6",
    headerIconBox: "w-12 h-12",
    headerIcon: "w-6 h-6",
    hintText: "text-base sm:text-lg",
    varianceText: "text-sm sm:text-base px-3 py-1",
    pillText: "px-3.5 py-1.5 text-base sm:text-lg",
    subtitleText: "text-xs sm:text-sm",
  },
};

function formatEditableRateInput(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "";
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(val);
}

function parseOptionalNonNegative(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = parsePtBrClipboardNumber(trimmed);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

interface PairHintSpec {
  text: string;
  changed: boolean;
  titlePrefix: string;
}

interface VarianceHintSpec {
  text: string;
  prefix?: string;
  sentiment: "positive" | "negative" | "neutral";
  title: string;
}

interface RowBaselineHints {
  c2026: PairHintSpec | null;
  c2027: PairHintSpec | null;
  diff: PairHintSpec | null;
  pct: PairHintSpec | null;
  varianceDiff: VarianceHintSpec | null;
  variancePct: VarianceHintSpec | null;
}

function nearlyEqualNumber(a: number, b: number, tolerance = 0.01): boolean {
  return Math.abs(a - b) < tolerance;
}

function nearlyEqualNullable(a: number | null, b: number | null, tolerance = 0.0001): boolean {
  if (a === null && b === null) return true;
  if (a === null || b === null) return false;
  return Math.abs(a - b) < tolerance;
}

function buildVarianceHintPair(
  variance: SavepointVarianceResult | null,
  formatSignedDiff: (diff: number) => string,
  pctDecimals: number
): { varianceDiff: VarianceHintSpec | null; variancePct: VarianceHintSpec | null } {
  if (!variance || variance.diff === null) {
    return { varianceDiff: null, variancePct: null };
  }
  const diffText = formatSignedDiff(variance.diff);
  const pctTolerance = pctDecimals >= 2 ? 0.00005 : 0.0005;
  const normalizedPct =
    variance.pct !== null && Math.abs(variance.pct) < pctTolerance ? 0 : variance.pct;
  const pctText = formatPct(normalizedPct, pctDecimals);

  return {
    varianceDiff: {
      text: diffText,
      prefix: "SP−At",
      sentiment: variance.sentiment,
      title: `Savepoint − Atual (2027): ${diffText}`,
    },
    variancePct: {
      text: pctText,
      sentiment: variance.sentiment,
      title: `Variação % Savepoint vs Atual (2027): ${pctText}`,
    },
  };
}

function SavepointHint({
  spec,
  align = "right",
  displaySize = "default",
}: {
  spec: PairHintSpec | null | undefined;
  align?: "right" | "center";
  displaySize?: CardDisplaySize;
}) {
  if (!spec) return null;
  return (
    <span className={cn("mt-0.5 flex", align === "center" ? "justify-center" : "justify-end")}>
      <span
        title={`${spec.titlePrefix}: ${spec.text}`}
        className={cn(
          "inline-block leading-tight font-bold font-sans tabular-nums lining-nums whitespace-nowrap",
          CARD_SIZE_STYLES[displaySize].hintText,
          spec.changed
            ? "text-[#9A3412] bg-orange-100/90 px-1.5 py-0.5 rounded border border-orange-200/80"
            : "text-[#C2410C]"
        )}
      >
        {spec.text}
      </span>
    </span>
  );
}

function SavepointVarianceHint({
  spec,
  align = "right",
  displaySize = "default",
}: {
  spec: VarianceHintSpec | null | undefined;
  align?: "right" | "center";
  displaySize?: CardDisplaySize;
}) {
  if (!spec) return null;
  const tone =
    spec.sentiment === "positive"
      ? "text-emerald-800 bg-emerald-50 border-emerald-300/80"
      : spec.sentiment === "negative"
        ? "text-rose-800 bg-rose-50 border-rose-300/80"
        : "text-slate-600 bg-slate-100/90 border-slate-300/75";

  return (
    <span className={cn("mt-0.5 flex", align === "center" ? "justify-center" : "justify-end")}>
      <span
        title={spec.title}
        className={cn(
          "inline-flex items-center gap-1 leading-tight font-bold font-sans tabular-nums lining-nums whitespace-nowrap rounded border",
          CARD_SIZE_STYLES[displaySize].varianceText,
          tone
        )}
      >
        {spec.prefix && <span className="opacity-75 font-extrabold">{spec.prefix}</span>}
        <span>{spec.text}</span>
      </span>
    </span>
  );
}

function getNumericPairHints(
  pair: ExecutiveDeltaPair,
  baselinePair: ExecutiveDeltaPair | undefined,
  formatVal: (val: number) => string,
  formatSigned: (diff: number) => string,
  options?: {
    tolerance?: number;
    showVariance?: boolean;
    favorableWhen?: "lower" | "higher";
  }
): RowBaselineHints | null {
  if (!baselinePair) return null;
  const tolerance = options?.tolerance ?? 0.01;
  const hasAny =
    pair.v2026 > 0 || pair.v2027 > 0 || baselinePair.v2026 > 0 || baselinePair.v2027 > 0;
  const hasBaseBoth = baselinePair.v2026 > 0 || baselinePair.v2027 > 0;
  const numericVariance =
    options?.showVariance && (pair.v2027 > 0 || baselinePair.v2027 > 0)
      ? computeNumericSavepointVariance(
          pair.v2027,
          baselinePair.v2027,
          options.favorableWhen ?? "lower"
        )
      : null;
  const varianceHints = buildVarianceHintPair(numericVariance, formatSigned, 1);

  return {
    c2026:
      pair.v2026 > 0 || baselinePair.v2026 > 0
        ? {
            text: formatVal(baselinePair.v2026),
            changed: !nearlyEqualNumber(pair.v2026, baselinePair.v2026, tolerance),
            titlePrefix: "Savepoint 2026",
          }
        : null,
    c2027:
      pair.v2027 > 0 || baselinePair.v2027 > 0
        ? {
            text: formatVal(baselinePair.v2027),
            changed: !nearlyEqualNumber(pair.v2027, baselinePair.v2027, tolerance),
            titlePrefix: "Savepoint 2027",
          }
        : null,
    diff: hasAny
      ? {
          text: hasBaseBoth ? formatSigned(baselinePair.diff) : "-",
          changed: !nearlyEqualNumber(pair.diff, baselinePair.diff, tolerance),
          titlePrefix: "Diferença Savepoint",
        }
      : null,
    pct: hasAny
      ? {
          text: formatPct(baselinePair.pct, 1),
          changed: !nearlyEqualNullable(pair.pct, baselinePair.pct, 0.0005),
          titlePrefix: "% Savepoint",
        }
      : null,
    ...varianceHints,
  };
}

function getRatePairHints(
  pair: ExecutiveRatePair,
  baselinePair: ExecutiveRatePair | undefined,
  options?: { showVariance?: boolean }
): RowBaselineHints | null {
  if (!baselinePair) return null;
  const has2026 = pair.v2026 !== null || baselinePair.v2026 !== null;
  const has2027 = pair.v2027 !== null || baselinePair.v2027 !== null;
  const hasBoth = has2026 || has2027;
  const rateVariance =
    options?.showVariance && pair.v2027 !== null && baselinePair.v2027 !== null
      ? computeRateSavepointVariance(pair.v2027, baselinePair.v2027)
      : null;
  const varianceHints = buildVarianceHintPair(
    rateVariance,
    (d) => formatSignedRate(d, baselinePair.v2027, pair.v2027),
    2
  );

  return {
    c2026: has2026
      ? {
          text: formatRate(baselinePair.v2026),
          changed: !nearlyEqualNullable(pair.v2026, baselinePair.v2026, 0.0001),
          titlePrefix: "Savepoint 2026",
        }
      : null,
    c2027: has2027
      ? {
          text: formatRate(baselinePair.v2027),
          changed: !nearlyEqualNullable(pair.v2027, baselinePair.v2027, 0.0001),
          titlePrefix: "Savepoint 2027",
        }
      : null,
    diff: hasBoth
      ? {
          text: formatSignedRate(baselinePair.diff, baselinePair.v2027, baselinePair.v2026),
          changed: !nearlyEqualNullable(pair.diff, baselinePair.diff, 0.0001),
          titlePrefix: "Diferença Savepoint",
        }
      : null,
    pct: hasBoth
      ? {
          text: formatPct(baselinePair.pct, 2),
          changed: !nearlyEqualNullable(pair.pct, baselinePair.pct, 0.00005),
          titlePrefix: "% Savepoint",
        }
      : null,
    ...varianceHints,
  };
}

function ExtraCurrencyRow({
  label,
  subtitle,
  editing,
  draft2026,
  draft2027,
  onChange2026,
  onChange2027,
  pair,
  baselinePair,
  showSavepointVariance = false,
  displaySize = "default",
  currencyDecimals,
  rowClassName,
  subtitleClassName,
  ariaPrefix,
}: {
  label: string;
  subtitle?: string;
  editing: boolean;
  draft2026: string;
  draft2027: string;
  onChange2026: (val: string) => void;
  onChange2027: (val: string) => void;
  pair: ExecutiveDeltaPair;
  baselinePair?: ExecutiveDeltaPair;
  showSavepointVariance?: boolean;
  displaySize?: CardDisplaySize;
  currencyDecimals: number;
  rowClassName: string;
  subtitleClassName?: string;
  ariaPrefix: string;
}) {
  const sz = CARD_SIZE_STYLES[displaySize];
  const hints = getNumericPairHints(
    pair,
    baselinePair,
    (v) => formatCurrency(v, currencyDecimals),
    (d) => formatSignedCurrency(d, currencyDecimals),
    { showVariance: showSavepointVariance }
  );
  return (
    <tr className={cn("transition-colors", rowClassName)}>
      <td className={cn("font-extrabold text-[#0B1B3F] leading-tight", sz.tdLabel)}>
        {label}
        {subtitle && (
          <span className={cn("block font-bold", sz.subtitleText, subtitleClassName)}>
            {subtitle}
          </span>
        )}
      </td>
      <td
        className={cn(
          "text-right font-semibold text-[#4B5D82] tabular-nums whitespace-nowrap",
          sz.tdValue,
          sz.tdValue2026Font
        )}
      >
        {editing ? (
          <input
            type="text"
            inputMode="decimal"
            value={draft2026}
            onChange={(e) => onChange2026(e.target.value)}
            placeholder="0,00"
            className="w-full text-right font-bold text-xs bg-white border border-slate-300 rounded-md px-1.5 py-1 focus:outline-none focus:ring-2 focus:ring-violet-500"
            aria-label={`${ariaPrefix} 2026`}
          />
        ) : pair.v2026 > 0 ? (
          formatCurrency(pair.v2026, currencyDecimals)
        ) : (
          <span className="text-slate-400">-</span>
        )}
        <SavepointHint spec={hints?.c2026} displaySize={displaySize} />
      </td>
      <td
        className={cn(
          "text-right font-black text-slate-950 bg-sky-50/40 tabular-nums whitespace-nowrap",
          sz.tdValue
        )}
      >
        {editing ? (
          <input
            type="text"
            inputMode="decimal"
            value={draft2027}
            onChange={(e) => onChange2027(e.target.value)}
            placeholder="0,00"
            className="w-full text-right font-bold text-xs bg-white border border-violet-300 rounded-md px-1.5 py-1 focus:outline-none focus:ring-2 focus:ring-violet-500"
            aria-label={`${ariaPrefix} 2027`}
          />
        ) : pair.v2027 > 0 ? (
          formatCurrency(pair.v2027, currencyDecimals)
        ) : (
          <span className="text-slate-400 font-semibold">-</span>
        )}
        <SavepointHint spec={hints?.c2027} displaySize={displaySize} />
      </td>
      <td
        className={cn(
          "text-right font-bold text-slate-900 tabular-nums whitespace-nowrap",
          sz.tdDiff
        )}
      >
        {pair.v2027 > 0 || pair.v2026 > 0
          ? formatSignedCurrency(pair.diff, currencyDecimals)
          : "-"}
        <SavepointHint spec={hints?.diff} displaySize={displaySize} />
        <SavepointVarianceHint spec={hints?.varianceDiff} displaySize={displaySize} />
      </td>
      <td className={cn("text-center", sz.tdPct)}>
        <SentimentPill pct={pair.pct} sentiment={pair.sentiment} displaySize={displaySize} />
        <SavepointHint spec={hints?.pct} align="center" displaySize={displaySize} />
        <SavepointVarianceHint spec={hints?.variancePct} align="center" displaySize={displaySize} />
      </td>
    </tr>
  );
}

function formatPct(pct: number | null, decimals = 1): string {
  if (pct === null || !Number.isFinite(pct)) return "-";
  const val = pct * 100;
  const sign = val > 0 ? "+" : "";
  return `${sign}${val.toFixed(decimals).replace(".", ",")}%`;
}

function formatSignedCurrency(diff: number, decimals = 2): string {
  const threshold = decimals === 0 ? 0.5 : 0.005;
  if (!Number.isFinite(diff) || Math.abs(diff) < threshold) {
    return decimals === 0 ? "R$ 0" : "R$ 0,00";
  }
  const sign = diff > 0 ? "+" : "-";
  return `${sign}${formatCurrency(Math.abs(diff), decimals)}`;
}

function formatSignedKg(diff: number, showTons: boolean): string {
  if (!Number.isFinite(diff) || Math.abs(diff) < 0.5) return "0";
  const sign = diff > 0 ? "+" : "-";
  return showTons
    ? `${sign}${formatTons(Math.abs(diff))}`
    : `${sign}${formatWeightKg(Math.abs(diff))}`;
}

function formatRate(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return "-";
  const digits = Math.abs(val) > 0 && Math.abs(val) < 1 ? 4 : 2;
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(val);
}

function formatSignedRate(diff: number | null, curr: number | null, eq: number | null): string {
  if (diff === null || curr === null || eq === null || !Number.isFinite(diff)) return "-";
  if (Math.abs(diff) < 0.0001) return "0,00";
  const digits = Math.abs(curr) < 1 || Math.abs(eq) < 1 ? 4 : 2;
  const formatted = new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(Math.abs(diff));
  return `${diff > 0 ? "+" : "-"}${formatted}`;
}

function formatEditableInput(val: number): string {
  if (!Number.isFinite(val) || val === 0) return "";
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val);
}

function SentimentPill({
  pct,
  sentiment,
  decimals = 1,
  displaySize = "default",
}: {
  pct: number | null;
  sentiment: "positive" | "negative" | "neutral";
  decimals?: number;
  displaySize?: CardDisplaySize;
}) {
  const tone =
    sentiment === "positive"
      ? "border-teal-400/45 bg-teal-500/12 text-teal-900"
      : sentiment === "negative"
        ? "border-rose-400/45 bg-rose-500/12 text-rose-900"
        : "border-slate-300/65 bg-white/65 text-[#4B5D82]";

  const dot =
    sentiment === "positive"
      ? "bg-teal-500 shadow-[0_0_6px_rgba(20,184,166,0.75)]"
      : sentiment === "negative"
        ? "bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,0.75)]"
        : "bg-slate-400";

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full font-bold font-sans tabular-nums lining-nums border whitespace-nowrap backdrop-blur-md",
        CARD_SIZE_STYLES[displaySize].pillText,
        tone
      )}
    >
      {pct !== null && Number.isFinite(pct) && (
        <span className={cn("h-1.5 w-1.5 rounded-full shrink-0", dot)} />
      )}
      <span>{formatPct(pct, decimals)}</span>
    </span>
  );
}

export function ExecutiveManualCard({
  card,
  costBasis,
  showTons,
  isHero = false,
  heroCardClassName,
  heroHeaderClassName,
  heroIconClassName,
  editable = true,
  lockedBudget2027 = false,
  lockedBudget2026 = false,
  lockedDepreciation = false,
  statusBadge,
  baselineCard = null,
  showSavepointVariance = false,
  presentationMode = false,
  isFullWidth = false,
  isExpanded = false,
  onToggleExpand,
  onSaveCard,
  onRestoreAuto,
}: ExecutiveManualCardProps) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [draftName, setDraftName] = useState(card.name);
  const [draftMode, setDraftMode] = useState<ExecutiveMetricMode>(card.metric_mode);
  const [draftBudget2027, setDraftBudget2027] = useState(formatEditableInput(card.budget_2027));
  const [draftBudget2026, setDraftBudget2026] = useState(formatEditableInput(card.budget_2026));
  const [draftSupport2027, setDraftSupport2027] = useState(
    formatEditableInput(card.support_areas_2027 ?? 0)
  );
  const [draftSupport2026, setDraftSupport2026] = useState(
    formatEditableInput(card.support_areas_2026 ?? 0)
  );
  const [draftReclamatoria2027, setDraftReclamatoria2027] = useState(
    formatEditableInput(card.reclamatoria_2027 ?? 0)
  );
  const [draftReclamatoria2026, setDraftReclamatoria2026] = useState(
    formatEditableInput(card.reclamatoria_2026 ?? 0)
  );
  const [draftDep2027, setDraftDep2027] = useState(formatEditableInput(card.depreciation_2027));
  const [draftDep2026, setDraftDep2026] = useState(formatEditableInput(card.depreciation_2026));
  const [draftVol2027, setDraftVol2027] = useState(formatEditableInput(card.volume_kg_2027));
  const [draftVol2026, setDraftVol2026] = useState(formatEditableInput(card.volume_kg_2026));
  const [draftEmp2027, setDraftEmp2027] = useState(formatEditableInput(card.employee_cost_2027));
  const [draftEmp2026, setDraftEmp2026] = useState(formatEditableInput(card.employee_cost_2026));
  const [draftCpk2027, setDraftCpk2027] = useState(
    formatEditableRateInput(card.cost_per_kg_2027_override)
  );
  const [draftCpk2026, setDraftCpk2026] = useState(
    formatEditableRateInput(card.cost_per_kg_2026_override)
  );
  const [draftCpkExclDep2027, setDraftCpkExclDep2027] = useState(
    formatEditableRateInput(card.cost_per_kg_excl_dep_2027_override)
  );
  const [draftCpkExclDep2026, setDraftCpkExclDep2026] = useState(
    formatEditableRateInput(card.cost_per_kg_excl_dep_2026_override)
  );
  const [draftNotes, setDraftNotes] = useState(card.notes ?? "");

  const startEditing = () => {
    setDraftName(card.name);
    setDraftMode(card.metric_mode);
    setDraftBudget2027(formatEditableInput(card.budget_2027));
    setDraftBudget2026(formatEditableInput(card.budget_2026));
    setDraftSupport2027(formatEditableInput(card.support_areas_2027 ?? 0));
    setDraftSupport2026(formatEditableInput(card.support_areas_2026 ?? 0));
    setDraftReclamatoria2027(formatEditableInput(card.reclamatoria_2027 ?? 0));
    setDraftReclamatoria2026(formatEditableInput(card.reclamatoria_2026 ?? 0));
    setDraftDep2027(formatEditableInput(card.depreciation_2027));
    setDraftDep2026(formatEditableInput(card.depreciation_2026));
    setDraftVol2027(formatEditableInput(card.volume_kg_2027));
    setDraftVol2026(formatEditableInput(card.volume_kg_2026));
    setDraftEmp2027(formatEditableInput(card.employee_cost_2027));
    setDraftEmp2026(formatEditableInput(card.employee_cost_2026));
    setDraftCpk2027(formatEditableRateInput(card.cost_per_kg_2027_override));
    setDraftCpk2026(formatEditableRateInput(card.cost_per_kg_2026_override));
    setDraftCpkExclDep2027(formatEditableRateInput(card.cost_per_kg_excl_dep_2027_override));
    setDraftCpkExclDep2026(formatEditableRateInput(card.cost_per_kg_excl_dep_2026_override));
    setDraftNotes(card.notes ?? "");
    setErrorMsg(null);
    setEditing(true);
  };

  const liveSource = useMemo(() => {
    if (!editing) return card;
    return {
      ...card,
      name: draftName.trim() || card.name,
      metric_mode: draftMode,
      budget_2027: lockedBudget2027
        ? card.budget_2027
        : parsePtBrClipboardNumber(draftBudget2027),
      budget_2026: lockedBudget2026
        ? card.budget_2026
        : parsePtBrClipboardNumber(draftBudget2026),
      support_areas_2027: parsePtBrClipboardNumber(draftSupport2027),
      support_areas_2026: parsePtBrClipboardNumber(draftSupport2026),
      reclamatoria_2027: parsePtBrClipboardNumber(draftReclamatoria2027),
      reclamatoria_2026: parsePtBrClipboardNumber(draftReclamatoria2026),
      depreciation_2027: lockedDepreciation
        ? card.depreciation_2027
        : parsePtBrClipboardNumber(draftDep2027),
      depreciation_2026: lockedDepreciation
        ? card.depreciation_2026
        : parsePtBrClipboardNumber(draftDep2026),
      volume_kg_2027: parsePtBrClipboardNumber(draftVol2027),
      volume_kg_2026: parsePtBrClipboardNumber(draftVol2026),
      employee_cost_2027: parsePtBrClipboardNumber(draftEmp2027),
      employee_cost_2026: parsePtBrClipboardNumber(draftEmp2026),
      cost_per_kg_2027_override: parseOptionalNonNegative(draftCpk2027),
      cost_per_kg_2026_override: parseOptionalNonNegative(draftCpk2026),
      cost_per_kg_excl_dep_2027_override: parseOptionalNonNegative(draftCpkExclDep2027),
      cost_per_kg_excl_dep_2026_override: parseOptionalNonNegative(draftCpkExclDep2026),
      notes: draftNotes.trim() || null,
    };
  }, [
    editing,
    lockedBudget2027,
    lockedBudget2026,
    lockedDepreciation,
    card,
    draftName,
    draftMode,
    draftBudget2027,
    draftBudget2026,
    draftSupport2027,
    draftSupport2026,
    draftReclamatoria2027,
    draftReclamatoria2026,
    draftDep2027,
    draftDep2026,
    draftVol2027,
    draftVol2026,
    draftEmp2027,
    draftEmp2026,
    draftCpk2027,
    draftCpk2026,
    draftCpkExclDep2027,
    draftCpkExclDep2026,
    draftNotes,
  ]);

  const metrics = useMemo(
    () => computeExecutiveCardMetrics(liveSource, editing ? "total" : costBasis),
    [liveSource, editing, costBasis]
  );

  const baselineMetrics = useMemo(
    () =>
      baselineCard
        ? computeExecutiveCardMetrics(baselineCard, editing ? "total" : costBasis)
        : null,
    [baselineCard, editing, costBasis]
  );

  const autoRateMetrics = useMemo(
    () =>
      computeExecutiveCardMetrics(
        {
          ...liveSource,
          cost_per_kg_2026_override: null,
          cost_per_kg_2027_override: null,
          cost_per_kg_excl_dep_2026_override: null,
          cost_per_kg_excl_dep_2027_override: null,
        },
        "total"
      ),
    [liveSource]
  );

  const handleSave = async () => {
    if (!onSaveCard) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await onSaveCard({
        id: card.id,
        group_key: card.group_key,
        slug: card.slug,
        name: draftName.trim() || card.name,
        metric_mode: draftMode,
        card_scope: card.card_scope ?? "unit",
        budget_2027: lockedBudget2027
          ? card.budget_2027
          : parsePtBrClipboardNumber(draftBudget2027),
        budget_2026: lockedBudget2026
          ? card.budget_2026
          : parsePtBrClipboardNumber(draftBudget2026),
        support_areas_2027: parsePtBrClipboardNumber(draftSupport2027),
        support_areas_2026: parsePtBrClipboardNumber(draftSupport2026),
        reclamatoria_2027: parsePtBrClipboardNumber(draftReclamatoria2027),
        reclamatoria_2026: parsePtBrClipboardNumber(draftReclamatoria2026),
        depreciation_2027: lockedDepreciation
          ? card.depreciation_2027
          : parsePtBrClipboardNumber(draftDep2027),
        depreciation_2026: lockedDepreciation
          ? card.depreciation_2026
          : parsePtBrClipboardNumber(draftDep2026),
        volume_kg_2027: parsePtBrClipboardNumber(draftVol2027),
        volume_kg_2026: parsePtBrClipboardNumber(draftVol2026),
        employee_cost_2027: parsePtBrClipboardNumber(draftEmp2027),
        employee_cost_2026: parsePtBrClipboardNumber(draftEmp2026),
        cost_per_kg_2027_override: parseOptionalNonNegative(draftCpk2027),
        cost_per_kg_2026_override: parseOptionalNonNegative(draftCpk2026),
        cost_per_kg_excl_dep_2027_override: parseOptionalNonNegative(draftCpkExclDep2027),
        cost_per_kg_excl_dep_2026_override: parseOptionalNonNegative(draftCpkExclDep2026),
        badge_2027: card.badge_2027,
        badge_2026: card.badge_2026,
        notes: draftNotes.trim() || null,
        sort_order: card.sort_order,
        is_active: true,
      });
      setEditing(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Erro ao salvar quadro.");
    } finally {
      setSaving(false);
    }
  };

  const handleRestore = async () => {
    if (!onRestoreAuto) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await onRestoreAuto();
      setEditing(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Erro ao restaurar automático.");
    } finally {
      setSaving(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      setEditing(false);
    } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void handleSave();
    }
  };

  const isSupportArea = card.group_key === "areas_apoio";
  const isEsplanadaSupportRowVisible =
    card.slug === "esplanada" && card.card_scope !== "global";
  const isReclamatoriaRowVisible =
    isTrabalhistaCard(card) && card.card_scope !== "global";
  const budgetRowLabel = isReclamatoriaRowVisible
    ? "INVESTIMENTO"
    : !editing && costBasis === "excl_depreciation"
      ? "ORÇAMENTO (S/ DEP.)"
      : "ORÇAMENTO";
  const volumeRowLabel = showTons ? "TONELADA (t)" : "TONELADA (kg)";
  const activeMode = editing ? draftMode : card.metric_mode;
  const displaySize: CardDisplaySize = isExpanded
    ? "expanded"
    : presentationMode
      ? isHero || isFullWidth
        ? "presentation_wide"
        : "presentation"
      : "default";
  const sz = CARD_SIZE_STYLES[displaySize];
  const canToggleExpand = Boolean(onToggleExpand && !editing);
  const handleCardClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!canToggleExpand || !onToggleExpand) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("button, input, select, textarea, a")) return;
    onToggleExpand();
  };
  const showDepreciationRow = !presentationMode && !isSupportArea && activeMode !== "funcionario";
  const hasDepreciationValues =
    metrics.depreciation.v2027 > 0 || metrics.depreciation.v2026 > 0;
  const showCostPerKgExclDepRow =
    !presentationMode &&
    activeMode === "tonelada" &&
    showDepreciationRow &&
    (card.card_scope === "global" ||
      editing ||
      hasDepreciationValues ||
      card.cost_per_kg_excl_dep_2026_override != null ||
      card.cost_per_kg_excl_dep_2027_override != null);
  const currencyDecimals = card.card_scope === "global" ? 0 : 2;

  return (
    <div
      className={cn(
        "overflow-hidden min-w-0 flex flex-col transition-all relative",
        isExpanded
          ? "bg-white rounded-[28px] border border-sky-200/90 shadow-[0_32px_90px_-18px_rgba(10,29,78,0.28)]"
          : "glass-panel glass-panel-hover",
        isHero && !isExpanded && (heroCardClassName || "ring-1 ring-[#38BDF8]/40"),
        editing && "ring-2 ring-[#2563EB]/60 shadow-lg",
        canToggleExpand && !isExpanded && "cursor-pointer hover:ring-2 hover:ring-sky-400/75 hover:shadow-xl",
        canToggleExpand && isExpanded && "cursor-pointer ring-2 ring-sky-300/80"
      )}
      onClick={canToggleExpand ? handleCardClick : undefined}
      title={
        canToggleExpand
          ? isExpanded
            ? "Clique novamente para voltar ao lugar"
            : "Clique para ampliar na tela"
          : undefined
      }
      onKeyDown={editing ? handleKeyDown : undefined}
    >
      {/* Auroras sutis por trás do vidro fosco */}
      <div
        aria-hidden="true"
        style={{
          background:
            activeMode === "funcionario"
              ? "rgba(129, 140, 248, 0.16)"
              : "rgba(0, 210, 255, 0.14)",
        }}
        className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full blur-[54px]"
      />

      {/* Cabeçalho do Card */}
      <div
        className={cn(
          "relative z-10 border-b flex flex-wrap items-center justify-between gap-2",
          sz.headerPad,
          isHero
            ? heroHeaderClassName || "glass-navy border-[#7DD3FC]/25 text-white"
            : editing
              ? "bg-blue-50/60 border-blue-200/70"
              : isExpanded
                ? "bg-gradient-to-r from-[#F4F8FF] via-white to-[#EEF6FF] border-slate-200/80"
                : "bg-white/35 border-[#0B1B3F]/[0.07]"
        )}
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          {isHero ? (
            <div
              className={cn(
                "rounded-2xl flex items-center justify-center text-white ring-1 ring-white/30 shrink-0",
                sz.headerIconBox,
                heroIconClassName ||
                  "bg-gradient-to-br from-[#00D2FF] to-[#2563EB] shadow-[0_8px_18px_-4px_rgba(0,210,255,0.45)]"
              )}
            >
              <Layers className={sz.headerIcon} />
            </div>
          ) : activeMode === "funcionario" ? (
            <div
              className={cn(
                "rounded-2xl bg-gradient-to-br from-[#3730A3] to-[#818CF8] flex items-center justify-center text-white shadow-[0_8px_18px_-6px_rgba(79,70,229,0.5)] ring-2 ring-white/80 shrink-0",
                sz.headerIconBox
              )}
            >
              <Users className={sz.headerIcon} />
            </div>
          ) : (
            <div
              className={cn(
                "rounded-2xl bg-gradient-to-br from-[#0F2B7B] via-[#2563EB] to-[#00D2FF] flex items-center justify-center text-white shadow-[0_8px_18px_-6px_rgba(15,43,123,0.45)] ring-2 ring-white/80 shrink-0",
                sz.headerIconBox
              )}
            >
              <Building2 className={sz.headerIcon} />
            </div>
          )}
          {editing ? (
            <input
              type="text"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              className="glass-input font-heading font-extrabold text-sm text-[#081940] rounded-xl px-2.5 py-1 flex-1 min-w-0"
              aria-label="Nome da unidade"
            />
          ) : (
            <h3
              className={cn(
                "font-heading font-extrabold leading-tight tracking-tight",
                isExpanded
                  ? isHero
                    ? "text-2xl sm:text-3xl text-white"
                    : "text-2xl sm:text-3xl text-[#081940]"
                  : presentationMode
                    ? isHero
                      ? "text-lg sm:text-xl text-white"
                      : "text-base sm:text-lg text-[#081940]"
                    : isHero
                      ? "text-base sm:text-lg text-white"
                      : "text-sm sm:text-base text-[#081940]"
              )}
            >
              {card.name}
            </h3>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {canToggleExpand && onToggleExpand && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleExpand();
              }}
              className={cn(
                "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] sm:text-xs font-extrabold border transition-colors cursor-pointer",
                isHero
                  ? "bg-white/15 hover:bg-white/25 text-white border-white/30"
                  : "bg-white/90 hover:bg-sky-50 text-[#0F2B7B] border-sky-300/80"
              )}
              title={isExpanded ? "Voltar ao lugar" : "Ampliar na tela"}
            >
              {isExpanded ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>Voltar</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Ampliar</span>
                </>
              )}
            </button>
          )}
          {statusBadge && !editing && (
            <span
              className={cn(
                "px-2.5 py-0.5 rounded-full text-[10px] font-black border whitespace-nowrap",
                statusBadge.active
                  ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                  : "bg-slate-100 text-slate-600 border-slate-300"
              )}
            >
              {statusBadge.label}
            </span>
          )}
          {editable && onSaveCard && !editing && (
            <button
              type="button"
              onClick={startEditing}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black bg-white hover:bg-sky-50 text-slate-800 hover:text-sky-900 border border-slate-300 hover:border-sky-400 transition-colors cursor-pointer"
              title="Editar números deste quadro"
            >
              <Pencil className="w-3 h-3" />
              <span>Editar</span>
            </button>
          )}

          {editing && (
            <div className="flex flex-wrap items-center gap-1.5">
              {onRestoreAuto && (
                <button
                  type="button"
                  onClick={handleRestore}
                  disabled={saving}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 transition-colors cursor-pointer disabled:opacity-60"
                  title="Voltar a somar automaticamente a partir das unidades"
                >
                  <span>Restaurar Automático</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-black bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors cursor-pointer disabled:opacity-60"
              >
                {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                <span>Salvar</span>
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                disabled={saving}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 transition-colors cursor-pointer"
              >
                <X className="w-3 h-3" />
                <span>Cancelar</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Tabela 5 colunas (ANO | 2026 | 2027 | DIFERENÇA | %) */}
      <div className="relative z-10 overflow-x-auto">
        <table className={cn("w-full border-collapse", sz.tableText)}>
          <thead>
            <tr
              className={cn(
                "border-b border-[#0B1B3F]/[0.08] bg-white/45 font-extrabold uppercase tracking-[0.09em] text-[#52658B]",
                sz.thRow
              )}
            >
              <th className={cn("text-left align-middle w-[19%]", sz.thPad)}>ANO</th>
              <th
                className={cn(
                  "text-right align-middle bg-indigo-50/40 text-[#0B1B3F] w-[22%]",
                  sz.thPad
                )}
              >
                <span
                  className={cn(
                    "inline-block rounded-full font-bold normal-case tracking-normal border bg-white/80 text-[#3730A3] border-indigo-300/65 shadow-2xs whitespace-nowrap",
                    sz.thBadge
                  )}
                >
                  {card.badge_2026}
                </span>
              </th>
              <th
                className={cn(
                  "text-right align-middle bg-sky-50/55 text-[#081940] w-[23%]",
                  sz.thPad
                )}
              >
                <span
                  className={cn(
                    "inline-block rounded-full font-bold normal-case tracking-normal border bg-gradient-to-r from-[#0F2B7B]/10 to-[#00D2FF]/15 text-[#0A2463] border-sky-400/50 whitespace-nowrap",
                    sz.thBadge
                  )}
                >
                  {card.badge_2027}
                </span>
              </th>
              <th className={cn("text-right align-middle w-[22%]", sz.thPad)}>DIFERENÇA</th>
              <th className={cn("text-center align-middle w-[14%]", sz.thPad)}>%</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#0B1B3F]/[0.07]">
            {(() => {
              const formatCurr = (v: number) => formatCurrency(v, currencyDecimals);
              const formatSignedCurr = (d: number) => formatSignedCurrency(d, currencyDecimals);
              const formatVol = (v: number) => (showTons ? formatTons(v) : formatWeightKg(v));
              const formatSignedVol = (d: number) => formatSignedKg(d, showTons);

              const budgetHints = getNumericPairHints(
                metrics.budget,
                baselineMetrics?.budget,
                formatCurr,
                formatSignedCurr,
                { showVariance: showSavepointVariance }
              );
              const volumeHints = getNumericPairHints(
                metrics.volumeKg,
                baselineMetrics?.volumeKg,
                formatVol,
                formatSignedVol,
                { tolerance: 0.5, showVariance: showSavepointVariance, favorableWhen: "higher" }
              );
              const cpkHints = getRatePairHints(metrics.costPerKg, baselineMetrics?.costPerKg, {
                showVariance: showSavepointVariance,
              });
              const cpkExclDepHints = getRatePairHints(
                metrics.costPerKgExclDep,
                baselineMetrics?.costPerKgExclDep,
                { showVariance: showSavepointVariance }
              );
              const employeeHints = getNumericPairHints(
                metrics.employeeCost,
                baselineMetrics?.employeeCost,
                (v) => formatCurrency(v, 2),
                (d) => formatSignedCurrency(d),
                { showVariance: showSavepointVariance }
              );
              const depreciationHints = getNumericPairHints(
                metrics.depreciation,
                baselineMetrics?.depreciation,
                formatCurr,
                formatSignedCurr,
                { showVariance: showSavepointVariance }
              );

              const costPerKgRow =
                activeMode === "tonelada" ? (
                  <tr className="bg-gradient-to-r from-[#2563EB]/[0.09] via-[#00D2FF]/[0.08] to-white/45 hover:from-[#2563EB]/[0.13] transition-colors">
                    <td className={cn("text-[#081940] leading-tight", sz.tdCpkLabel)}>
                      R$ / KG
                      {!editing && costBasis === "excl_depreciation" && (
                        <span className={cn("block font-bold text-amber-700", sz.subtitleText)}>
                          Base S/ Depreciação
                        </span>
                      )}
                    </td>
                    <td
                      className={cn(
                        "text-right font-bold text-[#1D325E] tabular-nums whitespace-nowrap",
                        sz.tdCpkValue
                      )}
                    >
                      {editing ? (
                        <input
                          type="text"
                          inputMode="decimal"
                          value={draftCpk2026}
                          onChange={(e) => setDraftCpk2026(e.target.value)}
                          placeholder={
                            autoRateMetrics.costPerKg.v2026 !== null
                              ? `Auto: ${formatRate(autoRateMetrics.costPerKg.v2026)}`
                              : "Auto"
                          }
                          title="Opcional: deixe em branco para cálculo automático (Orçamento ÷ Tonelada)"
                          className="w-full text-right font-bold text-xs bg-white border border-slate-300 rounded-md px-1.5 py-1 focus:outline-none focus:ring-2 focus:ring-sky-500"
                          aria-label="R$/kg 2026 (opcional)"
                        />
                      ) : (
                        formatRate(metrics.costPerKg.v2026)
                      )}
                      <SavepointHint spec={cpkHints?.c2026} displaySize={displaySize} />
                    </td>
                    <td
                      className={cn(
                        "text-right font-extrabold text-[#081940] bg-sky-200/35 tabular-nums whitespace-nowrap",
                        sz.tdCpkValue
                      )}
                    >
                      {editing ? (
                        <input
                          type="text"
                          inputMode="decimal"
                          value={draftCpk2027}
                          onChange={(e) => setDraftCpk2027(e.target.value)}
                          placeholder={
                            autoRateMetrics.costPerKg.v2027 !== null
                              ? `Auto: ${formatRate(autoRateMetrics.costPerKg.v2027)}`
                              : "Auto"
                          }
                          title="Opcional: deixe em branco para cálculo automático (Orçamento ÷ Tonelada)"
                          className="w-full text-right font-bold text-xs bg-white border border-sky-300 rounded-md px-1.5 py-1 focus:outline-none focus:ring-2 focus:ring-sky-500"
                          aria-label="R$/kg 2027 (opcional)"
                        />
                      ) : (
                        formatRate(metrics.costPerKg.v2027)
                      )}
                      <SavepointHint spec={cpkHints?.c2027} displaySize={displaySize} />
                    </td>
                    <td
                      className={cn(
                        "text-right font-bold text-[#0B1B3F] tabular-nums whitespace-nowrap",
                        sz.tdCpkDiff
                      )}
                    >
                      {formatSignedRate(
                        metrics.costPerKg.diff,
                        metrics.costPerKg.v2027,
                        metrics.costPerKg.v2026
                      )}
                      <SavepointHint spec={cpkHints?.diff} displaySize={displaySize} />
                      <SavepointVarianceHint
                        spec={cpkHints?.varianceDiff}
                        displaySize={displaySize}
                      />
                    </td>
                    <td className={cn("text-center", sz.tdPct)}>
                      <SentimentPill
                        pct={metrics.costPerKg.pct}
                        sentiment={metrics.costPerKg.sentiment}
                        decimals={2}
                        displaySize={displaySize}
                      />
                      <SavepointHint
                        spec={cpkHints?.pct}
                        align="center"
                        displaySize={displaySize}
                      />
                      <SavepointVarianceHint
                        spec={cpkHints?.variancePct}
                        align="center"
                        displaySize={displaySize}
                      />
                    </td>
                  </tr>
                ) : null;

              return (
                <>
                  {/* No Modo Apresentação, R$ / KG aparece como 1ª linha da tabela */}
                  {presentationMode && costPerKgRow}

                  {/* Linha 1: ORÇAMENTO */}
                  <tr className="hover:bg-white/55 transition-colors">
                    <td className={cn("font-extrabold text-[#0B1B3F] leading-tight", sz.tdLabel)}>
                      {budgetRowLabel}
                    </td>
                    <td
                      className={cn(
                        "text-right font-semibold text-[#4B5D82] tabular-nums whitespace-nowrap",
                        sz.tdValue,
                        sz.tdValue2026Font
                      )}
                    >
                      {editing ? (
                        <input
                          type="text"
                          inputMode="decimal"
                          value={draftBudget2026}
                          onChange={(e) => setDraftBudget2026(e.target.value)}
                          placeholder="0,00"
                          className="w-full text-right font-bold text-xs bg-white border border-slate-300 rounded-md px-1.5 py-1 focus:outline-none focus:ring-2 focus:ring-sky-500"
                          aria-label="Orçamento 2026"
                        />
                      ) : metrics.budget.v2026 > 0 ? (
                        formatCurrency(metrics.budget.v2026, currencyDecimals)
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                      <SavepointHint spec={budgetHints?.c2026} displaySize={displaySize} />
                    </td>
                    <td
                      className={cn(
                        "text-right font-black text-slate-950 bg-sky-50/40 tabular-nums whitespace-nowrap",
                        sz.tdValue
                      )}
                    >
                      {editing ? (
                        <input
                          type="text"
                          inputMode="decimal"
                          value={draftBudget2027}
                          onChange={(e) => setDraftBudget2027(e.target.value)}
                          placeholder="0,00"
                          className="w-full text-right font-bold text-xs bg-white border border-sky-300 rounded-md px-1.5 py-1 focus:outline-none focus:ring-2 focus:ring-sky-500"
                          aria-label="Orçamento 2027"
                        />
                      ) : metrics.budget.v2027 > 0 ? (
                        formatCurrency(metrics.budget.v2027, currencyDecimals)
                      ) : (
                        <span className="text-slate-400 font-semibold">-</span>
                      )}
                      <SavepointHint spec={budgetHints?.c2027} displaySize={displaySize} />
                    </td>
                    <td
                      className={cn(
                        "text-right font-bold text-slate-900 tabular-nums whitespace-nowrap",
                        sz.tdDiff
                      )}
                    >
                      {metrics.budget.v2027 > 0 || metrics.budget.v2026 > 0
                        ? formatSignedCurrency(metrics.budget.diff, currencyDecimals)
                        : "-"}
                      <SavepointHint spec={budgetHints?.diff} displaySize={displaySize} />
                      <SavepointVarianceHint
                        spec={budgetHints?.varianceDiff}
                        displaySize={displaySize}
                      />
                    </td>
                    <td className={cn("text-center", sz.tdPct)}>
                      <SentimentPill
                        pct={metrics.budget.pct}
                        sentiment={metrics.budget.sentiment}
                        displaySize={displaySize}
                      />
                      <SavepointHint
                        spec={budgetHints?.pct}
                        align="center"
                        displaySize={displaySize}
                      />
                      <SavepointVarianceHint
                        spec={budgetHints?.variancePct}
                        align="center"
                        displaySize={displaySize}
                      />
                    </td>
                  </tr>

                  {/* Exceção exclusiva Esplanada: ÁREAS DE APOIO (conta apenas nos totalizadores) */}
                  {isEsplanadaSupportRowVisible && (
                    <ExtraCurrencyRow
                      label="ÁREAS DE APOIO"
                      subtitle="Soma nos totalizadores"
                      editing={editing}
                      draft2026={draftSupport2026}
                      draft2027={draftSupport2027}
                      onChange2026={setDraftSupport2026}
                      onChange2027={setDraftSupport2027}
                      pair={metrics.supportAreas}
                      baselinePair={baselineMetrics?.supportAreas}
                      showSavepointVariance={showSavepointVariance}
                      displaySize={displaySize}
                      currencyDecimals={currencyDecimals}
                      rowClassName="bg-violet-50/35 hover:bg-violet-50/60"
                      subtitleClassName="text-violet-700"
                      ariaPrefix="Áreas de apoio"
                    />
                  )}

                  {/* Linha exclusiva do card Reclamatória Trabalhista */}
                  {isReclamatoriaRowVisible && (
                    <ExtraCurrencyRow
                      label="RECLAMATÓRIA"
                      editing={editing}
                      draft2026={draftReclamatoria2026}
                      draft2027={draftReclamatoria2027}
                      onChange2026={setDraftReclamatoria2026}
                      onChange2027={setDraftReclamatoria2027}
                      pair={metrics.reclamatoria}
                      baselinePair={baselineMetrics?.reclamatoria}
                      showSavepointVariance={showSavepointVariance}
                      displaySize={displaySize}
                      currencyDecimals={currencyDecimals}
                      rowClassName="bg-purple-50/35 hover:bg-purple-50/60"
                      ariaPrefix="Reclamatória"
                    />
                  )}

                  {/* Linha 2A: TONELADA (kg / t) + Linha 3: R$ / KG */}
                  {activeMode === "tonelada" && (
                    <>
                      <tr className="hover:bg-slate-50/60 transition-colors">
                        <td className={cn("font-black text-slate-900 leading-tight", sz.tdLabel)}>
                          {volumeRowLabel}
                        </td>
                        <td
                          className={cn(
                            "text-right font-semibold text-slate-700 tabular-nums whitespace-nowrap",
                            sz.tdValue
                          )}
                        >
                          {editing ? (
                            <input
                              type="text"
                              inputMode="decimal"
                              value={draftVol2026}
                              onChange={(e) => setDraftVol2026(e.target.value)}
                              placeholder="0"
                              className="w-full text-right font-bold text-xs bg-white border border-slate-300 rounded-md px-1.5 py-1 focus:outline-none focus:ring-2 focus:ring-sky-500"
                              aria-label="Tonelada em kg 2026"
                            />
                          ) : metrics.volumeKg.v2026 > 0 ? (
                            showTons
                              ? formatTons(metrics.volumeKg.v2026)
                              : formatWeightKg(metrics.volumeKg.v2026)
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                          <SavepointHint spec={volumeHints?.c2026} displaySize={displaySize} />
                        </td>
                        <td
                          className={cn(
                            "text-right font-black text-slate-950 bg-sky-50/40 tabular-nums whitespace-nowrap",
                            sz.tdValue
                          )}
                        >
                          {editing ? (
                            <input
                              type="text"
                              inputMode="decimal"
                              value={draftVol2027}
                              onChange={(e) => setDraftVol2027(e.target.value)}
                              placeholder="0"
                              className="w-full text-right font-bold text-xs bg-white border border-sky-300 rounded-md px-1.5 py-1 focus:outline-none focus:ring-2 focus:ring-sky-500"
                              aria-label="Tonelada em kg 2027"
                            />
                          ) : metrics.volumeKg.v2027 > 0 ? (
                            showTons
                              ? formatTons(metrics.volumeKg.v2027)
                              : formatWeightKg(metrics.volumeKg.v2027)
                          ) : (
                            <span className="text-slate-400 font-semibold">-</span>
                          )}
                          <SavepointHint spec={volumeHints?.c2027} displaySize={displaySize} />
                        </td>
                        <td
                          className={cn(
                            "text-right font-bold text-slate-900 tabular-nums whitespace-nowrap",
                            sz.tdDiff
                          )}
                        >
                          {metrics.volumeKg.v2027 > 0 || metrics.volumeKg.v2026 > 0
                            ? formatSignedKg(metrics.volumeKg.diff, showTons)
                            : "-"}
                          <SavepointHint spec={volumeHints?.diff} displaySize={displaySize} />
                          <SavepointVarianceHint
                            spec={volumeHints?.varianceDiff}
                            displaySize={displaySize}
                          />
                        </td>
                        <td className={cn("text-center", sz.tdPct)}>
                          <SentimentPill
                            pct={metrics.volumeKg.pct}
                            sentiment={metrics.volumeKg.sentiment}
                            displaySize={displaySize}
                          />
                          <SavepointHint
                            spec={volumeHints?.pct}
                            align="center"
                            displaySize={displaySize}
                          />
                          <SavepointVarianceHint
                            spec={volumeHints?.variancePct}
                            align="center"
                            displaySize={displaySize}
                          />
                        </td>
                      </tr>

                      {!presentationMode && costPerKgRow}

                      {showCostPerKgExclDepRow && (
                        <tr className="bg-amber-50/35 hover:bg-amber-50/60 transition-colors">
                          <td className="py-2.5 px-2.5 sm:px-3 font-black text-slate-900 leading-tight">
                            R$ / KG S/depre
                          </td>
                          <td className="py-2 px-2 sm:px-2.5 text-right font-bold text-xs sm:text-sm text-slate-800 tabular-nums whitespace-nowrap">
                            {editing ? (
                              <input
                                type="text"
                                inputMode="decimal"
                                value={draftCpkExclDep2026}
                                onChange={(e) => setDraftCpkExclDep2026(e.target.value)}
                                placeholder={
                                  autoRateMetrics.costPerKgExclDep.v2026 !== null
                                    ? `Auto: ${formatRate(autoRateMetrics.costPerKgExclDep.v2026)}`
                                    : "Auto"
                                }
                                title="Opcional: deixe em branco para cálculo automático ((Orçamento - Depreciação) ÷ Tonelada)"
                                className="w-full text-right font-bold text-xs bg-white border border-slate-300 rounded-md px-1.5 py-1 focus:outline-none focus:ring-2 focus:ring-amber-500"
                                aria-label="R$/kg S/depre 2026 (opcional)"
                              />
                            ) : (
                              formatRate(metrics.costPerKgExclDep.v2026)
                            )}
                            <SavepointHint spec={cpkExclDepHints?.c2026} />
                          </td>
                          <td className="py-2 px-2 sm:px-2.5 text-right font-black text-xs sm:text-sm text-slate-950 bg-sky-100/40 tabular-nums whitespace-nowrap">
                            {editing ? (
                              <input
                                type="text"
                                inputMode="decimal"
                                value={draftCpkExclDep2027}
                                onChange={(e) => setDraftCpkExclDep2027(e.target.value)}
                                placeholder={
                                  autoRateMetrics.costPerKgExclDep.v2027 !== null
                                    ? `Auto: ${formatRate(autoRateMetrics.costPerKgExclDep.v2027)}`
                                    : "Auto"
                                }
                                title="Opcional: deixe em branco para cálculo automático ((Orçamento - Depreciação) ÷ Tonelada)"
                                className="w-full text-right font-bold text-xs bg-white border border-amber-300 rounded-md px-1.5 py-1 focus:outline-none focus:ring-2 focus:ring-amber-500"
                                aria-label="R$/kg S/depre 2027 (opcional)"
                              />
                            ) : (
                              formatRate(metrics.costPerKgExclDep.v2027)
                            )}
                            <SavepointHint spec={cpkExclDepHints?.c2027} />
                          </td>
                          <td className="py-2.5 px-2 sm:px-2.5 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                            {formatSignedRate(
                              metrics.costPerKgExclDep.diff,
                              metrics.costPerKgExclDep.v2027,
                              metrics.costPerKgExclDep.v2026
                            )}
                            <SavepointHint spec={cpkExclDepHints?.diff} />
                            <SavepointVarianceHint spec={cpkExclDepHints?.varianceDiff} />
                          </td>
                          <td className="py-2.5 px-2 text-center">
                            <SentimentPill
                              pct={metrics.costPerKgExclDep.pct}
                              sentiment={metrics.costPerKgExclDep.sentiment}
                              decimals={2}
                            />
                            <SavepointHint spec={cpkExclDepHints?.pct} align="center" />
                            <SavepointVarianceHint
                              spec={cpkExclDepHints?.variancePct}
                              align="center"
                            />
                          </td>
                        </tr>
                      )}
                    </>
                  )}

                  {/* Linha 2B: CUSTO FUNCIONÁRIO (Áreas de apoio) */}
                  {activeMode === "funcionario" && (
                    <tr className="bg-violet-50/35 hover:bg-violet-50/60 transition-colors">
                      <td className={cn("font-black text-slate-950 leading-tight", sz.tdLabel)}>
                        CUSTO FUNCIONÁRIO
                        <span className={cn("block font-bold text-violet-700", sz.subtitleText)}>
                          R$ / func.
                        </span>
                      </td>
                      <td
                        className={cn(
                          "text-right font-semibold text-slate-700 tabular-nums whitespace-nowrap",
                          sz.tdValue
                        )}
                      >
                        {editing ? (
                          <input
                            type="text"
                            inputMode="decimal"
                            value={draftEmp2026}
                            onChange={(e) => setDraftEmp2026(e.target.value)}
                            placeholder="0,00"
                            className="w-full text-right font-bold text-xs bg-white border border-slate-300 rounded-md px-1.5 py-1 focus:outline-none focus:ring-2 focus:ring-violet-500"
                            aria-label="Custo Funcionário 2026"
                          />
                        ) : metrics.employeeCost.v2026 > 0 ? (
                          formatCurrency(metrics.employeeCost.v2026, 2)
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                        <SavepointHint spec={employeeHints?.c2026} displaySize={displaySize} />
                      </td>
                      <td
                        className={cn(
                          "text-right font-black text-slate-950 bg-sky-50/40 tabular-nums whitespace-nowrap",
                          sz.tdValue
                        )}
                      >
                        {editing ? (
                          <input
                            type="text"
                            inputMode="decimal"
                            value={draftEmp2027}
                            onChange={(e) => setDraftEmp2027(e.target.value)}
                            placeholder="0,00"
                            className="w-full text-right font-bold text-xs bg-white border border-violet-300 rounded-md px-1.5 py-1 focus:outline-none focus:ring-2 focus:ring-violet-500"
                            aria-label="Custo Funcionário 2027"
                          />
                        ) : metrics.employeeCost.v2027 > 0 ? (
                          formatCurrency(metrics.employeeCost.v2027, 2)
                        ) : (
                          <span className="text-slate-400 font-semibold">-</span>
                        )}
                        <SavepointHint spec={employeeHints?.c2027} displaySize={displaySize} />
                      </td>
                      <td
                        className={cn(
                          "text-right font-bold text-slate-900 tabular-nums whitespace-nowrap",
                          sz.tdDiff
                        )}
                      >
                        {metrics.employeeCost.v2027 > 0 || metrics.employeeCost.v2026 > 0
                          ? formatSignedCurrency(metrics.employeeCost.diff)
                          : "-"}
                        <SavepointHint spec={employeeHints?.diff} displaySize={displaySize} />
                        <SavepointVarianceHint
                          spec={employeeHints?.varianceDiff}
                          displaySize={displaySize}
                        />
                      </td>
                      <td className={cn("text-center", sz.tdPct)}>
                        <SentimentPill
                          pct={metrics.employeeCost.pct}
                          sentiment={metrics.employeeCost.sentiment}
                          displaySize={displaySize}
                        />
                        <SavepointHint
                          spec={employeeHints?.pct}
                          align="center"
                          displaySize={displaySize}
                        />
                        <SavepointVarianceHint
                          spec={employeeHints?.variancePct}
                          align="center"
                          displaySize={displaySize}
                        />
                      </td>
                    </tr>
                  )}

                  {/* Última linha: DEPRECIAÇÃO (oculta nas Áreas de apoio) */}
                  {showDepreciationRow && (
                    <tr className="bg-amber-50/25 hover:bg-amber-50/45 transition-colors">
                      <td className="py-2.5 px-2.5 sm:px-3 font-extrabold text-slate-800 leading-tight">
                        DEPRECIAÇÃO
                      </td>
                      <td className="py-2 px-2 sm:px-2.5 text-right font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                        {editing ? (
                          <input
                            type="text"
                            inputMode="decimal"
                            value={draftDep2026}
                            onChange={(e) => setDraftDep2026(e.target.value)}
                            placeholder="0,00"
                            className="w-full text-right font-bold text-xs bg-white border border-slate-300 rounded-md px-1.5 py-1 focus:outline-none focus:ring-2 focus:ring-amber-500"
                            aria-label="Depreciação 2026"
                          />
                        ) : metrics.depreciation.v2026 > 0 ? (
                          formatCurrency(metrics.depreciation.v2026, currencyDecimals)
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                        <SavepointHint spec={depreciationHints?.c2026} />
                      </td>
                      <td className="py-2 px-2 sm:px-2.5 text-right font-bold text-slate-900 bg-sky-50/30 tabular-nums whitespace-nowrap">
                        {editing ? (
                          <input
                            type="text"
                            inputMode="decimal"
                            value={draftDep2027}
                            onChange={(e) => setDraftDep2027(e.target.value)}
                            placeholder="0,00"
                            className="w-full text-right font-bold text-xs bg-white border border-amber-300 rounded-md px-1.5 py-1 focus:outline-none focus:ring-2 focus:ring-amber-500"
                            aria-label="Depreciação 2027"
                          />
                        ) : metrics.depreciation.v2027 > 0 ? (
                          formatCurrency(metrics.depreciation.v2027, currencyDecimals)
                        ) : (
                          <span className="text-slate-400 font-semibold">-</span>
                        )}
                        <SavepointHint spec={depreciationHints?.c2027} />
                      </td>
                      <td className="py-2.5 px-2 sm:px-2.5 text-right font-bold text-slate-800 tabular-nums whitespace-nowrap">
                        {metrics.depreciation.v2027 > 0 || metrics.depreciation.v2026 > 0
                          ? formatSignedCurrency(metrics.depreciation.diff, currencyDecimals)
                          : "-"}
                        <SavepointHint spec={depreciationHints?.diff} />
                        <SavepointVarianceHint spec={depreciationHints?.varianceDiff} />
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <SentimentPill
                          pct={metrics.depreciation.pct}
                          sentiment={metrics.depreciation.sentiment}
                        />
                        <SavepointHint spec={depreciationHints?.pct} align="center" />
                        <SavepointVarianceHint spec={depreciationHints?.variancePct} align="center" />
                      </td>
                    </tr>
                  )}
                </>
              );
            })()}
          </tbody>
        </table>
      </div>

      {/* Barra extra no modo edição (tipo de métrica + nota opcional) */}
      {editing && (
        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-2">
            <span className="font-black text-slate-600 uppercase">Indicador:</span>
            <select
              value={draftMode}
              onChange={(e) => setDraftMode(e.target.value as ExecutiveMetricMode)}
              className="bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500"
            >
              <option value="tonelada">Tonelada (kg) + R$/kg</option>
              <option value="funcionario">Custo Funcionário</option>
              <option value="none">{isSupportArea ? "Só Orçamento" : "Só Orçamento + Depreciação"}</option>
            </select>
          </div>
          <input
            type="text"
            value={draftNotes}
            onChange={(e) => setDraftNotes(e.target.value)}
            placeholder="Nota breve (opcional)..."
            className="flex-1 min-w-[160px] bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
          {errorMsg && (
            <p className="w-full text-xs font-bold text-rose-700">{errorMsg}</p>
          )}
        </div>
      )}

      {/* Nota salva (se houver) */}
      {!editing && card.notes && (
        <div className="px-4 py-2 bg-slate-50/70 border-t border-slate-200/70 text-[11px] font-semibold text-slate-600">
          {card.notes}
        </div>
      )}
    </div>
  );
}
