"use client";

import { useState } from "react";
import { ChevronRight } from "lucide-react";
import {
  calculateDealTurnDays,
  calculateRealizedProfit,
  calculateTotalCost,
} from "@/lib/domain/calculations";
import { formatPhp, formatSignedPhp } from "@/lib/domain/format";
import type {
  ClosedDeal,
  ClosedDealStatus,
  HistoryFilter,
} from "@/lib/domain/types";

interface HistoryViewProps {
  closedDeals: ClosedDeal[];
  onOpenDeal: (dealId: string) => void;
}

const STATUS_LABELS: Record<ClosedDealStatus, string> = {
  sold: "Sold",
  traded: "Traded",
  refunded: "Refunded",
};

const FILTERS: Array<{ id: HistoryFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "sold", label: "Sold" },
  { id: "traded", label: "Traded" },
  { id: "refunded", label: "Refunded" },
];

export function HistoryView({ closedDeals, onOpenDeal }: HistoryViewProps) {
  const [filter, setFilter] = useState<HistoryFilter>("all");

  const counts: Record<HistoryFilter, number> = {
    all: closedDeals.length,
    sold: closedDeals.filter((d) => d.status === "sold").length,
    traded: closedDeals.filter((d) => d.status === "traded").length,
    refunded: closedDeals.filter((d) => d.status === "refunded").length,
  };

  const visible =
    filter === "all"
      ? closedDeals
      : closedDeals.filter((deal) => deal.status === filter);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="fv-h1 font-bold">History</h1>
        <p className="text-xs fv-muted mt-1">
          Closed flips showing turn days and realized PHP outcomes.
        </p>
      </div>

      <div
        role="group"
        aria-label="Filter closed deals"
        className="flex flex-wrap gap-2"
      >
        {FILTERS.map((item) => {
          const active = filter === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(item.id)}
              className="min-h-[44px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 fv-press"
              style={
                active
                  ? {
                      backgroundColor: "var(--fv-accent-bg)",
                      color: "var(--fv-accent-fg)",
                    }
                  : {
                      backgroundColor: "var(--fv-surface)",
                      color: "var(--fv-muted)",
                    }
              }
            >
              <span>{item.label}</span>
              <span className="fv-tabular opacity-80">{counts[item.id]}</span>
            </button>
          );
        })}
      </div>

      {visible.length === 0 ? (
        <div className="rounded-2xl fv-surface p-8 text-center space-y-2">
          <div className="text-sm font-bold">No matching closed deals</div>
          <button
            type="button"
            onClick={() => setFilter("all")}
            className="min-h-[44px] px-4 rounded-full fv-btn-secondary text-xs font-semibold"
          >
            Show All
          </button>
        </div>
      ) : (
        <div
          data-testid="history-list"
          className="rounded-2xl fv-surface fv-divide-y overflow-hidden"
        >
          {visible.map((deal) => {
            const totalCost = calculateTotalCost(deal);
            const realized = calculateRealizedProfit(deal);
            const turnDays = calculateDealTurnDays(deal);
            const isZeroSurplusTrade =
              deal.status === "traded" && realized === 0;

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
              <button
                key={deal.id}
                type="button"
                data-testid={`history-row-${deal.dealCode}`}
                onClick={() => onOpenDeal(deal.id)}
                className="w-full p-4 flex items-center justify-between gap-3 text-left fv-press"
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
                    {turnDays !== null && (
                      <span className="text-xs fv-muted fv-tabular">
                        {turnDays}d turn
                      </span>
                    )}
                  </div>
                  <div className="text-xs fv-muted mt-1 truncate">{note}</div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="text-right">
                    {isZeroSurplusTrade || realized === null ? (
                      <div className="text-xs fv-muted">Cost carried</div>
                    ) : (
                      <div
                        className="text-sm font-bold fv-tabular"
                        style={{
                          color:
                            realized >= 0
                              ? "var(--fv-green)"
                              : "var(--fv-red)",
                        }}
                      >
                        {formatSignedPhp(realized)}
                      </div>
                    )}
                  </div>
                  <ChevronRight
                    className="w-4 h-4 fv-muted"
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
