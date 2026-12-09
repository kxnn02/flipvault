import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import PublicProofPage from "@/app/p/[token]/page";
import { InStockView } from "@/components/demo/InStockView";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { DealDetailView } from "@/components/workspace/DealDetailView";
import { HistoryView } from "@/components/workspace/HistoryView";
import { summarizeDeal } from "@/lib/domain/calculations";
import { createDemoSeedSnapshot } from "@/lib/domain/seed";
import type { ClosedDeal } from "@/lib/domain/types";

globalThis.React = React;

const GLOBALS_CSS = readFileSync(
  resolve(process.cwd(), "src/app/globals.css"),
  "utf8"
);

describe("Active Backlog #03: Responsive reflow, unwrapped History notes & dock clearance", () => {
  const now = new Date("2026-12-08T00:00:00Z");
  const snapshot = createDemoSeedSnapshot(now);
  const inStockDeals = snapshot.deals.filter((d) => d.status === "in_stock");
  const summaries = inStockDeals.map((d) =>
    summarizeDeal(d, now, snapshot.settings)
  );
  const closedDeals = snapshot.deals.filter(
    (d): d is ClosedDeal => d.status !== "in_stock"
  );

  it("uses min-height and vertical flex gap on In Stock and Deal Detail hero banners and allows wrapping", () => {
    const stockHtml = renderToStaticMarkup(
      createElement(InStockView, {
        mode: "demo",
        summaries,
        viewMode: "cards",
        onChangeViewMode: () => {},
        revealedIds: {},
        onToggleReveal: () => {},
      })
    );

    expect(stockHtml).toContain("min-h-40");
    expect(stockHtml).not.toContain("relative h-40 w-full");
    expect(stockHtml).toContain("flex-wrap items-center justify-between gap-2");

    const firstHighlight = inStockDeals[0].highlightNote;
    expect(stockHtml).toContain(firstHighlight);
    expect(stockHtml).not.toMatch(
      new RegExp(`truncate[^>]*>${firstHighlight.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`)
    );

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

    expect(detailHtml).toContain("min-h-56 sm:min-h-64");
    expect(detailHtml).not.toContain("relative h-56 sm:h-64");
  });

  it("wraps closed deal tradeNote and refundNote across lines in History rows instead of truncating", () => {
    const historyHtml = renderToStaticMarkup(
      createElement(HistoryView, {
        closedDeals,
        onOpenDeal: () => {},
      })
    );

    const notedDeal = closedDeals.find((d) => d.tradeNote || d.refundNote);
    expect(notedDeal).toBeDefined();
    const noteText = (notedDeal!.refundNote ?? notedDeal!.tradeNote)!;
    expect(historyHtml).toContain(noteText);
    expect(historyHtml).not.toMatch(/class="[^"]*truncate[^"]*">[^<]*(?:Trade|Refund|pulled|Traded)/i);
    expect(historyHtml).toContain("break-words");
  });

  it("renders Public Proof hero with min-height, shrink-safe attached rows, and break-words owner URLs", async () => {
    const pageElement = await PublicProofPage({
      params: Promise.resolve({ token: "demo-fv-012" }),
    });
    const html = renderToStaticMarkup(
      createElement(ThemeProvider, null, pageElement)
    );

    expect(html).toContain("min-h-56 sm:min-h-64");
    expect(html).not.toContain("relative h-56 sm:h-64");
    expect(html).toContain("break-words");
    expect(html).not.toContain("break-all");
    expect(html).toContain("shrink-0");
    expect(html).toContain("min-w-0 flex-1");
  });

  it("defines root scroll-padding-block-end below 1024px to clear the floating bottom dock", () => {
    expect(GLOBALS_CSS).toMatch(
      /@media\s*\(max-width:\s*1023\.98px\)\s*\{[\s\S]*html\s*\{[\s\S]*scroll-padding-block-end:\s*calc\([^)]*env\(safe-area-inset-bottom,\s*0px\)/
    );
  });
});
