"use client";

import { type RefObject, useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  Layers,
  LayoutGrid,
  List,
  Plus,
  Search,
  X,
} from "lucide-react";
import {
  filterInStockSummaries,
  sortInStockSummaries,
} from "@/lib/domain/calculations";
import { formatPhp, formatSignedPhp } from "@/lib/domain/format";
import { buildFbCaption, buildMultiFbCaption } from "@/lib/domain/templates";
import type {
  Deal,
  DealSummary,
  StockFilter,
  StockSort,
  StockViewMode,
} from "@/lib/domain/types";
import { BANNER_CLASS } from "@/components/workspace/shared";
import { AgingPill } from "./AgingPill";
import { MaskedUsernameButton } from "./MaskedUsernameButton";

interface InStockViewProps {
  mode?: "demo" | "live";
  summaries: DealSummary[];
  viewMode: StockViewMode;
  onChangeViewMode: (mode: StockViewMode) => void;
  revealedIds: Record<string, boolean>;
  onToggleReveal: (dealId: string) => void;
  skinPreviewUrls?: Record<string, string>;
  onOpenDeal?: (dealId: string) => void;
  onCopyText?: (text: string, label: string) => void;
  onQuickAddClick?: () => void;
  searchInputRef?: RefObject<HTMLInputElement | null>;
}

const SELECTED_RING_STYLE = {
  borderColor: "var(--fv-accent-bg)",
  boxShadow: "0 0 0 2px var(--fv-accent-bg)",
} as const;

function getDealButtonLabel(
  dealCode: string,
  isMultiSelectActive: boolean,
  selectionOrder: number
): string {
  if (!isMultiSelectActive) return `Open ${dealCode}`;
  return selectionOrder > 0
    ? `Deselect ${dealCode}, position ${selectionOrder}`
    : `Select ${dealCode} for Multi FB`;
}

function findSkinPreviewUrl(
  deal: Deal,
  skinPreviewUrls?: Record<string, string>
): string | null {
  const skinFiles = deal.proofFiles.filter(
    (file) => file.category === "skin_image"
  );
  if (skinFiles.length === 0) return null;
  for (let i = skinFiles.length - 1; i >= 0; i -= 1) {
    if (skinFiles[i].dataUrl) return skinFiles[i].dataUrl!;
  }
  if (skinPreviewUrls?.[deal.id]) return skinPreviewUrls[deal.id];
  for (let i = skinFiles.length - 1; i >= 0; i -= 1) {
    if (skinFiles[i].previewUrl) return skinFiles[i].previewUrl!;
  }
  return null;
}

