import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import PublicProofPage from "@/app/p/[token]/page";
import { AppShell } from "@/components/shell/AppShell";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { ThemeToggleButton } from "@/components/theme/ThemeToggleButton";
import { DealDetailView } from "@/components/workspace/DealDetailView";
import { MarkSoldSheet } from "@/components/workspace/MarkSoldSheet";
import { QuickAddSheet } from "@/components/workspace/QuickAddSheet";
import { SettingsView } from "@/components/workspace/SettingsView";
import { buildWorkspacePageTitle } from "@/lib/domain/format";
import {
  validateDealDetailsForm,
  validateMarkSoldPrice,
  validateQuickAddForm,
} from "@/lib/domain/form-validation";
import { createDemoSeedSnapshot } from "@/lib/domain/seed";

globalThis.React = React;

describe("Active Backlog #04: Route titles, dual live regions, form validation, theme toggle & headings", () => {
  it("formats workspace document titles for every tab and active deal code", () => {
    expect(buildWorkspacePageTitle("overview")).toBe("Overview — FlipVault");
    expect(buildWorkspacePageTitle("stock")).toBe("In Stock — FlipVault");
    expect(buildWorkspacePageTitle("history")).toBe("History — FlipVault");
    expect(buildWorkspacePageTitle("settings")).toBe("Settings — FlipVault");
    expect(buildWorkspacePageTitle("stock", "FV-012")).toBe(
      "FV-012 — FlipVault"
    );
    expect(buildWorkspacePageTitle("history", "FV-004")).toBe(
      "FV-004 — FlipVault"
    );
  });

  it("mounts both polite status and assertive alert live regions permanently in AppShell", () => {
    const renderShell = (
      toastMessage: string | null,
      toastTone: "info" | "error" = "info"
    ) => {
      const shellProps = {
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
      } as Omit<React.ComponentProps<typeof AppShell>, "children">;

      return renderToStaticMarkup(
        createElement(
          ThemeProvider,
          null,
          createElement(
            AppShell,
            shellProps as React.ComponentProps<typeof AppShell>,
            createElement("div", null, "Body")
          )
        )
      );
    };

    const emptyHtml = renderShell(null, "info");
    expect(emptyHtml).toContain('role="status"');
    expect(emptyHtml).toContain('aria-live="polite"');
    expect(emptyHtml).toContain('role="alert"');
    expect(emptyHtml).toContain('aria-live="assertive"');
    expect(emptyHtml).not.toContain('data-testid="workspace-toast"');

    const infoHtml = renderShell("Settings saved", "info");
    expect(infoHtml).toContain('role="status"');
    expect(infoHtml).toContain('role="alert"');
    expect(infoHtml).toMatch(
      /<div[^>]*role="status"[^>]*aria-live="polite"[^>]*>[\s\S]*data-toast-tone="info"[\s\S]*Settings saved/
    );
    expect(infoHtml).toMatch(
      /<div[^>]*role="alert"[^>]*aria-live="assertive"[^>]*><\/div>/
    );

    const errorHtml = renderShell("Save failed", "error");
    expect(errorHtml).toContain('role="status"');
    expect(errorHtml).toContain('role="alert"');
    expect(errorHtml).toMatch(
      /<div[^>]*role="status"[^>]*aria-live="polite"[^>]*><\/div>/
    );
    expect(errorHtml).toMatch(
      /<div[^>]*role="alert"[^>]*aria-live="assertive"[^>]*>[\s\S]*data-toast-tone="error"[\s\S]*Save failed/
    );
  });

  it("renders semantic <h2> headings for all major sections in Settings and Public Proof", async () => {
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

    expect(settingsHtml).toContain("<h1");
    expect(settingsHtml).toMatch(/<h2[^>]*>Fees, Capital &amp; Aging Thresholds<\/h2>/);
    expect(settingsHtml).toMatch(/<h2[^>]*>Proof Storage Meter<\/h2>/);
    expect(settingsHtml).toMatch(/<h2[^>]*>Data Portability &amp; Backups<\/h2>/);
    expect(settingsHtml).toMatch(/<h2[^>]*>Demo Sandbox<\/h2>/);
    expect(settingsHtml).toMatch(/<h2[^>]*>Owner Session<\/h2>/);

    const proofEl = await PublicProofPage({
      params: Promise.resolve({ token: "demo-fv-012" }),
    });
    const proofHtml = renderToStaticMarkup(
      createElement(ThemeProvider, null, proofEl)
    );

    expect(proofHtml).toContain("<h1");
    expect(proofHtml).toMatch(/<h2[^>]*>Owner Chain \(1st Owner → Current\)<\/h2>/);
    expect(proofHtml).toMatch(/<h2[^>]*>Attached HD Proof Files<\/h2>/);
  });

  it("keeps ThemeToggleButton accessible name consistent without contradicting aria-pressed", () => {
    const fullHtml = renderToStaticMarkup(
      createElement(ThemeProvider, null, createElement(ThemeToggleButton))
    );
    const compactHtml = renderToStaticMarkup(
      createElement(
        ThemeProvider,
        null,
        createElement(ThemeToggleButton, { compact: true })
      )
    );

    for (const html of [fullHtml, compactHtml]) {
      expect(html).toContain('aria-label="Switch to dark mode"');
      expect(html).not.toContain("aria-pressed");
    }
  });

  it("validates Quick Add, Mark Sold, and Deal Detail forms with deterministic first-invalid targeting and clean SSR markup", () => {
    expect(
      validateQuickAddForm({
        loginUsername: "   ",
        buyPrice: "1000",
        isDuplicateActive: false,
      })
    ).toEqual({
      field: "username",
      error: "Riot login username is required.",
    });

    expect(
      validateQuickAddForm({
        loginUsername: "val_kuro92",
        buyPrice: "1000",
        isDuplicateActive: true,
        duplicateDealCode: "FV-012",
      })
    ).toEqual({
      field: "username",
      error: "Already in stock as FV-012. Close it before re-adding.",
    });

    expect(
      validateQuickAddForm({
        loginUsername: "val_new99",
        buyPrice: "0",
        isDuplicateActive: false,
      })
    ).toEqual({
      field: "buyPrice",
      error: "Buy price is required and must be greater than ₱0.",
    });

    expect(validateMarkSoldPrice("")).toBe(
      "Actual sell price is required. Enter 0 explicitly if intentionally sold for ₱0."
    );
    expect(validateMarkSoldPrice("0")).toBeNull();

    const multiError = validateDealDetailsForm({
      loginUsername: "   ",
      boundEmail: "not-an-email",
      driveBackupUrl: "http://drive.google.com/folder",
    });
    expect(multiError.firstInvalid).toBe("boundEmail");
    expect(multiError.errors.boundEmail).toBe(
      "Enter a valid holding email address."
    );
    expect(multiError.errors.driveBackupUrl).toContain("https://");
    expect(multiError.errors.loginUsername).toBe(
      "Riot login username cannot be empty."
    );

    const driveFirstError = validateDealDetailsForm({
      loginUsername: "   ",
      boundEmail: "ken@example.com",
      driveBackupUrl: "ftp://example.com",
    });
    expect(driveFirstError.firstInvalid).toBe("driveBackupUrl");

    const usernameOnlyError = validateDealDetailsForm({
      loginUsername: "",
      boundEmail: "",
      driveBackupUrl: "https://drive.google.com/drive/folders/abc",
    });
    expect(usernameOnlyError.firstInvalid).toBe("loginUsername");

    const snapshot = createDemoSeedSnapshot(new Date("2026-12-08T00:00:00Z"));
    const qaHtml = renderToStaticMarkup(
      createElement(QuickAddSheet, {
        open: true,
        onClose: () => {},
        deals: snapshot.deals,
        settings: snapshot.settings,
        onSubmit: async () => {},
      })
    );
    expect(qaHtml).toContain('id="fv-quick-add-form"');
    expect(qaHtml).toContain('noValidate=""');
    expect(qaHtml).toContain('id="qa-buy-price"');

    const msHtml = renderToStaticMarkup(
      createElement(MarkSoldSheet, {
        deal: snapshot.deals[0],
        settings: snapshot.settings,
        onClose: () => {},
        onSubmit: async () => {},
      })
    );
    expect(msHtml).toContain('id="fv-mark-sold-form"');
    expect(msHtml).toContain('id="ms-actual-price"');

    const ddHtml = renderToStaticMarkup(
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
    expect(ddHtml).toContain(`data-testid="deal-detail-${snapshot.deals[0].dealCode}"`);
  });
});
