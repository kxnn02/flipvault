import { ChevronRight, FileWarning } from "lucide-react";
import { formatPhp, formatSignedPhp } from "@/lib/domain/format";
import type { OverviewMetrics } from "@/lib/domain/types";

interface OverviewViewProps {
  metrics: OverviewMetrics;
  onGoToStock: () => void;
  onOpenDeal: (dealId: string) => void;
}

export function OverviewView({
  metrics,
  onGoToStock,
  onOpenDeal,
}: OverviewViewProps) {
  const { attentionItems } = metrics;
  const isOverCap = metrics.budgetCap > 0 && metrics.cashTiedUp > metrics.budgetCap;
  const clampedBudgetPercent = Math.min(
    100,
    Math.max(0, metrics.budgetUsagePercent)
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
            <span
              className="font-semibold fv-tabular"
              style={isOverCap ? { color: "var(--fv-red)" } : undefined}
            >
              {isOverCap
                ? `${formatPhp(metrics.cashTiedUp - metrics.budgetCap)} over cap`
                : `${formatPhp(metrics.budgetRemaining)} remaining`}
            </span>
          </div>
          <div
            className="h-2 rounded-full fv-subtle overflow-hidden"
            role="progressbar"
            aria-label="Budget cap utilization"
            aria-valuenow={clampedBudgetPercent}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              data-testid="overview-budget-fill"
              className="h-full w-full rounded-full origin-left rtl:origin-right motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out"
              style={{
                transform: `scaleX(${clampedBudgetPercent / 100})`,
                backgroundColor: isOverCap
                  ? "var(--fv-red)"
                  : "var(--fv-green)",
              }}
            />
          </div>
        </div>

        {/* 3-Column Profit & Turn Strip */}
        <div className="pt-3 border-t fv-divider grid grid-cols-3 gap-2 text-xs">
          <div>
            <div className="fv-muted">This Month</div>
            <div
              data-testid="overview-month-profit"
              className="text-sm font-bold fv-tabular mt-0.5"
              style={{
                color:
                  metrics.thisMonthNetProfit >= 0
                    ? "var(--fv-green)"
                    : "var(--fv-red)",
              }}
            >
              {formatSignedPhp(metrics.thisMonthNetProfit)}
            </div>
          </div>
          <div>
            <div className="fv-muted">All-Time</div>
            <div
              data-testid="overview-alltime-profit"
              className="text-sm font-bold fv-tabular mt-0.5"
              style={{
                color:
                  metrics.allTimeNetProfit >= 0
                    ? "var(--fv-green)"
                    : "var(--fv-red)",
              }}
            >
              {formatSignedPhp(metrics.allTimeNetProfit)}
            </div>
          </div>
          <div>
            <div className="fv-muted">Avg Turn</div>
            <div
              data-testid="overview-avg-turn"
              className="text-sm font-bold fv-tabular mt-0.5"
            >
              {metrics.avgTurnDays === null ? "—" : `${metrics.avgTurnDays}d`}
            </div>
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
            View in stock
          </button>
        </div>
      </section>

      {/* Needs Attention unified hairline list */}
      <section className="space-y-2.5">
        <h2 className="text-sm font-bold tracking-tight">Needs Attention</h2>

        {attentionItems.length === 0 ? (
          <div className="rounded-2xl fv-surface p-5 text-xs fv-muted">
            All active stock is fresh and proof-ready.
          </div>
        ) : (
          <div
            data-testid="overview-attention-list"
            className="rounded-2xl fv-surface fv-divide-y overflow-hidden"
          >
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

              const isAging = item.aging.severity !== "fresh";

              const headline = isAging
                ? `${item.deal.dealCode} cash locked ${item.aging.cashLockedDays} days`
                : `${item.deal.dealCode} missing ${item.missingSetup
                    .join(", ")
                    .toLowerCase()}`;

              const subline = item.deal.tradedFromCode
                ? `Traded from ${item.deal.tradedFromCode} · ${item.aging.label}`
                : item.missingSetup.length > 0
                  ? "Finish proof pack before listing"
                  : "Approaching turnover target";

              return (
                <button
                  key={item.deal.id}
                  type="button"
                  onClick={() => onOpenDeal(item.deal.id)}
                  className="w-full min-h-[60px] p-3.5 flex items-center justify-between gap-3 text-left fv-press"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      role="img"
                      className="min-w-[36px] h-9 px-2 rounded-full shrink-0 inline-flex items-center justify-center gap-1 text-xs font-bold fv-tabular"
                      style={badgeStyle}
                      aria-label={
                        isAging
                          ? `${item.aging.cashLockedDays} days cash locked`
                          : `${item.missingSetup.length} missing proof ${
                              item.missingSetup.length === 1 ? "item" : "items"
                            }`
                      }
                    >
                      {isAging ? (
                        `${item.aging.cashLockedDays}d`
                      ) : (
                        <>
                          <FileWarning
                            className="w-3.5 h-3.5 shrink-0"
                            strokeWidth={1.8}
                            aria-hidden="true"
                          />
                          <span>{item.missingSetup.length}</span>
                        </>
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">
                        {headline}
                      </div>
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
        )}
      </section>
    </div>
  );
}
