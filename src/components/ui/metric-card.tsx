import React from "react";
import { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface MetricCardProps {
  title: string;
  value: string | number | React.ReactNode;
  subtitle?: string;
  icon: LucideIcon;
  trend?: {
    value: string;
    sentiment?: "positive" | "negative" | "neutral";
  };
  accentColor?: "cyan" | "violet" | "emerald" | "amber" | "rose";
  className?: string;
  children?: React.ReactNode;
}

export function MetricCard({
  title,
  value,
  subtitle,
  icon: Icon,
  trend,
  accentColor = "cyan",
  className,
  children,
}: MetricCardProps) {
  const iconPillStyle = {
    cyan: "glossy-pill glossy-pill-blue",
    violet: "glossy-pill glossy-pill-navy",
    emerald: "glossy-pill glossy-pill-slate",
    amber: "glossy-pill glossy-pill-amber",
    rose: "glossy-pill glossy-pill-red",
  }[accentColor];

  const sentimentClass =
    trend?.sentiment === "positive"
      ? "bg-emerald-50 text-emerald-950 border-emerald-300"
      : trend?.sentiment === "negative"
        ? "bg-rose-50 text-rose-950 border-rose-300"
        : "bg-slate-100 text-slate-900 border-slate-300";

  return (
    <div
      className={cn(
        "chrome-card p-4 sm:p-5 relative overflow-hidden bg-white border border-slate-200/90 shadow-sm h-full flex flex-col justify-between min-w-0",
        className
      )}
    >
      <div>
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <span className="text-[11px] sm:text-xs uppercase tracking-wider font-black text-slate-900 truncate">
            {title}
          </span>
          <div
            className={cn(
              "w-9 h-9 rounded-full flex items-center justify-center shrink-0",
              iconPillStyle
            )}
          >
            <Icon className="w-4 h-4 stroke-[2.5]" />
          </div>
        </div>

        {typeof value === "string" || typeof value === "number" ? (
          <div className="text-xl sm:text-2xl lg:text-3xl font-black font-heading text-slate-950 mb-1 tracking-tight break-words">
            {value}
          </div>
        ) : (
          <div className="mb-1">{value}</div>
        )}

        {(subtitle || trend) && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-700 font-bold pt-1">
            {trend && (
              <span
                className={cn(
                  "font-black px-2.5 py-0.5 rounded-full text-[11px] border",
                  sentimentClass
                )}
              >
                {trend.value}
              </span>
            )}
            {subtitle && <span className="text-slate-600 font-semibold">{subtitle}</span>}
          </div>
        )}
      </div>

      {children && <div className="mt-3">{children}</div>}
    </div>
  );
}
