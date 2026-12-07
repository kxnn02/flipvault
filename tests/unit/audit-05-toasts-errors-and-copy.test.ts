import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import PublicProofError from "@/app/p/[token]/error";
import { AppShell } from "@/components/shell/AppShell";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { DealDetailView } from "@/components/workspace/DealDetailView";
import { SettingsView } from "@/components/workspace/SettingsView";
import { UsernameHistoryBanner } from "@/components/workspace/shared";
import { createDemoSeedSnapshot } from "@/lib/domain/seed";

globalThis.React = React;

function renderAppShell(
  overrides: Partial<React.ComponentProps<typeof AppShell>> = {}
) {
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
    onResetDemo: () => {},
    children: createElement("div", null, "Workspace body"),
    ...overrides,
  };
  return renderToStaticMarkup(
    createElement(ThemeProvider, null, createElement(AppShell, shellProps))
  );
}

describe("Ticket #05: Persistent error toasts, recovery copy & Sentence case polish", () => {
  it("renders error toasts with role=alert and an accessible dismiss button, while info toasts stay auto-dismissing", () => {
    const errorHtml = renderAppShell({
      toastMessage: "Could not save deal details. Check your connection and try again.",
      toastTone: "error",
      onDismissToast: () => {},
    });

    expect(errorHtml).toContain('role="alert"');
    expect(errorHtml).toContain('aria-live="assertive"');
    expect(errorHtml).toContain('data-toast-tone="error"');
    expect(errorHtml).toContain('aria-label="Dismiss error notification"');

    const infoHtml = renderAppShell({
      toastMessage: "Settings saved",
      toastTone: "info",
    });

    expect(infoHtml).toContain('role="status"');
    expect(infoHtml).toContain('aria-live="polite"');
    expect(infoHtml).toContain('data-toast-tone="info"');
    expect(infoHtml).not.toContain("Dismiss error notification");
  });

  it("uses device-agnostic 'select Retry' copy and Sentence case link on the Public Proof error page", () => {
    const html = renderToStaticMarkup(
      createElement(
        ThemeProvider,
        null,
        createElement(PublicProofError, {
          error: new Error("Network timeout"),
          reset: () => {},
        })
      )
    );

    expect(html).toContain("select Retry");
    expect(html).not.toContain("tap Retry");
    expect(html).toContain(">Return home</a>");
  });

  it("omits exclamation marks from the pullback warning banner", () => {
    const html = renderToStaticMarkup(
      createElement(UsernameHistoryBanner, {
        username: "val_old01",
        history: {
          status: "prior_refunded",
          dealId: "deal-008",
          dealCode: "FV-008",
          refundNote: "Prior owner pulled back",
        },
      })
    );

    expect(html).toContain("Pullback warning: previously refunded on FV-008.");
    expect(html).not.toContain("!");
  });

  it("renders Sentence case buttons in AppShell, SettingsView, and DealDetailView", () => {
    const shellHtml = renderAppShell();
    expect(shellHtml).toContain(">Add deal</span>");
    expect(shellHtml).toContain(">Reset demo</span>");

    const snapshot = createDemoSeedSnapshot(new Date("2026-12-08T00:00:00Z"));
    const settingsHtml = renderToStaticMarkup(
      createElement(SettingsView, {
        mode: "demo",
        snapshot,
        storageUsedBytes: 1024,
        onSaveSettings: async () => {},
        onNotify: () => {},
        onResetDemo: async () => {},
        onSignOut: async () => {},
      })
    );
    expect(settingsHtml).toContain(">Save settings</span>");
    expect(settingsHtml).toContain(">Reset demo</span>");
    expect(settingsHtml).toContain(">Exit demo</a>");
    expect(settingsHtml).toContain(">Sign out</span>");

    const deal = snapshot.deals[0];
    const detailHtml = renderToStaticMarkup(
      createElement(DealDetailView, {
        mode: "demo",
        deal,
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
    expect(detailHtml).toContain(">FB post</span>");
    expect(detailHtml).toContain(">ZIP pack</span>");
    expect(detailHtml).toContain(">24h link</span>");
    expect(detailHtml).toContain(">MM text</span>");
    expect(detailHtml).toContain(">Mark sold</button>");
    expect(detailHtml).toContain(">Record trade</span>");
    expect(detailHtml).toContain(">Mark refunded</span>");
    expect(detailHtml).toContain(">Delete deal</button>");
  });
});
