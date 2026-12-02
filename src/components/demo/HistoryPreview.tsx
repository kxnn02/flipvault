import {
  calculateRealizedProfit,
  calculateTotalCost,
} from "@/lib/domain/calculations";
import { formatPhp, formatSignedPhp } from "@/lib/domain/format";
import type { Deal } from "@/lib/domain/types";

interface HistoryPreviewProps {
  closedDeals: Deal[];
}

const STATUS_LABELS: Record<Exclude<Deal["status"], "in_stock">, string> = {
  sold: "Sold",
  traded: "Traded",
  refunded: "Refunded",
};

export function HistoryPreview({ closedDeals }: HistoryPreviewProps) {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="fv-h1 font-bold">History</h1>
        <p className="text-xs fv-muted mt-1">
          Seeded closed flips showing realized PHP outcomes.
        </p>
      </div>

      <div className="rounded-2xl fv-surface fv-divide-y overflow-hidden">
        {closedDeals.map((deal) => {
          const status = deal.status === "in_stock" ? "sold" : deal.status;
          const totalCost = calculateTotalCost(deal);
          const profit = calculateRealizedProfit(deal);

          const pillStyle =
            status === "sold"
              ? {
                  backgroundColor: "var(--fv-green-soft)",
                  color: "var(--fv-green)",
                }
              : status === "traded"
                ? {
                    backgroundColor: "var(--fv-subtle)",
                    color: "var(--fv-fg)",
                  }
                : {
                    backgroundColor: "var(--fv-red-soft)",
                    color: "var(--fv-red)",
                  };

          const note =
            deal.refundNote ??
            deal.tradeNote ??
            (deal.actualSellPrice !== null
              ? `Sold (${formatPhp(totalCost)} to ${formatPhp(deal.actualSellPrice)})`
              : "Closed deal");

          return (
            <div
              key={deal.id}
              className="p-4 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold" translate="no">
                    {deal.dealCode} — {deal.currentRank}
                  </span>
                  <span
                    className="text-xs font-semibold px-2.5 py-0.5 rounded-full"
                    style={pillStyle}
                  >
                    {STATUS_LABELS[status]}
                  </span>
                </div>
                <div className="text-xs fv-muted mt-1 truncate">{note}</div>
              </div>

              <div className="text-right shrink-0">
                {profit !== null ? (
                  <div
                    className="text-sm font-bold fv-tabular"
                    style={{
                      color:
                        profit >= 0 ? "var(--fv-green)" : "var(--fv-red)",
                    }}
                  >
                    {formatSignedPhp(profit)}
                  </div>
                ) : (
                  <div className="text-xs fv-muted">Cost carried</div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
