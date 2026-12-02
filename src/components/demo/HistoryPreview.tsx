import {
  calculateRealizedProfit,
  calculateTotalCost,
} from "@/lib/domain/calculations";
import { formatPhp, formatSignedPhp } from "@/lib/domain/format";
import type { ClosedDeal, ClosedDealStatus } from "@/lib/domain/types";

interface HistoryPreviewProps {
  closedDeals: ClosedDeal[];
}

const STATUS_LABELS: Record<ClosedDealStatus, string> = {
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
          const totalCost = calculateTotalCost(deal);
          const realized = calculateRealizedProfit(deal);
          const isZeroSurplusTrade = deal.status === "traded" && realized === 0;

          const pillStyle =
            deal.status === "sold"
              ? {
                  backgroundColor: "var(--fv-green-soft)",
                  color: "var(--fv-green)",
                }
              : deal.status === "traded"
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
                    <span className="fv-mono">{deal.dealCode}</span> —{" "}
                    {deal.currentRank}
                  </span>
                  <span
                    className="text-xs font-semibold px-2.5 py-0.5 rounded-full"
                    style={pillStyle}
                  >
                    {STATUS_LABELS[deal.status]}
                  </span>
                </div>
                <div className="text-xs fv-muted mt-1 truncate">{note}</div>
              </div>

              <div className="text-right shrink-0">
                {isZeroSurplusTrade || realized === null ? (
                  <div className="text-xs fv-muted">Cost carried</div>
                ) : (
                  <div
                    className="text-sm font-bold fv-tabular"
                    style={{
                      color:
                        realized >= 0 ? "var(--fv-green)" : "var(--fv-red)",
                    }}
                  >
                    {formatSignedPhp(realized)}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
