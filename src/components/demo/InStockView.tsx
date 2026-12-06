"use client";

import { useState } from "react";
import { Check, Copy, LayoutGrid, List, Search, X } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { filterInStockSummaries } from "@/lib/domain/calculations";
import { formatPhp, formatSignedPhp } from "@/lib/domain/format";
import { buildFbCaption } from "@/lib/domain/templates";
import type {
  Deal,
  DealSummary,
  StockFilter,
  StockViewMode,
} from "@/lib/domain/types";
import { BANNER_CLASS } from "@/components/workspace/shared";
import { AgingPill } from "./AgingPill";
import { MaskedUsernameButton } from "./MaskedUsernameButton";

interface InStockViewProps {
  summaries: DealSummary[];
  viewMode: StockViewMode;
  onChangeViewMode: (mode: StockViewMode) => void;
  revealedIds: Record<string, boolean>;
  onToggleReveal: (dealId: string) => void;
  skinPreviewUrls?: Record<string, string>;
  onOpenDeal?: (dealId: string) => void;
  onCopyText?: (text: string, label: string) => void;
}

const SPRING_TRANSITION = {
  type: "spring" as const,
  bounce: 0,
  duration: 0.32,
};

function findSkinPreviewUrl(
  deal: Deal,
  skinPreviewUrls?: Record<string, string>
): string | null {
  const skin = deal.proofFiles.find((file) => file.category === "skin_image");
  if (!skin) return null;
  return skin.dataUrl ?? skinPreviewUrls?.[deal.id] ?? skin.previewUrl ?? null;
}

