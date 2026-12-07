import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { InStockView } from "@/components/demo/InStockView";
import {
  sortInStockSummaries,
  summarizeDeal,
} from "@/lib/domain/calculations";
import { createDemoSeedSnapshot } from "@/lib/domain/seed";

// Vitest transforms JSX with classic React.createElement in node mode
globalThis.React = React;

describe("Ticket #05: sortInStockSummaries", () => {
  const now = new Date("2026-04-07T08:00:00.000Z");
  const seed = createDemoSeedSnapshot(now);
  const summaries = seed.deals
    .filter((d) => d.status === "in_stock")
    .map((d) => summarizeDeal(d, now, seed.settings));

  it("preserves input order for default sort without mutating input", () => {
    const originalCodes = summaries.map((s) => s.deal.dealCode);
    const sorted = sortInStockSummaries(summaries, "default");
    expect(sorted.map((s) => s.deal.dealCode)).toEqual(originalCodes);
    expect(sorted).not.toBe(summaries);
  });

  it("sorts oldest first by cashLockedDays descending, then earlier capitalOriginAt", () => {
    const sorted = sortInStockSummaries(summaries, "oldest");
    for (let i = 1; i < sorted.length; i++) {
      expect(sorted[i - 1].aging.cashLockedDays).toBeGreaterThanOrEqual(
        sorted[i].aging.cashLockedDays
      );
    }
    expect(sorted[0].deal.dealCode).toBe("FV-012");
  });

  it("sorts highest projected net descending", () => {
    const sorted = sortInStockSummaries(summaries, "projected_net");
    for (let i = 1; i < sorted.length; i++) {
      expect(sorted[i - 1].projectedProfit).toBeGreaterThanOrEqual(
        sorted[i].projectedProfit
      );
    }
  });

  it("sorts highest buy cost (totalCost) descending", () => {
    const sorted = sortInStockSummaries(summaries, "buy_cost");
    for (let i = 1; i < sorted.length; i++) {
      expect(sorted[i - 1].totalCost).toBeGreaterThanOrEqual(
        sorted[i].totalCost
      );
    }
  });
});

describe("Ticket #05: InStockView empty state copy by mode", () => {
  it("renders inline Add Deal CTA and omits Reset Demo copy in live mode", () => {
    const html = renderToStaticMarkup(
      createElement(InStockView, {
        mode: "live",
        summaries: [],
        viewMode: "cards",
        onChangeViewMode: () => {},
        revealedIds: {},
        onToggleReveal: () => {},
        onQuickAddClick: () => {},
      })
    );
    expect(html).toContain("Add Deal");
    expect(html).not.toContain("Reset Demo");
  });

  it("mentions Reset Demo in demo mode empty state", () => {
    const html = renderToStaticMarkup(
      createElement(InStockView, {
        mode: "demo",
        summaries: [],
        viewMode: "cards",
        onChangeViewMode: () => {},
        revealedIds: {},
        onToggleReveal: () => {},
        onQuickAddClick: () => {},
      })
    );
    expect(html).toContain("Add Deal");
    expect(html).toContain("Reset Demo");
  });
});
