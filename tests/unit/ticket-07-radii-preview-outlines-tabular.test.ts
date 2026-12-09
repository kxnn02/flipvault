import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import PublicProofPage from "@/app/p/[token]/page";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import {
  DealDetailView,
  ProofPreviewModal,
} from "@/components/workspace/DealDetailView";
import { MarkRefundedSheet } from "@/components/workspace/MarkRefundedSheet";
import { MarkSoldSheet } from "@/components/workspace/MarkSoldSheet";
import { QuickAddSheet } from "@/components/workspace/QuickAddSheet";
import { RecordTradeSheet } from "@/components/workspace/RecordTradeSheet";
import { createDemoSeedSnapshot } from "@/lib/domain/seed";

globalThis.React = React;

const GLOBALS_CSS = readFileSync(
  resolve(process.cwd(), "src/app/globals.css"),
  "utf8"
);

function parseThemeBlock(selectorPattern: RegExp): Record<string, string> {
  const match = GLOBALS_CSS.match(selectorPattern);
  if (!match) {
    throw new Error(`Theme block not found for ${selectorPattern}`);
  }
  const vars: Record<string, string> = {};
  for (const line of match[1].split("\n")) {
    const varMatch = line.match(/^\s*(--fv-[a-z0-9-]+)\s*:\s*([^;]+);/i);
    if (varMatch) {
      vars[varMatch[1]] = varMatch[2].trim();
    }
  }
  return vars;
}

