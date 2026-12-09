import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { InStockView } from "@/components/demo/InStockView";
import { DealDetailView } from "@/components/workspace/DealDetailView";
import { DraggableSheet } from "@/components/workspace/DraggableSheet";
import { MarkRefundedSheet } from "@/components/workspace/MarkRefundedSheet";
import { MarkSoldSheet } from "@/components/workspace/MarkSoldSheet";
import { OverviewView } from "@/components/workspace/OverviewView";
import { RecordTradeSheet } from "@/components/workspace/RecordTradeSheet";
import {
  calculateOverviewMetrics,
  summarizeDeal,
} from "@/lib/domain/calculations";
import { createDemoSeedSnapshot } from "@/lib/domain/seed";

globalThis.React = React;

const GLOBALS_CSS = readFileSync(
  resolve(process.cwd(), "src/app/globals.css"),
  "utf8"
);

describe("Ticket #06: Sheet motion, instant stock switching, composited progress & button ease-out", () => {
  const now = new Date("2026-12-08T00:00:00Z");
  const snapshot = createDemoSeedSnapshot(now);
  const inStockDeals = snapshot.deals.filter((d) => d.status === "in_stock");
  const summaries = inStockDeals.map((d) =>
    summarizeDeal(d, now, snapshot.settings)
  );
  const metrics = calculateOverviewMetrics(
    summaries,
    snapshot.settings,
    snapshot.deals,
    now
  );

  it("renders In Stock Cards and Compact containers without mount spring opacity/travel styles", () => {
    const cardsHtml = renderToStaticMarkup(
      createElement(InStockView, {
        mode: "demo",
        summaries,
        viewMode: "cards",
        onChangeViewMode: () => {},
        revealedIds: {},
        onToggleReveal: () => {},
      })
    );
    const compactHtml = renderToStaticMarkup(
      createElement(InStockView, {
        mode: "demo",
        summaries,
        viewMode: "compact",
        onChangeViewMode: () => {},
        revealedIds: {},
        onToggleReveal: () => {},
      })
    );

    const cardsTag = cardsHtml.match(/<div[^>]*data-testid="stock-cards-grid"[^>]*>/)?.[0];
    const compactTag = compactHtml.match(/<div[^>]*data-testid="stock-compact-list"[^>]*>/)?.[0];

    expect(cardsTag).toBeDefined();
    expect(compactTag).toBeDefined();
    expect(cardsTag).not.toContain("style=");
    expect(compactTag).not.toContain("style=");
  });

  it("animates Overview budget cap fill via composited scaleX from leading edge and preserves progressbar ARIA", () => {
    const html = renderToStaticMarkup(
      createElement(OverviewView, {
        metrics,
        onGoToStock: () => {},
        onOpenDeal: () => {},
      })
    );

    expect(html).toContain('role="progressbar"');
    expect(html).toContain(`aria-valuenow="${metrics.budgetUsagePercent}"`);
    expect(html).toContain('aria-valuemin="0"');
    expect(html).toContain('aria-valuemax="100"');

    const fillTag = html.match(/<div[^>]*data-testid="overview-budget-fill"[^>]*>/)?.[0];
    expect(fillTag).toBeDefined();
    expect(fillTag).toContain("motion-safe:transition-transform");
    expect(fillTag).toContain("origin-left");
    expect(fillTag).toContain("rtl:origin-right");
    expect(fillTag).toContain("w-full");
    expect(fillTag).toContain("scaleX(");
    expect(fillTag).not.toContain("transition-[width]");
    expect(fillTag).not.toMatch(/\bwidth:\s*\d+%/);

    const overCapHtml = renderToStaticMarkup(
      createElement(OverviewView, {
        metrics: { ...metrics, budgetUsagePercent: 145, cashTiedUp: metrics.budgetCap + 500 },
        onGoToStock: () => {},
        onOpenDeal: () => {},
      })
    );
    expect(overCapHtml).toContain('aria-valuenow="100"');
    expect(overCapHtml).toContain("scaleX(1)");
  });

  it("uses ease-out (not ease) on global button color/opacity transitions", () => {
    const primaryBlock = GLOBALS_CSS.match(/\.fv-btn-primary\s*\{([^}]+)\}/)?.[1] ?? "";
    const secondaryBlock = GLOBALS_CSS.match(/\.fv-btn-secondary\s*\{([^}]+)\}/)?.[1] ?? "";
    const pressBlock = GLOBALS_CSS.match(/\.fv-press\s*\{([^}]+)\}/)?.[1] ?? "";
    const reducedBlock =
      GLOBALS_CSS.match(
        /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*?)\n\}/
      )?.[1] ?? "";

    expect(primaryBlock).toContain("background-color 150ms ease-out");
    expect(secondaryBlock).toContain("opacity 150ms ease-out");
    expect(pressBlock).toContain("background-color 150ms ease-out");
    expect(pressBlock).toContain("color 150ms ease-out");
    expect(reducedBlock).toContain("opacity 150ms ease-out");

    expect(primaryBlock).not.toMatch(/\bease(?:\s*[;,])/);
    expect(secondaryBlock).not.toMatch(/\bease(?:\s*[;,])/);
    expect(pressBlock).not.toMatch(/\bease(?:\s*[;,])/);
    expect(reducedBlock).not.toMatch(/\bease(?:\s*[;,])/);
  });

  it("applies fv-press to Mark refunded and Delete deal actions in DealDetailView", () => {
    const detailHtml = renderToStaticMarkup(
      createElement(DealDetailView, {
        mode: "demo",
        deal: inStockDeals[0],
        settings: snapshot.settings,
        now,
        boundEmailSuggestions: [],
        shareLinks: [],
        isUsernameRevealed: false,
        onToggleReveal: () => {},
        onBack: () => {},
        onOpenDealByCode: () => {},
        onSaveDeal: async () => {},
        onSaveOwnerChain: async () => {},
        onUploadProof: async () => {},
        onRemoveProof: async () => {},
        onGetProofBytes: async () => new Uint8Array(),
        onGetProofPreviewUrl: async () => null,
        onCreateShareLink: async () => {
          throw new Error("unused");
        },
        onRevokeShareLink: async () => {},
        onOpenMarkSold: () => {},
        onOpenRecordTrade: () => {},
        onOpenMarkRefunded: () => {},
        onDeleteDeal: async () => {},
        onCopyText: () => {},
        onNotify: () => {},
      })
    );

    const markRefundedBtn = detailHtml.match(/<button[^>]*>[\s\S]*?Mark refunded[\s\S]*?<\/button>/)?.[0];
    const deleteDealBtn = detailHtml.match(/<button[^>]*>Delete deal<\/button>/)?.[0];

    expect(markRefundedBtn).toBeDefined();
    expect(markRefundedBtn).toContain("fv-press");
    expect(deleteDealBtn).toBeDefined();
    expect(deleteDealBtn).toContain("fv-press");
  });

  it("renders DraggableSheet and lifecycle sheets with sheet-panel and backdrop markers when open and nothing when closed", () => {
    const deal = inStockDeals[0];

    const closedProps: React.ComponentProps<typeof DraggableSheet> = {
      open: false,
      onClose: () => {},
      title: "Test Sheet",
      testId: "test-sheet",
      children: createElement("div", null, "Body"),
    };
    const closedSheet = renderToStaticMarkup(
      createElement(DraggableSheet, closedProps)
    );
    expect(closedSheet).toBe("");

    const openProps: React.ComponentProps<typeof DraggableSheet> = {
      open: true,
      onClose: () => {},
      title: "Test Sheet",
      testId: "test-sheet",
      children: createElement("div", null, "Body"),
    };
    const openSheet = renderToStaticMarkup(
      createElement(DraggableSheet, openProps)
    );
    expect(openSheet).toContain('role="dialog"');
    expect(openSheet).toContain('data-testid="sheet-backdrop"');
    expect(openSheet).toContain('data-testid="sheet-panel"');

    const soldHtml = renderToStaticMarkup(
      createElement(MarkSoldSheet, {
        deal,
        settings: snapshot.settings,
        onClose: () => {},
        onSubmit: async () => {},
      })
    );
    expect(soldHtml).toContain('data-testid="mark-sold-sheet"');
    expect(soldHtml).toContain('data-testid="sheet-panel"');

    const tradeHtml = renderToStaticMarkup(
      createElement(RecordTradeSheet, {
        outgoingDeal: deal,
        deals: snapshot.deals,
        settings: snapshot.settings,
        onClose: () => {},
        onSubmit: async () => {},
      })
    );
    expect(tradeHtml).toContain('data-testid="record-trade-sheet"');

    const refundHtml = renderToStaticMarkup(
      createElement(MarkRefundedSheet, {
        deal,
        onClose: () => {},
        onSubmit: async () => {},
      })
    );
    expect(refundHtml).toContain('data-testid="mark-refunded-sheet"');
  });
});