export function InStockView({
  mode = "demo",
  summaries,
  viewMode,
  onChangeViewMode,
  revealedIds,
  onToggleReveal,
  skinPreviewUrls,
  onOpenDeal,
  onCopyText,
  onQuickAddClick,
  searchInputRef,
}: InStockViewProps) {
  const [focusedViewAnnouncement, setFocusedViewAnnouncement] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<StockFilter>("all");
  const [sort, setSort] = useState<StockSort>("default");
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const canMultiSelect = summaries.length >= 2;
  const dealById = useMemo(
    () => new Map(summaries.map((item) => [item.deal.id, item.deal])),
    [summaries]
  );

  useEffect(() => {
    if (!canMultiSelect) {
      setMultiSelectMode(false);
      setSelectedIds([]);
      return;
    }
    setSelectedIds((prev) => {
      const pruned = prev.filter((id) => dealById.has(id));
      return pruned.length === prev.length ? prev : pruned;
    });
  }, [canMultiSelect, dealById]);

  const isMultiSelectActive = multiSelectMode && canMultiSelect;
  const activeSelectedIds = useMemo(
    () =>
      isMultiSelectActive
        ? selectedIds.filter((id) => dealById.has(id))
        : [],
    [dealById, isMultiSelectActive, selectedIds]
  );

  function handleSelectView(next: StockViewMode) {
    if (next === viewMode) return;
    onChangeViewMode(next);
    setFocusedViewAnnouncement(
      next === "cards" ? "Showing Cards view" : "Showing Compact view"
    );
  }

  function handleToggleMultiSelect() {
    if (!canMultiSelect) return;
    if (isMultiSelectActive) {
      setMultiSelectMode(false);
      setSelectedIds([]);
      setFocusedViewAnnouncement("Exited Multi FB selection");
    } else {
      setSelectedIds([]);
      setMultiSelectMode(true);
      setFocusedViewAnnouncement("Entered Multi FB selection");
    }
  }

  function handleToggleDealSelection(dealId: string) {
    setSelectedIds((prev) =>
      prev.includes(dealId)
        ? prev.filter((id) => id !== dealId)
        : [...prev, dealId]
    );
  }

  function handleSelectAllVisible() {
    setSelectedIds((prev) => {
      const next = [...prev];
      for (const item of filteredSummaries) {
        if (!next.includes(item.deal.id)) {
          next.push(item.deal.id);
        }
      }
      return next;
    });
  }

  function copyCaption(caption: string, label: string) {
    if (onCopyText) {
      onCopyText(caption, label);
    } else if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(caption);
    }
  }

  function handleCopyMultiFb() {
    const selectedDeals = activeSelectedIds
      .map((id) => dealById.get(id))
      .filter((deal): deal is Deal => Boolean(deal));
    if (selectedDeals.length === 0) return;

    const caption = buildMultiFbCaption(selectedDeals);
    const label =
      selectedDeals.length === 1
        ? `Copied FB caption for ${selectedDeals[0].dealCode}`
        : `Copied Multi-FB caption for ${selectedDeals.length} deals`;

    copyCaption(caption, label);
    setSelectedIds([]);
    setMultiSelectMode(false);
  }

  const agingCount = summaries.filter(
    (item) => item.aging.severity !== "fresh"
  ).length;
  const missingProofCount = summaries.filter(
    (item) => item.missingSetup.length > 0
  ).length;

  const filteredSummaries = sortInStockSummaries(
    filterInStockSummaries(summaries, query, filter),
    sort
  );

  const filterPills: Array<{ id: StockFilter; label: string; count: number }> = [
    { id: "all", label: "All", count: summaries.length },
    { id: "aging_3d", label: "Aging 3d+", count: agingCount },
    { id: "missing_proof", label: "Missing proof", count: missingProofCount },
  ];

  function handleCopyFb(deal: Deal) {
    copyCaption(buildFbCaption(deal), `Copied FB caption for ${deal.dealCode}`);
  }

  const allVisibleSelected =
    filteredSummaries.length > 0 &&
    filteredSummaries.every((item) => activeSelectedIds.includes(item.deal.id));

  return (
    <div className={isMultiSelectActive ? "space-y-4 pb-24 lg:pb-20" : "space-y-4"}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="fv-h1 font-bold">In Stock</h1>

        <div className="flex flex-wrap items-center gap-2 max-w-full">
          {canMultiSelect && (
            <button
              type="button"
              aria-pressed={isMultiSelectActive}
              onClick={handleToggleMultiSelect}
              className="min-h-[44px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 fv-press shrink-0"
              style={
                isMultiSelectActive
                  ? {
                      backgroundColor: "var(--fv-accent-bg)",
                      color: "var(--fv-accent-fg)",
                    }
                  : {
                      backgroundColor: "var(--fv-subtle)",
                      color: "var(--fv-fg)",
                    }
              }
            >
              <Layers className="w-4 h-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />
              <span>Multi FB</span>
            </button>
          )}

          <div
            role="group"
            aria-label="Inventory view layout"
            className="inline-flex flex-wrap max-w-full rounded-full p-1 fv-subtle text-xs shrink-0"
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
            ref={searchInputRef}
            type="search"
            aria-label="Search active stock by deal code, rank, skin, username, email, or owner"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search code, rank, skin, user, email, or owner…"
            className="w-full min-h-[44px] pl-10 pr-10 rounded-xl fv-surface text-sm"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setQuery("")}
              className="min-w-[44px] min-h-[44px] absolute right-0 top-1/2 -translate-y-1/2 inline-flex items-center justify-center fv-muted fv-press"
            >
              <X className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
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
                  <span className="fv-tabular">{pill.count}</span>
                </button>
              );
            })}
          </div>

          <select
            aria-label="Sort active stock"
            value={sort}
            onChange={(e) => setSort(e.target.value as StockSort)}
            className="min-h-[44px] px-3.5 rounded-full fv-surface text-xs font-semibold shrink-0 max-w-full"
            style={{ color: "var(--fv-fg)" }}
          >
            <option value="default">Sort: Default</option>
            <option value="oldest">Oldest first</option>
            <option value="projected_net">Highest est. net</option>
            <option value="buy_cost">Highest cost</option>
          </select>
        </div>
      </div>

      <span className="sr-only" aria-live="polite">
        {focusedViewAnnouncement}
      </span>

      {isMultiSelectActive && (
        <div
          data-testid="multi-fb-selection-bar"
          className="rounded-2xl fv-surface px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-bold fv-tabular">
              {activeSelectedIds.length} selected
            </span>
            {activeSelectedIds.length === 0 && (
              <span className="text-xs fv-muted truncate">
                Tap deals in order
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={allVisibleSelected || filteredSummaries.length === 0}
              onClick={handleSelectAllVisible}
              className="min-h-[44px] px-3 rounded-full fv-btn-secondary text-xs font-semibold disabled:opacity-45 disabled:cursor-not-allowed"
            >
              Select all
            </button>
            <button
              type="button"
              disabled={activeSelectedIds.length === 0}
              onClick={() => setSelectedIds([])}
              className="min-h-[44px] px-3 rounded-full fv-btn-secondary text-xs font-semibold disabled:opacity-45 disabled:cursor-not-allowed"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedIds([]);
                setMultiSelectMode(false);
              }}
              className="min-h-[44px] px-3 rounded-full fv-btn-secondary text-xs font-semibold"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {summaries.length === 0 ? (
        <div
          data-testid="stock-empty-state"
          className="rounded-2xl fv-surface p-8 text-center space-y-3"
        >
          <div className="text-sm font-bold">No active stock</div>
          <p className="text-xs fv-muted">
            {mode === "live"
              ? "Add your first active account to track costs, proof packs, and aging."
              : "Add a deal to get started or select Reset demo to restore the seeded accounts."}
          </p>
          {onQuickAddClick && (
            <button
              type="button"
              onClick={onQuickAddClick}
              className="min-h-[44px] px-4 rounded-full fv-btn-primary text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
              <span>Add deal</span>
            </button>
          )}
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
        <div
          data-testid="stock-cards-grid"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
        >
          {filteredSummaries.map((item) => {
            const { deal } = item;
            const isRevealed = Boolean(revealedIds[deal.id]);
            const skinDataUrl = findSkinPreviewUrl(deal, skinPreviewUrls);
            const selectionOrder = isMultiSelectActive
              ? activeSelectedIds.indexOf(deal.id) + 1
              : 0;
            const isSelected = selectionOrder > 0;

            return (
              <article
                key={deal.id}
                data-testid={`deal-card-${deal.dealCode}`}
                data-selected={isSelected ? "true" : undefined}
                className="rounded-2xl fv-surface overflow-hidden flex flex-col"
                style={isSelected ? SELECTED_RING_STYLE : undefined}
              >
                {/* Full-bleed DICE-inspired skin banner — opens deal or toggles Multi FB selection */}
                <button
                  type="button"
                  onClick={() =>
                    isMultiSelectActive
                      ? handleToggleDealSelection(deal.id)
                      : onOpenDeal?.(deal.id)
                  }
                  aria-pressed={isMultiSelectActive ? isSelected : undefined}
                  aria-label={getDealButtonLabel(
                    deal.dealCode,
                    isMultiSelectActive,
                    selectionOrder
                  )}
                  className={`relative min-h-40 w-full ${BANNER_CLASS[deal.bannerVariant]} p-4 flex flex-col justify-between gap-3 overflow-hidden text-left fv-press cursor-pointer`}
                >
                  {skinDataUrl && (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element -- untouched original media */}
                      <img
                        src={skinDataUrl}
                        alt={`${deal.dealCode} skin showcase`}
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                      <span
                        className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-black/35"
                        aria-hidden="true"
                      />
                    </>
                  )}
                  <span className="relative z-10 flex flex-wrap items-center justify-between gap-2 w-full">
                    <span className="inline-flex items-center gap-2 max-w-full min-w-0">
                      {isMultiSelectActive &&
                        (isSelected ? (
                          <span
                            data-testid={`selection-badge-${deal.dealCode}`}
                            className="w-7 h-7 rounded-full text-xs font-extrabold fv-tabular inline-flex items-center justify-center shrink-0 shadow-sm"
                            style={{
                              backgroundColor: "var(--fv-accent-bg)",
                              color: "var(--fv-accent-fg)",
                            }}
                          >
                            {selectionOrder}
                          </span>
                        ) : (
                          <span
                            aria-hidden="true"
                            className="w-7 h-7 rounded-full border-2 border-white/85 bg-black/35 shrink-0"
                          />
                        ))}
                      <span className="text-xs font-bold px-2.5 py-1 rounded-full fv-rank-pill max-w-full break-words">
                        {deal.currentRank}
                      </span>
                    </span>
                    <AgingPill aging={item.aging} onArtwork />
                  </span>

                  <span className="relative z-10 block w-full min-w-0">
                    <span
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
                    </span>
                    <span className="block text-base font-bold text-white tracking-tight break-words mt-0.5">
                      {deal.highlightNote || `${deal.dealCode} · ${deal.currentRank}`}
                    </span>
                  </span>
                </button>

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

                  {/* Read-only verification metadata + quick copy */}
                  <div className="pt-3 border-t fv-divider space-y-2.5">
                    <div
                      data-testid={`deal-flags-${deal.dealCode}`}
                      className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs"
                    >
                      {[
                        { label: "WTR", active: deal.flags.wtr },
                        { label: "Receipts", active: deal.flags.receipts },
                        { label: "Clean Premier", active: deal.flags.cleanPremier },
                      ].map((flag) => (
                        <span
                          key={flag.label}
                          className="inline-flex items-center gap-1 font-medium"
                          style={{
                            color: flag.active
                              ? "var(--fv-fg)"
                              : "var(--fv-muted)",
                          }}
                        >
                          {flag.active ? (
                            <Check
                              className="w-3.5 h-3.5 shrink-0"
                              style={{ color: "var(--fv-green)" }}
                              strokeWidth={2}
                              aria-hidden="true"
                            />
                          ) : (
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-current opacity-50 shrink-0"
                              aria-hidden="true"
                            />
                          )}
                          <span>{flag.label}</span>
                        </span>
                      ))}
                    </div>

                    {!isMultiSelectActive && (
                      <button
                        type="button"
                        onClick={() => handleCopyFb(deal)}
                        className="w-full min-h-[44px] px-3 rounded-full fv-btn-secondary text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                      >
                        <Copy
                          className="w-3.5 h-3.5 shrink-0"
                          strokeWidth={1.8}
                          aria-hidden="true"
                        />
                        <span>Copy FB</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div
          data-testid="stock-compact-list"
          className="space-y-2.5"
        >
          {filteredSummaries.map((item) => {
            const { deal } = item;
            const isRevealed = Boolean(revealedIds[deal.id]);
            const skinDataUrl = findSkinPreviewUrl(deal, skinPreviewUrls);
            const selectionOrder = isMultiSelectActive
              ? activeSelectedIds.indexOf(deal.id) + 1
              : 0;
            const isSelected = selectionOrder > 0;

            return (
              <article
                key={deal.id}
                data-testid={`deal-compact-${deal.dealCode}`}
                data-selected={isSelected ? "true" : undefined}
                className="rounded-2xl fv-surface p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3"
                style={isSelected ? SELECTED_RING_STYLE : undefined}
              >
                <button
                  type="button"
                  onClick={() =>
                    isMultiSelectActive
                      ? handleToggleDealSelection(deal.id)
                      : onOpenDeal?.(deal.id)
                  }
                  aria-pressed={isMultiSelectActive ? isSelected : undefined}
                  aria-label={getDealButtonLabel(
                    deal.dealCode,
                    isMultiSelectActive,
                    selectionOrder
                  )}
                  className="flex items-center gap-3 min-w-0 flex-1 min-h-[44px] text-left rounded-xl fv-press"
                >
                  {isMultiSelectActive &&
                    (isSelected ? (
                      <span
                        data-testid={`selection-badge-${deal.dealCode}`}
                        className="w-7 h-7 rounded-full text-xs font-extrabold fv-tabular inline-flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: "var(--fv-accent-bg)",
                          color: "var(--fv-accent-fg)",
                        }}
                      >
                        {selectionOrder}
                      </span>
                    ) : (
                      <span
                        aria-hidden="true"
                        className="w-7 h-7 rounded-full border-2 shrink-0"
                        style={{ borderColor: "var(--fv-input-border)" }}
                      />
                    ))}
                  <span
                    className={`relative w-14 h-14 rounded-xl ${BANNER_CLASS[deal.bannerVariant]} shrink-0 flex items-end justify-center p-1 overflow-hidden`}
                  >
                    {skinDataUrl && (
                      <>
                        {/* eslint-disable-next-line @next/next/no-img-element -- untouched original media */}
                        <img
                          src={skinDataUrl}
                          alt={`${deal.dealCode} skin thumbnail`}
                          className="absolute inset-0 w-full h-full object-cover"
                        />
                        <span
                          className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent"
                          aria-hidden="true"
                        />
                      </>
                    )}
                    <span
                      className="relative z-10 text-[10px] leading-none font-bold px-1.5 py-0.5 rounded fv-glass-pill fv-mono whitespace-nowrap"
                      translate="no"
                    >
                      {deal.dealCode}
                    </span>
                  </span>

                  <span className="block min-w-0 flex-1 space-y-1">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-bold truncate">
                        {deal.currentRank}
                      </span>
                      <AgingPill aging={item.aging} />
                    </span>
                    <span className="block text-xs fv-muted truncate">
                      {deal.highlightNote || `${deal.dealCode} · ${deal.currentRank}`}
                    </span>
                    <span className="block text-xs fv-tabular fv-muted">
                      Cost {formatPhp(item.totalCost)} to{" "}
                      {formatPhp(deal.targetSellPrice)}
                    </span>
                  </span>
                </button>

                <div className="flex items-center justify-between gap-2 pt-2 border-t fv-divider sm:pt-0 sm:border-t-0 sm:flex-col sm:items-end sm:text-right sm:gap-1 shrink-0">
                  <div
                    className="text-sm font-bold fv-tabular shrink-0"
                    style={{
                      color:
                        item.projectedProfit >= 0
                          ? "var(--fv-green)"
                          : "var(--fv-red)",
                    }}
                  >
                    {formatSignedPhp(item.projectedProfit)}
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    {!isMultiSelectActive && (
                      <button
                        type="button"
                        onClick={() => handleCopyFb(deal)}
                        aria-label={`Copy FB for ${deal.dealCode}`}
                        className="min-h-[44px] px-2.5 rounded-full fv-btn-secondary text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Copy
                          className="w-3.5 h-3.5 shrink-0"
                          strokeWidth={1.8}
                          aria-hidden="true"
                        />
                        <span>Copy FB</span>
                      </button>
                    )}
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
        </div>
      )}

      {isMultiSelectActive && (
        <div
          data-testid="multi-fb-floating-bar"
          className="fixed left-0 right-0 lg:left-64 bottom-[calc(5.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-6 z-30 px-4 pointer-events-none"
        >
          <div className="pointer-events-auto max-w-md mx-auto fv-dock rounded-full pl-4 pr-1.5 py-1.5 flex items-center justify-between gap-3">
            <span className="text-xs font-semibold fv-tabular truncate">
              {activeSelectedIds.length === 0
                ? "Select deals to post"
                : activeSelectedIds.length === 1
                  ? "1 deal selected"
                  : `${activeSelectedIds.length} deals selected`}
            </span>
            <button
              type="button"
              disabled={activeSelectedIds.length === 0}
              onClick={handleCopyMultiFb}
              className="min-h-[44px] px-4 rounded-full fv-btn-primary text-xs font-bold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-45 disabled:cursor-not-allowed fv-tabular"
            >
              <Copy className="w-3.5 h-3.5 shrink-0" strokeWidth={1.8} aria-hidden="true" />
              <span>Copy FB ({activeSelectedIds.length})</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