describe("Ticket #07: Concentric radii, proof preview containment, image outlines & tabular figures", () => {
  const now = new Date("2026-12-08T00:00:00Z");
  const snapshot = createDemoSeedSnapshot(now);
  const inStockDeal = snapshot.deals.find((d) => d.status === "in_stock")!;

  it("defines Light (black/10) and Dark (white/10) inset outline tokens and .fv-proof-outline rule", () => {
    const light = parseThemeBlock(/:root,\s*\[data-theme="light"\]\s*\{([^}]+)\}/);
    const dark = parseThemeBlock(/\[data-theme="dark"\]\s*\{([^}]+)\}/);

    expect(light["--fv-proof-outline"]).toBe("rgba(0, 0, 0, 0.1)");
    expect(dark["--fv-proof-outline"]).toBe("rgba(255, 255, 255, 0.1)");

    const rule = GLOBALS_CSS.match(/\.fv-proof-outline\s*\{([^}]+)\}/)?.[1] ?? "";
    expect(rule).toContain("outline: 1px solid var(--fv-proof-outline)");
    expect(rule).toContain("outline-offset: -1px");
  });

  it("steps nested Deal Detail handover panel and action tiles down to rounded-xl while keeping outer rounded-2xl cards", () => {
    const dealWithHero = {
      ...inStockDeal,
      proofFiles: [
        {
          id: "proof-hero",
          category: "skin_image" as const,
          displayName: "hero.png",
          mimeType: "image/png",
          fileSizeBytes: 128,
          dataUrl: "data:image/png;base64,iVBORw0KGgo=",
          createdAt: now.toISOString(),
        },
      ],
    };

    const html = renderToStaticMarkup(
      createElement(DealDetailView, {
        mode: "demo",
        deal: dealWithHero,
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

    expect(html).toContain('<section class="rounded-2xl fv-surface overflow-hidden">');

    const privateGroupTag = html.match(
      /<div[^>]*data-testid="handover-private-group"[^>]*>/
    )?.[0];
    expect(privateGroupTag).toBeDefined();
    expect(privateGroupTag).toContain("rounded-xl");
    expect(privateGroupTag).not.toContain("rounded-2xl");

    const publicGroupBlock =
      html.match(
        /<div[^>]*data-testid="handover-public-group"[^>]*>[\s\S]*?<\/div>\s*<div[^>]*data-testid="handover-private-group"/
      )?.[0] ?? "";
    const tileMatches = publicGroupBlock.match(/<button[^>]*>/g) ?? [];
    expect(tileMatches.length).toBe(3);
    for (const tileTag of tileMatches) {
      expect(tileTag).toContain("rounded-xl");
      expect(tileTag).not.toContain("rounded-2xl");
    }

    const heroImgTag = html.match(
      new RegExp(`<img[^>]*alt="${dealWithHero.dealCode} skin showcase"[^>]*>`)
    )?.[0];
    expect(heroImgTag).toBeDefined();
    expect(heroImgTag).toContain("fv-proof-outline");
  });

  it("renders ProofPreviewModal with overscroll-contain and fv-proof-outline on the preview image", () => {
    const html = renderToStaticMarkup(
      createElement(ProofPreviewModal, {
        preview: {
          url: "data:image/png;base64,iVBORw0KGgo=",
          displayName: "receipt.png",
        },
        onClose: () => {},
      })
    );

    const dialogTag = html.match(
      /<div[^>]*data-testid="proof-preview-modal"[^>]*>/
    )?.[0];
    expect(dialogTag).toBeDefined();
    expect(dialogTag).toContain("overscroll-contain");

    const previewImgTag = html.match(/<img[^>]*alt="receipt\.png"[^>]*>/)?.[0];
    expect(previewImgTag).toBeDefined();
    expect(previewImgTag).toContain("fv-proof-outline");
  });

  it("applies fv-proof-outline to skin showcase and attached proof images on 24h Public Proof pages", async () => {
    const pageEl = await PublicProofPage({
      params: Promise.resolve({ token: "demo-fv-012" }),
    });
    const html = renderToStaticMarkup(
      createElement(ThemeProvider, null, pageEl)
    );

    const imgTags = html.match(/<img[^>]*>/g) ?? [];
    expect(imgTags.length).toBeGreaterThanOrEqual(2);
    for (const imgTag of imgTags) {
      expect(imgTag).toContain("fv-proof-outline");
    }
  });

  it("applies fv-tabular to live currency figures in subtitles and footers across all four sheets", () => {
    const qaHtml = renderToStaticMarkup(
      createElement(QuickAddSheet, {
        open: true,
        onClose: () => {},
        deals: snapshot.deals,
        settings: snapshot.settings,
        onSubmit: async () => {},
      })
    );
    expect(qaHtml).toMatch(
      /<div[^>]*class="[^"]*fv-tabular[^"]*"[^>]*>Projected net \(cost ₱/
    );
    expect(qaHtml).toMatch(
      /<div[^>]*data-testid="quick-add-projected-profit"[^>]*class="[^"]*fv-tabular[^"]*"/
    );

    const soldHtml = renderToStaticMarkup(
      createElement(MarkSoldSheet, {
        deal: inStockDeal,
        settings: snapshot.settings,
        onClose: () => {},
        onSubmit: async () => {},
      })
    );
    expect(soldHtml).toMatch(
      /<p[^>]*class="[^"]*fv-tabular[^"]*"[^>]*>Cost tied up: ₱/
    );
    expect(soldHtml).toMatch(
      /<div[^>]*data-testid="mark-sold-realized-preview"[^>]*class="[^"]*fv-tabular[^"]*"/
    );

    const tradeHtml = renderToStaticMarkup(
      createElement(RecordTradeSheet, {
        outgoingDeal: inStockDeal,
        deals: snapshot.deals,
        settings: snapshot.settings,
        onClose: () => {},
        onSubmit: async () => {},
      })
    );
    expect(tradeHtml).toMatch(
      /<p[^>]*class="[^"]*fv-tabular[^"]*"[^>]*>Outgoing cost: ₱/
    );
    expect(tradeHtml).toMatch(
      /<span[^>]*data-testid="trade-carried-basis"[^>]*class="[^"]*fv-tabular[^"]*"/
    );

    const refundHtml = renderToStaticMarkup(
      createElement(MarkRefundedSheet, {
        deal: inStockDeal,
        onClose: () => {},
        onSubmit: async () => {},
      })
    );
    expect(refundHtml).toMatch(
      /<p[^>]*class="[^"]*fv-tabular[^"]*"[^>]*>Preserves original cost \(₱/
    );
    expect(refundHtml).toMatch(
      /<div[^>]*data-testid="refund-net-preview"[^>]*class="[^"]*fv-tabular[^"]*"/
    );
  });
});