export function InStockView({
  summaries,
  viewMode,
  onChangeViewMode,
  revealedIds,
  onToggleReveal,
  skinPreviewUrls,
  onOpenDeal,
  onCopyText,
}: InStockViewProps) {
  const prefersReducedMotion = useReducedMotion();
  const [focusedViewAnnouncement, setFocusedViewAnnouncement] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<StockFilter>("all");

  function handleSelectView(next: StockViewMode) {
    if (next === viewMode) return;
    onChangeViewMode(next);
    setFocusedViewAnnouncement(
      next === "cards" ? "Showing Cards view" : "Showing Compact view"
    );
  }

  const agingCount = summaries.filter(
    (item) => item.aging.severity !== "fresh"
  ).length;
  const missingProofCount = summaries.filter(
    (item) => item.missingSetup.length > 0
  ).length;

  const filteredSummaries = filterInStockSummaries(summaries, query, filter);

  const filterPills: Array<{ id: StockFilter; label: string; count: number }> = [
    { id: "all", label: "All", count: summaries.length },
    { id: "aging_3d", label: "Aging 3d+", count: agingCount },
    { id: "missing_proof", label: "Missing Proof", count: missingProofCount },
  ];

  function handleCopyFb(deal: Deal) {
    const caption = buildFbCaption(deal);
    if (onCopyText) {
      onCopyText(caption, `Copied FB caption for ${deal.dealCode}`);
    } else if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(caption);
    }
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

      {/* Instant Search + Filter Pills */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search
            className="w-4 h-4 fv-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            strokeWidth={1.8}
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search active stock"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search deal code, rank, skin, or username…"
            className="w-full min-h-[44px] pl-10 pr-10 rounded-xl fv-surface text-sm"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setQuery("")}
              className="min-w-[44px] min-h-[44px] absolute right-0 top-1/2 -translate-y-1/2 inline-flex items-center justify-center fv-muted"
            >
              <X className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
            </button>
          )}
        </div>

        <div
          role="group"
          aria-label="Filter active stock"
          className="flex flex-wrap gap-2"
        >
          {filterPills.map((pill) => {
            const active = filter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(pill.id)}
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
                <span>{pill.label}</span>
                <span className="fv-tabular opacity-80">{pill.count}</span>
              </button>
            );
          })}
        </div>
      </div>

      <span className="sr-only" aria-live="polite">
        {focusedViewAnnouncement}
      </span>

      {summaries.length === 0 ? (
        <div className="rounded-2xl fv-surface p-8 text-center space-y-2">
          <div className="text-sm font-bold">No active stock</div>
          <p className="text-xs fv-muted">
            Tap + to log a deal or Reset Demo to restore the seeded accounts.
          </p>
        </div>
      ) : filteredSummaries.length === 0 ? (
        <div
          data-testid="stock-filter-empty"
          className="rounded-2xl fv-surface p-8 text-center space-y-3"
        >
          <div className="text-sm font-bold">No matching active accounts</div>
          <p className="text-xs fv-muted">
            Try clearing your search or switching back to All stock.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setFilter("all");
            }}
            className="min-h-[44px] px-4 rounded-full fv-btn-secondary text-xs font-semibold"
          >
            Reset filters
          </button>
        </div>
      ) : viewMode === "cards" ? (
        <motion.div
          key="cards-view"
          data-testid="stock-cards-grid"
          initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={prefersReducedMotion ? { duration: 0 } : SPRING_TRANSITION}
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
        >
          {filteredSummaries.map((item) => {
            const { deal } = item;
            const isRevealed = Boolean(revealedIds[deal.id]);
            const skinDataUrl = findSkinPreviewUrl(deal, skinPreviewUrls);

            return (
              <article
                key={deal.id}
                data-testid={`deal-card-${deal.dealCode}`}
                className="rounded-2xl fv-surface overflow-hidden flex flex-col"
              >
                {/* Full-bleed DICE-inspired skin banner with floating pills */}
                <div
                  className={`relative h-40 w-full ${BANNER_CLASS[deal.bannerVariant]} p-4 flex flex-col justify-between overflow-hidden`}
                >
                  {skinDataUrl && (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element -- untouched original media */}
                      <img
                        src={skinDataUrl}
                        alt={`${deal.dealCode} skin showcase`}
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                      <div
                        className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-black/35"
                        aria-hidden="true"
                      />
                    </>
                  )}
                  <div className="relative z-10 flex items-center justify-between gap-2 w-full">
                    <span className="text-xs font-bold px-2.5 py-1 rounded-full fv-rank-pill">
                      {deal.currentRank}
                    </span>
                    <AgingPill aging={item.aging} onArtwork />
                  </div>

                  <div className="relative z-10 w-full min-w-0">
                    <div
                      className="text-xs text-white/85 font-medium fv-micro flex items-center gap-1.5 flex-wrap"
                      translate="no"
                    >
                      <span className="fv-mono">{deal.dealCode}</span>
                      <span>— Peak {deal.peakRank}</span>
                      {deal.tradedFromCode && (
                        <span className="px-2 py-0.5 rounded bg-black/50 text-xs">
                          Traded from {deal.tradedFromCode}
                        </span>
                      )}
                    </div>
                    <h2 className="text-base font-bold text-white tracking-tight truncate mt-0.5">
                      {deal.highlightNote || "Valorant Account"}
                    </h2>
                  </div>
                </div>

                {/* Unified card body — zero nested cards, hairline divider only */}
                <div className="p-4 space-y-3.5 flex-1 flex flex-col justify-between">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <MaskedUsernameButton
                        dealCode={deal.dealCode}
                        loginUsername={deal.loginUsername}
                        maskedUsername={item.maskedUsername}
                        isRevealed={isRevealed}
                        onToggle={() => onToggleReveal(deal.id)}
                      />

                      {item.missingSetup.length > 0 ? (
                        <span
                          title={`Missing: ${item.missingSetup.join(", ")}`}
                          className="text-xs font-semibold px-2.5 py-1 rounded-full fv-tabular truncate min-w-0"
                          style={{
                            backgroundColor: "var(--fv-amber-soft)",
                            color: "var(--fv-amber)",
                          }}
                        >
                          {item.missingSetup.length === 1
                            ? `Missing ${item.missingSetup[0]}`
                            : `Missing ${item.missingSetup.length}: ${item.missingSetup.join(", ")}`}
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

                  {/* Verification flag strip + quick actions */}
                  <div className="pt-3 border-t fv-divider space-y-2.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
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

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopyFb(deal)}
                        className="flex-1 min-h-[44px] px-3 rounded-full fv-btn-secondary text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                      >
                        <Copy
                          className="w-3.5 h-3.5 shrink-0"
                          strokeWidth={1.8}
                          aria-hidden="true"
                        />
                        <span>Copy FB</span>
                      </button>
                      {onOpenDeal && (
                        <button
                          type="button"
                          onClick={() => onOpenDeal(deal.id)}
                          aria-label={`Open ${deal.dealCode}`}
                          className="min-h-[44px] px-4 rounded-full fv-btn-primary text-xs font-bold"
                        >
                          Open
                        </button>
                      )}
                    </div>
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
          initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={prefersReducedMotion ? { duration: 0 } : SPRING_TRANSITION}
          className="space-y-2.5"
        >
          {filteredSummaries.map((item) => {
            const { deal } = item;
            const isRevealed = Boolean(revealedIds[deal.id]);

            return (
              <article
                key={deal.id}
                data-testid={`deal-compact-${deal.dealCode}`}
                className="rounded-2xl fv-surface p-3.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onOpenDeal?.(deal.id)}
                    aria-label={`Open ${deal.dealCode}`}
                    className={`w-14 h-14 rounded-xl ${BANNER_CLASS[deal.bannerVariant]} shrink-0 flex items-end justify-center p-1 fv-press`}
                  >
                    <span
                      className="text-[10px] leading-none font-bold px-1.5 py-0.5 rounded fv-glass-pill fv-mono whitespace-nowrap"
                      translate="no"
                    >
                      {deal.dealCode}
                    </span>
                  </button>

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenDeal?.(deal.id)}
                        className="text-sm font-bold truncate text-left hover:underline"
                      >
                        {deal.currentRank}
                      </button>
                      <AgingPill aging={item.aging} />
                    </div>
                    <div className="text-xs fv-muted truncate">
                      {deal.highlightNote || "Valorant Account"}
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
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopyFb(deal)}
                      aria-label={`Copy FB for ${deal.dealCode}`}
                      className="min-h-[44px] px-2.5 rounded-xl fv-btn-secondary text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Copy
                        className="w-3.5 h-3.5 shrink-0"
                        strokeWidth={1.8}
                        aria-hidden="true"
                      />
                      <span>Copy FB</span>
                    </button>
                    <MaskedUsernameButton
                      dealCode={deal.dealCode}
                      loginUsername={deal.loginUsername}
                      maskedUsername={item.maskedUsername}
                      isRevealed={isRevealed}
                      onToggle={() => onToggleReveal(deal.id)}
                      compact
                    />
                  </div>
                </div>
              </article>
            );
          })}
        </motion.div>
      )}
    </div>
  );
}
