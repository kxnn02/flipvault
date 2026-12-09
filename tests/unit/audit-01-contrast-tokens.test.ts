import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { InStockView } from "@/components/demo/InStockView";
import { HistoryView } from "@/components/workspace/HistoryView";
import { OverviewView } from "@/components/workspace/OverviewView";
import {
  calculateOverviewMetrics,
  summarizeDeal,
} from "@/lib/domain/calculations";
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

describe("Ticket #01: Light & Dark theme contrast tokens", () => {
  const light = parseThemeBlock(/:root,\s*\[data-theme="light"\]\s*\{([^}]+)\}/);
  const dark = parseThemeBlock(/\[data-theme="dark"\]\s*\{([^}]+)\}/);

  it("meets >= 4.5:1 AA contrast for text tokens in Light and Dark themes", () => {
    for (const [name, theme] of [
      ["light", light],
      ["dark", dark],
    ] as const) {
      expect(
        contrastRatio(theme["--fv-fg"], theme["--fv-surface"]),
        `${name} fg/surface`
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(theme["--fv-fg"], theme["--fv-bg"]),
        `${name} fg/bg`
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(theme["--fv-muted"], theme["--fv-surface"]),
        `${name} muted/surface`
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(theme["--fv-muted"], theme["--fv-bg"]),
        `${name} muted/bg`
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(theme["--fv-accent-fg"], theme["--fv-accent-bg"]),
        `${name} accent-fg/accent-bg`
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("defines --fv-input-border meeting >= 3.0:1 non-text contrast against surface, bg, and subtle in both themes", () => {
    for (const [name, theme] of [
      ["light", light],
      ["dark", dark],
    ] as const) {
      const border = theme["--fv-input-border"];
      expect(border, `${name} --fv-input-border defined`).toBeTruthy();
      expect(
        contrastRatio(border, theme["--fv-surface"]),
        `${name} input-border/surface`
      ).toBeGreaterThanOrEqual(3);
      expect(
        contrastRatio(border, theme["--fv-bg"]),
        `${name} input-border/bg`
      ).toBeGreaterThanOrEqual(3);
      expect(
        contrastRatio(border, theme["--fv-subtle"]),
        `${name} input-border/subtle`
      ).toBeGreaterThanOrEqual(3);
    }
  });

  it("keeps a 1px transparent card border in Light Mode for forced-colors resilience", () => {
    expect(light["--fv-card-border-width"]).toBe("1px");
    expect(light["--fv-card-border-color"]).toBe("transparent");
  });

  it("gates plain-CSS button hovers behind @media (hover: hover) and excludes :disabled from press scaling", () => {
    expect(GLOBALS_CSS).toMatch(
      /@media\s*\(hover:\s*hover\)\s*\{[\s\S]*\.fv-btn-primary:hover[\s\S]*\.fv-btn-secondary:hover[\s\S]*\}/
    );
    expect(GLOBALS_CSS).not.toMatch(/\.fv-btn-primary:active\b/);
    expect(GLOBALS_CSS).not.toMatch(/\.fv-btn-secondary:active\b/);
    expect(GLOBALS_CSS).not.toMatch(/\.fv-press:active\b/);
    expect(GLOBALS_CSS).toContain(".fv-btn-primary:not(:disabled):active");
    expect(GLOBALS_CSS).toContain(".fv-btn-secondary:not(:disabled):active");
    expect(GLOBALS_CSS).toContain(".fv-press:not(:disabled):active");
  });
});

describe("Ticket #01: Filter pill counts & Overview motion-safe styling", () => {
  const now = new Date("2026-04-07T08:00:00.000Z");
  const seed = createDemoSeedSnapshot(now);
  const summaries = seed.deals
    .filter((d) => d.status === "in_stock")
    .map((d) => summarizeDeal(d, now, seed.settings));
  const closedDeals = seed.deals.filter(
    (d): d is ClosedDeal => d.status !== "in_stock"
  );

  it("renders In Stock and History filter pill counts without opacity-80", () => {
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
    const historyHtml = renderToStaticMarkup(
      createElement(HistoryView, {
        closedDeals,
        onOpenDeal: () => {},
      })
    );
    expect(stockHtml).not.toContain("opacity-80");
    expect(historyHtml).not.toContain("opacity-80");
  });

  it("animates Overview budget cap fill transform only behind motion-safe", () => {
    const metrics = calculateOverviewMetrics(
      summaries,
      seed.settings,
      seed.deals,
      now
    );
    const html = renderToStaticMarkup(
      createElement(OverviewView, {
        metrics,
        onGoToStock: () => {},
        onOpenDeal: () => {},
      })
    );
    expect(html).not.toContain("transition-all");
    expect(html).toContain("motion-safe:transition-transform");
  });
});
