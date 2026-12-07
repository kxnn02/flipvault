import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";
import { MaskedUsernameButton } from "@/components/demo/MaskedUsernameButton";
import { AppShell } from "@/components/shell/AppShell";
import { ThemeProvider } from "@/components/theme/ThemeProvider";

globalThis.React = React;

describe("Ticket #02: Accessible username reveal, PWA manifest & AppShell landmarks", () => {
  it("exposes visible masked/revealed username first with sr-only toggle context instead of overriding aria-label", () => {
    const maskedHtml = renderToStaticMarkup(
      createElement(MaskedUsernameButton, {
        dealCode: "FV-012",
        loginUsername: "val_kuro92",
        maskedUsername: "va••••92",
        isRevealed: false,
        onToggle: () => {},
      })
    );

    expect(maskedHtml).not.toContain("aria-label=");
    expect(maskedHtml).toContain('aria-pressed="false"');
    expect(maskedHtml).toMatch(
      /<span>va••••92<\/span><span class="sr-only"> Reveal username for FV-012<\/span>/
    );

    const revealedHtml = renderToStaticMarkup(
      createElement(MaskedUsernameButton, {
        dealCode: "FV-012",
        loginUsername: "val_kuro92",
        maskedUsername: "va••••92",
        isRevealed: true,
        onToggle: () => {},
      })
    );

    expect(revealedHtml).not.toContain("aria-label=");
    expect(revealedHtml).toContain('aria-pressed="true"');
    expect(revealedHtml).toMatch(
      /<span>val_kuro92<\/span><span class="sr-only"> Hide username for FV-012<\/span>/
    );
  });

  it("omits portrait orientation lock from the PWA web manifest (WCAG 1.3.4)", () => {
    const result = manifest();
    expect(result.orientation).toBeUndefined();
  });

  it("renders a Skip to content link before the desktop sidebar and avoids 100vw on the toast container", () => {
    const shellProps: React.ComponentProps<typeof AppShell> = {
      activeTab: "stock",
      onSelectTab: () => {},
      activeStockCount: 3,
      onQuickAddClick: () => {},
      toastMessage: "Copied FB caption",
      modeLabel: "Demo Mode",
      storageLabel: "Local Proof Cache",
      storageValue: "1.2 MB / 50 MB",
      storageCaption: "Demo sandbox",
      storagePercent: 10,
      children: createElement("div", null, "Workspace body"),
    };
    const themeProps: React.ComponentProps<typeof ThemeProvider> = {
      children: createElement(AppShell, shellProps),
    };
    const html = renderToStaticMarkup(createElement(ThemeProvider, themeProps));

    const skipIdx = html.indexOf('href="#workspace-main"');
    const sidebarIdx = html.indexOf('data-testid="desktop-sidebar"');
    expect(skipIdx).toBeGreaterThan(-1);
    expect(sidebarIdx).toBeGreaterThan(skipIdx);
    expect(html).toContain(">Skip to content</a>");
    expect(html).toContain('id="workspace-main"');
    expect(html).not.toContain("100vw");
  });
});
