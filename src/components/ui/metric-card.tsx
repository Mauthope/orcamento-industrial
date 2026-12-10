import React from "react";
import { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface MetricCardProps {
  title: string;
  value: string | number | React.ReactNode;
  comparisonText?: string;
  comparisonTitle?: string;
  subtitle?: string;
  icon: LucideIcon;
  trend?: {
    value: string;
    sentiment?: "positive" | "negative" | "neutral";
  };
  accentColor?: "cyan" | "violet" | "emerald" | "amber" | "rose";
  presentationMode?: boolean;
  className?: string;
  children?: React.ReactNode;
}

const ACCENT_THEMES = {
  cyan: {
    iconGrad: "linear-gradient(135deg, #0F2B7B 0%, #2563EB 55%, #00D2FF 100%)",
    glow: "rgba(0, 210, 255, 0.22)",
  },
  violet: {
    iconGrad: "linear-gradient(135deg, #0A2463 0%, #3730A3 55%, #818CF8 100%)",
    glow: "rgba(99, 102, 241, 0.22)",
  },
  emerald: {
    iconGrad: "linear-gradient(135deg, #0F766E 0%, #0D9488 55%, #2DD4BF 100%)",
    glow: "rgba(45, 212, 191, 0.24)",
  },
  amber: {
    iconGrad: "linear-gradient(135deg, #B45309 0%, #D97706 55%, #F59E0B 100%)",
    glow: "rgba(245, 158, 11, 0.2)",
  },
  rose: {
    iconGrad: "linear-gradient(135deg, #9F1239 0%, #E11D48 55%, #FB7185 100%)",
    glow: "rgba(244, 63, 94, 0.2)",
  },
} as const;

export function MetricCard({
  title,
  value,
  comparisonText,
  comparisonTitle,
  subtitle,
  icon: Icon,
  trend,
  accentColor = "cyan",
  presentationMode = false,
  className,
  children,
}: MetricCardProps) {
  const theme = ACCENT_THEMES[accentColor];

  const sentimentClass =
    trend?.sentiment === "positive"
      ? "border-teal-400/45 bg-teal-500/12 text-teal-900"
      : trend?.sentiment === "negative"
        ? "border-rose-400/45 bg-rose-500/12 text-rose-900"
        : "border-slate-300/65 bg-white/65 text-[#4B5D82]";

  const sentimentDot =
    trend?.sentiment === "positive"
      ? "bg-teal-500 shadow-[0_0_8px_rgba(20,184,166,0.75)]"
      : trend?.sentiment === "negative"
        ? "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.75)]"
        : "bg-slate-400";

  return (
    <div
      className={cn(
        "glass-panel glass-panel-hover relative overflow-hidden h-full flex flex-col justify-between min-w-0",
        presentationMode ? "p-5 sm:p-6" : "p-4 sm:p-5",
        className
      )}
    >
      {/* Auroras suaves de vidro fosco (idênticas ao KpiCard de C:\temp\apresentacao) */}
      <div
        aria-hidden="true"
        style={{ background: theme.glow }}
        className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full blur-[48px]"
      />
      <div
        aria-hidden="true"
        style={{ background: theme.glow }}
        className="pointer-events-none absolute -bottom-12 left-8 h-28 w-44 rounded-full opacity-55 blur-[56px]"
      />

      <div className="relative z-10">
        <div className="flex items-center justify-between gap-2.5 mb-3">
          <span
            className={cn(
              "uppercase font-extrabold text-[#4B5D82] truncate",
              presentationMode
                ? "text-xs sm:text-[13px] tracking-[0.12em]"
                : "text-[11px] tracking-[0.11em]"
            )}
          >
            {title}
          </span>
          <div
            style={{ background: theme.iconGrad }}
            className={cn(
              "rounded-2xl flex items-center justify-center shrink-0 text-white shadow-[0_10px_22px_-6px_rgba(15,43,123,0.45)] ring-2 ring-white/80",
              presentationMode ? "w-11 h-11" : "w-10 h-10"
            )}
          >
            <Icon className={cn("stroke-[2.3]", presentationMode ? "w-5 h-5" : "w-4 h-4")} />
          </div>
        </div>

        {typeof value === "string" || typeof value === "number" ? (
          <div
            className={cn(
              "font-extrabold text-[#081940] mb-1.5 tracking-tight tabular-nums lining-nums break-words",
              presentationMode
                ? "text-2xl sm:text-3xl lg:text-[2.25rem] font-sans leading-tight"
                : "text-xl sm:text-2xl lg:text-[1.85rem] font-heading"
            )}
          >
            {value}
          </div>
        ) : (
          <div className="mb-1.5">{value}</div>
        )}

        {comparisonText && (
          <div
            className={cn(
              "mb-2 inline-flex items-center gap-1.5 rounded-full bg-orange-50/95 border border-orange-200/90 font-bold text-[#C2410C] font-sans tabular-nums lining-nums shadow-2xs",
              presentationMode ? "px-3 py-1 text-xs sm:text-sm" : "px-2.5 py-0.5 text-[11px]"
            )}
            title={comparisonTitle ?? "Valor salvo no Savepoint"}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#EA580C] shrink-0" />
            <span>Savepoint: {comparisonText}</span>
          </div>
        )}

        {(subtitle || trend) && (
          <div className="flex flex-col items-start gap-1.5 pt-1">
            {trend && (
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 font-bold rounded-full border backdrop-blur-md",
                  presentationMode ? "px-3 py-1 text-xs sm:text-sm" : "px-2.5 py-0.5 text-[11px]",
                  sentimentClass
                )}
              >
                <span className={cn("h-1.5 w-1.5 rounded-full shrink-0", sentimentDot)} />
                <span>{trend.value}</span>
              </span>
            )}
            {subtitle && (
              <span
                className={cn(
                  "text-[#52658B] font-semibold leading-snug",
                  presentationMode ? "text-xs sm:text-sm" : "text-xs"
                )}
              >
                {subtitle}
              </span>
            )}
          </div>
        )}
      </div>

      {children && <div className="relative z-10 mt-3">{children}</div>}
    </div>
  );
}
