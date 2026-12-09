import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AppShell } from "@/components/shell/AppShell";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { DealDetailView } from "@/components/workspace/DealDetailView";
import { HistoryView } from "@/components/workspace/HistoryView";
import { MarkRefundedSheet } from "@/components/workspace/MarkRefundedSheet";
import { UsernameHistoryBanner } from "@/components/workspace/shared";
import { validateRecordTradeUsername } from "@/lib/domain/form-validation";
import { createDemoSeedSnapshot } from "@/lib/domain/seed";
import type { ClosedDeal } from "@/lib/domain/types";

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

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  if (!/^[0-9a-f]{6}$/i.test(clean)) {
    throw new Error(`Expected 6-digit hex color, got "${hex}"`);
  }
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

function collectSourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir)) {
    const fullPath = join(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      files.push(...collectSourceFiles(fullPath));
    } else if (/\.(ts|tsx|css)$/.test(entry)) {
      files.push(fullPath);
    }
  }
  return files;
}

describe("Active Backlog #05: Semantic foreground tokens, empty History, and recovery copy", () => {
  const light = parseThemeBlock(
    /:root,\s*\[data-theme="light"\]\s*\{([^}]+)\}/
  );
  const dark = parseThemeBlock(/\[data-theme="dark"\]\s*\{([^}]+)\}/);

  it("defines --fv-danger-fg and --fv-inverse-fg with >= 4.5:1 AA contrast in Light and Dark themes", () => {
    for (const [name, theme] of [
      ["light", light],
      ["dark", dark],
    ] as const) {
      expect(theme["--fv-danger-fg"], `${name} --fv-danger-fg`).toBeTruthy();
      expect(theme["--fv-inverse-fg"], `${name} --fv-inverse-fg`).toBeTruthy();

      expect(
        contrastRatio(theme["--fv-danger-fg"], theme["--fv-red"]),
        `${name} danger-fg/red`
      ).toBeGreaterThanOrEqual(4.5);

      expect(
        contrastRatio(theme["--fv-inverse-fg"], theme["--fv-fg"]),
        `${name} inverse-fg/fg`
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("eliminates color: var(--fv-bg) foreground misuse and uses semantic tokens on toasts and destructive actions", () => {
    const srcFiles = collectSourceFiles(resolve(process.cwd(), "src"));
    for (const file of srcFiles) {
      const contents = readFileSync(file, "utf8");
      expect(contents, `${file} should not use var(--fv-bg) as text color`).not.toMatch(
        /(?<![a-z-])color\s*:\s*["']?var\(--fv-bg\)/
      );
    }

    const renderToastShell = (
      toastMessage: string,
      toastTone: "info" | "error"
    ) =>
      renderToStaticMarkup(
        createElement(
          ThemeProvider,
          null,
          createElement(
            AppShell,
            {
              activeTab: "stock",
              onSelectTab: () => {},
              activeStockCount: 3,
              onQuickAddClick: () => {},
              toastMessage,
              toastTone,
              onDismissToast: () => {},
              modeLabel: "Demo Mode",
              storageLabel: "Local Proof Cache",
              storageValue: "1.2 MB / 50 MB",
              storageCaption: "Demo sandbox",
              storagePercent: 10,
            } as Omit<React.ComponentProps<typeof AppShell>, "children"> as React.ComponentProps<typeof AppShell>,
            createElement("div", null, "Body")
          )
        )
      );

    const infoHtml = renderToastShell("Copied FB caption for FV-012", "info");
    expect(infoHtml).toContain("color:var(--fv-inverse-fg)");
    expect(infoHtml).not.toContain("color:var(--fv-bg)");

    const errorHtml = renderToastShell("Save failed", "error");
    expect(errorHtml).toContain("color:var(--fv-danger-fg)");
    expect(errorHtml).not.toContain("color:var(--fv-bg)");

    const snapshot = createDemoSeedSnapshot(new Date("2026-12-08T00:00:00Z"));
    const refundHtml = renderToStaticMarkup(
      createElement(MarkRefundedSheet, {
        deal: snapshot.deals[0],
        onClose: () => {},
        onSubmit: async () => {},
      })
    );
    expect(refundHtml).toContain("color:var(--fv-danger-fg)");
    expect(refundHtml).not.toContain("color:var(--fv-bg)");
  });

  it("renders a truthful empty History state without Reset filters when closedDeals is empty", () => {
    const emptyHtml = renderToStaticMarkup(
      createElement(HistoryView, {
        closedDeals: [],
        onOpenDeal: () => {},
      })
    );

    expect(emptyHtml).toContain('data-testid="history-empty-state"');
    expect(emptyHtml).toMatch(/sold,\s*traded,\s*and\s*refunded deals will appear here/i);
    expect(emptyHtml).not.toContain("Reset filters");
    expect(emptyHtml).not.toContain('data-testid="history-filter-empty"');

    const snapshot = createDemoSeedSnapshot(new Date("2026-12-08T00:00:00Z"));
    const closedDeals = snapshot.deals.filter(
      (d): d is ClosedDeal => d.status !== "in_stock"
    );
    const populatedHtml = renderToStaticMarkup(
      createElement(HistoryView, {
        closedDeals,
        onOpenDeal: () => {},
      })
    );
    expect(populatedHtml).toContain('data-testid="history-list"');
    expect(populatedHtml).not.toContain('data-testid="history-empty-state"');
  });

  it("includes recovery steps in duplicate-active-username alerts for UsernameHistoryBanner and Record Trade", () => {
    const bannerHtml = renderToStaticMarkup(
      createElement(UsernameHistoryBanner, {
        username: "val_kuro92",
        history: {
          status: "duplicate_active",
          dealId: "fv-012",
          dealCode: "FV-012",
        },
      })
    );

    expect(bannerHtml).toContain("Blocked: val_kuro92 is already In Stock as FV-012.");
    expect(bannerHtml).toMatch(
      /close the active deal first or enter a different riot username/i
    );

    expect(
      validateRecordTradeUsername({
        incomingUsername: "   ",
        isDuplicateActive: false,
      })
    ).toBe("Incoming Riot username is required.");

    const dupError = validateRecordTradeUsername({
      incomingUsername: "zenith_op07",
      isDuplicateActive: true,
      duplicateDealCode: "FV-013",
    });
    expect(dupError).toContain("zenith_op07 is already in stock as FV-013.");
    expect(dupError).toMatch(
      /close the active deal first or enter a different riot username/i
    );
  });

  it("announces 'Copied FB caption for <deal code>' in Sentence case from both In Stock and Deal Detail", () => {
    const inStockSrc = readFileSync(
      resolve(process.cwd(), "src/components/demo/InStockView.tsx"),
      "utf8"
    );
    const dealDetailSrc = readFileSync(
      resolve(process.cwd(), "src/components/workspace/DealDetailView.tsx"),
      "utf8"
    );

    expect(inStockSrc).toContain("Copied FB caption for ${deal.dealCode}");
    expect(dealDetailSrc).toContain("Copied FB caption for ${deal.dealCode}");
    expect(dealDetailSrc).not.toContain("Copied FB Caption");

    // Ensure DealDetailView still imports and renders cleanly
    const snapshot = createDemoSeedSnapshot(new Date("2026-12-08T00:00:00Z"));
    const detailHtml = renderToStaticMarkup(
      createElement(DealDetailView, {
        mode: "demo",
        deal: snapshot.deals[0],
        settings: snapshot.settings,
        now: new Date("2026-12-08T00:00:00Z"),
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
    expect(detailHtml).toContain(`data-testid="deal-detail-${snapshot.deals[0].dealCode}"`);
  });
});
