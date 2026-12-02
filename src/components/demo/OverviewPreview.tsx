import { ChevronRight } from "lucide-react";
import { formatPhp } from "@/lib/domain/format";
import type { DealSummary, OverviewMetrics } from "@/lib/domain/types";

interface OverviewPreviewProps {
  metrics: OverviewMetrics;
  summaries: DealSummary[];
  onGoToStock: () => void;
}

export function OverviewPreview({
  metrics,
  summaries,
  onGoToStock,
}: OverviewPreviewProps) {
  const attentionItems = summaries.filter(
    (item) => item.aging.severity !== "fresh" || item.missingSetup.length > 0
  );

  return (
    <div className="space-y-6">
      <h1 className="fv-h1 font-bold">Overview</h1>

      {/* Wise Capital Summary */}
      <section className="rounded-2xl fv-surface p-5 space-y-4">
        <div>
          <div className="text-xs fv-muted font-medium">
            Cash tied up across {metrics.activeCount} active{" "}
            {metrics.activeCount === 1 ? "flip" : "flips"}
          </div>
          <div className="fv-hero-num font-bold fv-tabular mt-1">
            {formatPhp(metrics.cashTiedUp)}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-xs gap-2">
            <span className="fv-muted">
              Budget cap ({formatPhp(metrics.budgetCap)})
            </span>
            <span className="font-semibold fv-tabular">
              {formatPhp(metrics.budgetRemaining)} remaining
            </span>
          </div>
          <div
            className="h-2 rounded-full fv-subtle overflow-hidden"
            role="progressbar"
            aria-label="Budget cap utilization"
            aria-valuenow={metrics.budgetUsagePercent}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full rounded-full"
              style={{
                width: `${metrics.budgetUsagePercent}%`,
                backgroundColor: "var(--fv-accent-bg)",
              }}
            />
          </div>
        </div>

        <div className="pt-3 border-t fv-divider flex items-center justify-between gap-3">
          <span className="text-xs fv-muted fv-tabular">
            {metrics.attentionCount} active{" "}
            {metrics.attentionCount === 1 ? "item needs" : "items need"} attention
          </span>
          <button
            type="button"
            onClick={onGoToStock}
            className="min-h-[44px] px-4 rounded-full fv-btn-primary text-xs font-bold"
          >
            View In Stock
          </button>
        </div>
      </section>

      {/* Needs Attention unified hairline list */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold tracking-tight">Needs Attention</h2>
          <button
            type="button"
            onClick={onGoToStock}
            className="min-h-[44px] px-2 text-xs font-semibold fv-muted fv-press"
          >
            See all
          </button>
        </div>

        <div className="rounded-2xl fv-surface fv-divide-y overflow-hidden">
          {attentionItems.map((item) => {
            const isUrgent = item.aging.severity === "urgent";
            const badgeStyle = isUrgent
              ? {
                  backgroundColor: "var(--fv-red-soft)",
                  color: "var(--fv-red)",
                }
              : {
                  backgroundColor: "var(--fv-amber-soft)",
                  color: "var(--fv-amber)",
                };

            const badgeText =
              item.aging.severity !== "fresh"
                ? `${item.aging.cashLockedDays}d`
                : `${item.missingSetup.length}`;

            const headline =
              item.aging.severity !== "fresh"
                ? `${item.deal.dealCode} cash locked ${item.aging.cashLockedDays} days`
                : `${item.deal.dealCode} missing ${item.missingSetup
                    .join(" and ")
                    .toLowerCase()}`;

            const subline =
              item.deal.tradedFromCode
                ? `Traded from ${item.deal.tradedFromCode}, consider price drop`
                : item.missingSetup.length > 0
                  ? "Finish proof pack before listing"
                  : "Approaching 5-day turnover target";

            return (
              <button
                key={item.deal.id}
                type="button"
                onClick={onGoToStock}
                className="w-full min-h-[60px] p-3.5 flex items-center justify-between gap-3 text-left fv-press"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-xs font-bold fv-tabular"
                    style={badgeStyle}
                  >
                    {badgeText}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{headline}</div>
                    <div className="text-xs fv-muted truncate">{subline}</div>
                  </div>
                </div>
                <ChevronRight
                  className="w-4 h-4 fv-muted shrink-0"
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
