import { formatSignedPhp } from "@/lib/domain/format";
import type {
  HistoryMonthKey,
  MonthlyEarningsBucket,
} from "@/lib/domain/types";

interface MonthlyEarningsChartProps {
  series: MonthlyEarningsBucket[];
  onSelectMonth: (monthKey: HistoryMonthKey) => void;
}

function formatCompactSignedPhp(amount: number): string {
  const whole = Math.trunc(amount);
  if (whole === 0) return "₱0";
  const sign = whole > 0 ? "+" : "-";
  const abs = Math.abs(whole);
  if (abs >= 1_000) {
    const k = abs / 1_000;
    const formatted =
      abs >= 10_000
        ? String(Math.round(k))
        : k.toFixed(1).replace(/\.0$/, "");
    return `${sign}${formatted}k`;
  }
  return `${sign}${abs}`;
}

export function MonthlyEarningsChart({
  series,
  onSelectMonth,
}: MonthlyEarningsChartProps) {
  if (series.length === 0) return null;

  const hasNegative = series.some((bucket) => bucket.netProfit < 0);
  const maxPositive = Math.max(
    1,
    ...series.map((bucket) => Math.max(0, bucket.netProfit))
  );
  const maxNegative = Math.max(
    1,
    ...series.map((bucket) => Math.max(0, -bucket.netProfit))
  );
  const scaleMax = Math.max(maxPositive, maxNegative);

  const baselineY = hasNegative ? 36 : 58;
  const maxPosHeight = baselineY - 4;
  const maxNegHeight = 60 - baselineY;

  return (
    <div
      data-testid="overview-earnings-chart"
      className="pt-3 border-t fv-divider space-y-2"
    >
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold">6-Month Net (PHT)</span>
        <span className="fv-muted">Tap month to filter</span>
      </div>

      <div
        role="group"
        aria-label="6-month net profit in Philippine Time"
        className="grid grid-cols-6 gap-1 sm:gap-2"
      >
        {series.map((bucket, index) => {
          const isCurrentMonth = index === series.length - 1;
          const isPositive = bucket.netProfit > 0;
          const isNegative = bucket.netProfit < 0;
          const direction = isPositive
            ? "positive"
            : isNegative
              ? "negative"
              : "zero";

          const barHeight = isPositive
            ? Math.max(6, Math.round((bucket.netProfit / scaleMax) * maxPosHeight))
            : isNegative
              ? Math.max(
                  6,
                  Math.round((Math.abs(bucket.netProfit) / scaleMax) * maxNegHeight)
                )
              : 3;

          const valueColor = isPositive
            ? "var(--fv-green)"
            : isNegative
              ? "var(--fv-red)"
              : "var(--fv-muted)";

          return (
            <button
              key={bucket.monthKey}
              type="button"
              data-testid={`overview-chart-bar-${bucket.monthKey}`}
              data-bar-direction={direction}
              data-profit={bucket.netProfit}
              aria-label={`${bucket.monthName}: ${formatSignedPhp(bucket.netProfit)} net profit. View deals in History`}
              title={`${bucket.monthName}: ${formatSignedPhp(bucket.netProfit)}`}
              onClick={() => onSelectMonth(bucket.monthKey)}
              className="min-h-[44px] w-full min-w-0 flex flex-col items-center justify-between rounded-xl px-0.5 py-1.5 fv-press hover:bg-[var(--fv-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--fv-accent-bg)] motion-safe:transition-colors"
            >
              <span
                className="text-xs font-semibold fv-tabular leading-none whitespace-nowrap"
                style={{ color: valueColor }}
              >
                {formatCompactSignedPhp(bucket.netProfit)}
              </span>

              <svg
                viewBox="0 0 32 64"
                className="w-full max-w-[32px] h-16 my-1 overflow-visible"
                aria-hidden="true"
              >
                <line
                  x1="0"
                  y1={baselineY}
                  x2="32"
                  y2={baselineY}
                  stroke="var(--fv-border)"
                  strokeWidth="1"
                />
                {isPositive && (
                  <rect
                    x="6"
                    y={baselineY - barHeight}
                    width="20"
                    height={barHeight}
                    rx="5"
                    fill="var(--fv-green)"
                    className="motion-safe:transition-opacity motion-safe:duration-300 motion-safe:ease-out"
                  />
                )}
                {isNegative && (
                  <rect
                    x="6"
                    y={baselineY}
                    width="20"
                    height={barHeight}
                    rx="5"
                    fill="var(--fv-red)"
                    className="motion-safe:transition-opacity motion-safe:duration-300 motion-safe:ease-out"
                  />
                )}
                {!isPositive && !isNegative && (
                  <rect
                    x="8"
                    y={baselineY - 1.5}
                    width="16"
                    height="3"
                    rx="1.5"
                    fill="var(--fv-muted)"
                    opacity="0.35"
                  />
                )}
              </svg>

              <span
                className={`text-xs leading-none ${
                  isCurrentMonth ? "font-semibold" : "fv-muted font-medium"
                }`}
              >
                {bucket.shortLabel}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
