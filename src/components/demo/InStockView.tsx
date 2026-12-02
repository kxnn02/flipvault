"use client";

import { useState } from "react";
import { Check, Eye, EyeOff, LayoutGrid, List } from "lucide-react";
import { motion } from "motion/react";
import { formatPhp, formatSignedPhp } from "@/lib/domain/format";
import type { DealSummary, SkinBannerVariant, StockViewMode } from "@/lib/domain/types";
import { AgingPill } from "./AgingPill";

interface InStockViewProps {
  summaries: DealSummary[];
  viewMode: StockViewMode;
  onChangeViewMode: (mode: StockViewMode) => void;
  revealedIds: Record<string, boolean>;
  onToggleReveal: (dealId: string) => void;
}

const BANNER_CLASS: Record<SkinBannerVariant, string> = {
  "skin-1": "fv-skin-1",
  "skin-2": "fv-skin-2",
  "skin-3": "fv-skin-3",
};

const SPRING_TRANSITION = {
  type: "spring" as const,
  bounce: 0,
  duration: 0.32,
};

export function InStockView({
  summaries,
  viewMode,
  onChangeViewMode,
  revealedIds,
  onToggleReveal,
}: InStockViewProps) {
  const [focusedViewAnnouncement, setFocusedViewAnnouncement] = useState("");

  function handleSelectView(next: StockViewMode) {
    if (next === viewMode) return;
    onChangeViewMode(next);
    setFocusedViewAnnouncement(
      next === "cards" ? "Showing Cards view" : "Showing Compact view"
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="fv-h1 font-bold">In Stock</h1>

        <div
          role="group"
          aria-label="Inventory view layout"
          className="inline-flex rounded-full p-1 fv-subtle text-xs shrink-0"
        >
          <button
            type="button"
            aria-pressed={viewMode === "cards"}
            onClick={() => handleSelectView("cards")}
            className="min-h-[44px] px-3.5 rounded-full font-semibold inline-flex items-center gap-1.5 fv-press"
            style={
              viewMode === "cards"
                ? {
                    backgroundColor: "var(--fv-surface)",
                    color: "var(--fv-fg)",
                  }
                : { color: "var(--fv-muted)" }
            }
          >
            <LayoutGrid className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
            <span>Cards</span>
          </button>

          <button
            type="button"
            aria-pressed={viewMode === "compact"}
            onClick={() => handleSelectView("compact")}
            className="min-h-[44px] px-3.5 rounded-full font-semibold inline-flex items-center gap-1.5 fv-press"
            style={
              viewMode === "compact"
                ? {
                    backgroundColor: "var(--fv-surface)",
                    color: "var(--fv-fg)",
                  }
                : { color: "var(--fv-muted)" }
            }
          >
            <List className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
            <span>Compact</span>
          </button>
        </div>
      </div>

      <span className="sr-only" aria-live="polite">
        {focusedViewAnnouncement}
      </span>

      {summaries.length === 0 ? (
        <div className="rounded-2xl fv-surface p-8 text-center space-y-2">
          <div className="text-sm font-bold">No active stock</div>
          <p className="text-xs fv-muted">
            Use Reset Demo in the top bar to restore the seeded synthetic accounts.
          </p>
        </div>
      ) : viewMode === "cards" ? (
        <motion.div
          key="cards-view"
          data-testid="stock-cards-grid"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={SPRING_TRANSITION}
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
        >
          {summaries.map((item) => {
            const { deal } = item;
            const isRevealed = Boolean(revealedIds[deal.id]);

            return (
              <article
                key={deal.id}
                data-testid={`deal-card-${deal.dealCode}`}
                className="rounded-2xl fv-surface overflow-hidden flex flex-col"
              >
                {/* Full-bleed DICE-inspired skin banner with floating pills */}
                <div
                  className={`relative h-40 w-full ${BANNER_CLASS[deal.bannerVariant]} p-4 flex flex-col justify-between`}
                >
                  <div className="flex items-center justify-between gap-2 w-full">
                    <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-white/95 text-slate-900">
                      {deal.currentRank}
                    </span>
                    <AgingPill aging={item.aging} onArtwork />
                  </div>

                  <div className="w-full min-w-0">
                    <div
                      className="text-xs text-white/80 font-medium fv-micro"
                      translate="no"
                    >
                      {deal.dealCode} — Peak {deal.peakRank}
                    </div>
                    <h2 className="text-base font-bold text-white tracking-tight truncate mt-0.5">
                      {deal.highlightNote}
                    </h2>
                  </div>
                </div>

                {/* Unified card body — zero nested cards, hairline divider only */}
                <div className="p-4 space-y-3.5 flex-1 flex flex-col justify-between">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onToggleReveal(deal.id)}
                        aria-label={
                          isRevealed
                            ? `Hide username for ${deal.dealCode}`
                            : `Reveal username for ${deal.dealCode}`
                        }
                        aria-pressed={isRevealed}
                        className="min-h-[44px] px-3 rounded-xl fv-btn-secondary inline-flex items-center gap-2 text-xs fv-mono font-semibold"
                        translate="no"
                      >
                        <span>
                          {isRevealed ? deal.loginUsername : item.maskedUsername}
                        </span>
                        {isRevealed ? (
                          <EyeOff
                            className="w-3.5 h-3.5 shrink-0"
                            strokeWidth={1.8}
                            aria-hidden="true"
                          />
                        ) : (
                          <Eye
                            className="w-3.5 h-3.5 shrink-0"
                            strokeWidth={1.8}
                            aria-hidden="true"
                          />
                        )}
                      </button>

                      {item.missingSetup.length > 0 ? (
                        <span
                          className="text-xs font-semibold px-2.5 py-1 rounded-full fv-tabular shrink-0"
                          style={{
                            backgroundColor: "var(--fv-amber-soft)",
                            color: "var(--fv-amber)",
                          }}
                        >
                          Missing {item.missingSetup.length}
                        </span>
                      ) : (
                        <span
                          className="text-xs font-semibold px-2.5 py-1 rounded-full shrink-0"
                          style={{
                            backgroundColor: "var(--fv-green-soft)",
                            color: "var(--fv-green)",
                          }}
                        >
                          Proof ready
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div>
                        <div className="fv-muted">Cost</div>
                        <div className="text-sm font-bold fv-tabular mt-0.5">
                          {formatPhp(item.totalCost)}
                        </div>
                      </div>
                      <div>
                        <div className="fv-muted">Target</div>
                        <div className="text-sm font-bold fv-tabular mt-0.5">
                          {formatPhp(deal.targetSellPrice)}
                        </div>
                      </div>
                      <div>
                        <div className="fv-muted">Est. net</div>
                        <div
                          className="text-sm font-bold fv-tabular mt-0.5"
                          style={{
                            color:
                              item.projectedProfit >= 0
                                ? "var(--fv-green)"
                                : "var(--fv-red)",
                          }}
                        >
                          {formatSignedPhp(item.projectedProfit)}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Verification flag strip */}
                  <div className="pt-3 border-t fv-divider flex flex-wrap items-center gap-1.5 text-xs">
                    {[
                      { label: "WTR", active: deal.flags.wtr },
                      { label: "Receipts", active: deal.flags.receipts },
                      { label: "Clean Premier", active: deal.flags.cleanPremier },
                    ].map((flag) => (
                      <span
                        key={flag.label}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-medium"
                        style={
                          flag.active
                            ? {
                                backgroundColor: "var(--fv-subtle)",
                                color: "var(--fv-fg)",
                              }
                            : {
                                backgroundColor: "transparent",
                                color: "var(--fv-muted)",
                              }
                        }
                      >
                        {flag.active && (
                          <Check
                            className="w-3.5 h-3.5 shrink-0"
                            strokeWidth={1.8}
                            aria-hidden="true"
                          />
                        )}
                        <span>{flag.label}</span>
                      </span>
                    ))}
                  </div>
                </div>
              </article>
            );
          })}
        </motion.div>
      ) : (
        <motion.div
          key="compact-view"
          data-testid="stock-compact-list"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={SPRING_TRANSITION}
          className="space-y-2.5"
        >
          {summaries.map((item) => {
            const { deal } = item;
            const isRevealed = Boolean(revealedIds[deal.id]);

            return (
              <article
                key={deal.id}
                data-testid={`deal-compact-${deal.dealCode}`}
                className="rounded-2xl fv-surface p-3.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div
                    className={`w-14 h-14 rounded-xl ${BANNER_CLASS[deal.bannerVariant]} shrink-0 flex items-end justify-center p-1`}
                  >
                    <span
                      className="text-[10px] leading-none font-bold px-1.5 py-0.5 rounded bg-black/65 text-white fv-mono whitespace-nowrap"
                      translate="no"
                    >
                      {deal.dealCode}
                    </span>
                  </div>

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-bold truncate">
                        {deal.currentRank}
                      </span>
                      <AgingPill aging={item.aging} />
                    </div>
                    <div className="text-xs fv-muted truncate">
                      {deal.highlightNote}
                    </div>
                    <div className="text-xs fv-tabular fv-muted">
                      Cost {formatPhp(item.totalCost)} to{" "}
                      {formatPhp(deal.targetSellPrice)}
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0 flex flex-col items-end gap-1">
                  <div
                    className="text-sm font-bold fv-tabular"
                    style={{
                      color:
                        item.projectedProfit >= 0
                          ? "var(--fv-green)"
                          : "var(--fv-red)",
                    }}
                  >
                    {formatSignedPhp(item.projectedProfit)}
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleReveal(deal.id)}
                    aria-label={
                      isRevealed
                        ? `Hide username for ${deal.dealCode}`
                        : `Reveal username for ${deal.dealCode}`
                    }
                    className="min-h-[44px] px-2.5 rounded-xl fv-btn-secondary inline-flex items-center gap-1.5 text-xs fv-mono font-medium"
                    translate="no"
                  >
                    <span>
                      {isRevealed ? deal.loginUsername : item.maskedUsername}
                    </span>
                    {isRevealed ? (
                      <EyeOff
                        className="w-3.5 h-3.5 shrink-0"
                        strokeWidth={1.8}
                        aria-hidden="true"
                      />
                    ) : (
                      <Eye
                        className="w-3.5 h-3.5 shrink-0"
                        strokeWidth={1.8}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </motion.div>
      )}
    </div>
  );
}
