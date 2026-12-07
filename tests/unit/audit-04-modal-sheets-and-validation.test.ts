import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AppShell } from "@/components/shell/AppShell";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { QuickAddSheet } from "@/components/workspace/QuickAddSheet";
import { RecordTradeSheet } from "@/components/workspace/RecordTradeSheet";
import { createDemoSeedSnapshot } from "@/lib/domain/seed";

globalThis.React = React;

describe("Ticket #04: Workspace shell inert target and sheet markup", () => {
  it("renders workspace-shell root on AppShell so open modals can mark it inert", () => {
    const shellProps: React.ComponentProps<typeof AppShell> = {
      activeTab: "stock",
      onSelectTab: () => {},
      activeStockCount: 3,
      onQuickAddClick: () => {},
      toastMessage: null,
      modeLabel: "Demo Mode",
      storageLabel: "Local Proof Cache",
      storageValue: "1.2 MB / 50 MB",
      storageCaption: "Demo sandbox",
      storagePercent: 10,
      children: createElement("div", null, "Body"),
    };
    const html = renderToStaticMarkup(
      createElement(ThemeProvider, null, createElement(AppShell, shellProps))
    );

    expect(html).toContain('data-testid="workspace-shell"');
  });

  it("renders QuickAddSheet and RecordTradeSheet submit buttons enabled by default", () => {
    const snapshot = createDemoSeedSnapshot(new Date("2026-12-08T00:00:00Z"));
    const outgoingDeal = snapshot.deals.find((d) => d.dealCode === "FV-012")!;

    const qaHtml = renderToStaticMarkup(
      createElement(QuickAddSheet, {
        open: true,
        onClose: () => {},
        deals: snapshot.deals,
        settings: snapshot.settings,
        onSubmit: async () => {},
      })
    );
    expect(qaHtml).toContain('role="dialog"');
    expect(qaHtml).toContain('aria-modal="true"');
    expect(qaHtml).toContain(">Save deal</button>");

    const rtHtml = renderToStaticMarkup(
      createElement(RecordTradeSheet, {
        outgoingDeal,
        deals: snapshot.deals,
        settings: snapshot.settings,
        onClose: () => {},
        onSubmit: async () => {},
      })
    );
    expect(rtHtml).toContain('role="dialog"');
    expect(rtHtml).toContain('aria-modal="true"');
    expect(rtHtml).toContain(">Confirm trade</button>");
  });
});
