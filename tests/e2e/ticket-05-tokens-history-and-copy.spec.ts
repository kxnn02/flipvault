import { expect, test, type Locator } from "@playwright/test";

function parseRgb(rgbString: string): [number, number, number] {
  const match = rgbString.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!match) {
    throw new Error(`Expected rgb/rgba color, got "${rgbString}"`);
  }
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const [rl, gl, bl] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rl + 0.7152 * gl + 0.0722 * bl;
}

function rgbContrastRatio(rgbA: string, rgbB: string): number {
  const lumA = relativeLuminance(parseRgb(rgbA));
  const lumB = relativeLuminance(parseRgb(rgbB));
  return (Math.max(lumA, lumB) + 0.05) / (Math.min(lumA, lumB) + 0.05);
}

async function expectAaContrast(locator: Locator, label: string) {
  const { color, backgroundColor } = await locator.evaluate((el) => {
    const style = window.getComputedStyle(el);
    return {
      color: style.color,
      backgroundColor: style.backgroundColor,
    };
  });
  expect(
    rgbContrastRatio(color, backgroundColor),
    `${label} (${color} on ${backgroundColor})`
  ).toBeGreaterThanOrEqual(4.5);
}

test.describe("Active Backlog #05: Semantic foreground tokens, empty History, and recovery copy", () => {
  test("verifies destructive button and toast legibility in Light and Dark themes", async ({
    page,
    context,
  }, testInfo) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const isMobile = testInfo.project.name.includes("mobile");
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.goto("/demo");
    await expect(page.getByRole("heading", { name: "In Stock" })).toBeVisible();

    const navScope = isMobile
      ? page.getByTestId("mobile-dock")
      : page.getByTestId("desktop-sidebar");

    const checkThemeTokensAndLegibility = async (theme: "light" | "dark") => {
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);

      // 1. Info toast uses --fv-inverse-fg on --fv-fg with >= 4.5:1 contrast
      await page
        .getByTestId("deal-card-FV-012")
        .getByRole("button", { name: "Copy FB" })
        .click();
      const infoToast = page.getByTestId("workspace-toast");
      await expect(infoToast).toBeVisible();
      await expect(infoToast).toHaveAttribute("data-toast-tone", "info");
      await expectAaContrast(infoToast, `${theme} info toast`);

      // 2. Open Deal Detail -> error toast uses --fv-danger-fg on --fv-red
      await page
        .getByTestId("deal-card-FV-012")
        .getByRole("button", { name: "Open FV-012" })
        .click();
      const detail = page.getByTestId("deal-detail-FV-012");
      await expect(detail).toBeVisible();

      await detail.getByRole("button", { name: /Proof Pack Vault/i }).click();
      await detail.locator('input[type="file"]').setInputFiles({
        name: "bad.txt",
        mimeType: "text/plain",
        buffer: Buffer.from("invalid"),
      });

      const errorToast = page.getByTestId("workspace-toast");
      await expect(errorToast).toBeVisible();
      await expect(errorToast).toHaveAttribute("data-toast-tone", "error");
      await expectAaContrast(errorToast, `${theme} error toast`);
      await errorToast
        .getByRole("button", { name: "Dismiss error notification" })
        .click();

      // 3. Destructive confirmation button in Deal Detail uses --fv-danger-fg on --fv-red
      await detail.getByRole("button", { name: "Delete deal", exact: true }).click();
      const confirmDeleteBtn = detail.getByRole("button", {
        name: "Confirm delete",
        exact: true,
      });
      await expect(confirmDeleteBtn).toBeVisible();
      await expectAaContrast(confirmDeleteBtn, `${theme} confirm delete`);
      await detail.getByRole("button", { name: "Cancel", exact: true }).click();

      // 4. Mark Refunded confirmation button uses --fv-danger-fg on --fv-red
      await detail.getByRole("button", { name: "Mark refunded", exact: true }).click();
      const refundSheet = page.getByTestId("mark-refunded-sheet");
      await expect(refundSheet).toBeVisible();
      const confirmRefundBtn = refundSheet.getByRole("button", {
        name: "Confirm refund",
        exact: true,
      });
      await expectAaContrast(confirmRefundBtn, `${theme} confirm refund`);
      await refundSheet.getByRole("button", { name: /Close/i }).click();

      await detail.getByRole("button", { name: "Back", exact: true }).click();
      await expect(page.getByRole("heading", { name: "In Stock" })).toBeVisible();
    };

    await checkThemeTokensAndLegibility("light");

    // Switch to Dark Mode in Settings and re-verify
    await navScope.getByRole("button", { name: "Settings" }).click();
    await page.getByRole("button", { name: /Switch to dark mode/i }).click();
    await navScope
      .getByRole("button", { name: isMobile ? /^Stock$/ : /^In Stock\b/ })
      .click();

    await checkThemeTokensAndLegibility("dark");

    expect(consoleErrors).toEqual([]);
  });

  test("renders true-empty History without Reset filters when zero closed deals exist, while keeping filtered-empty Reset filters", async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name.includes("mobile");
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.goto("/demo");
    const navScope = isMobile
      ? page.getByTestId("mobile-dock")
      : page.getByTestId("desktop-sidebar");

    await navScope.getByRole("button", { name: "History" }).click();
    await expect(page.getByRole("heading", { name: "History" })).toBeVisible();

    // Filtered-empty state when closed deals exist
    const searchInput = page.getByLabel("Search history");
    await searchInput.fill("no-matching-closed-deal-xyz");
    await expect(page.getByTestId("history-filter-empty")).toBeVisible();
    const resetBtn = page.getByRole("button", { name: "Reset filters" });
    await expect(resetBtn).toBeVisible();
    await resetBtn.click();
    await expect(page.getByTestId("history-list")).toBeVisible();

    // Delete every closed deal through the real UI
    while ((await page.locator('[data-testid^="history-row-"]').count()) > 0) {
      await page.locator('[data-testid^="history-row-"]').first().click();
      await page.getByRole("button", { name: "Delete deal", exact: true }).click();
      await page.getByRole("button", { name: "Confirm delete", exact: true }).click();
      await expect(page.getByRole("heading", { name: "History" })).toBeVisible();
    }

    // True-empty state omits Reset filters and explains what appears here
    const emptyState = page.getByTestId("history-empty-state");
    await expect(emptyState).toBeVisible();
    await expect(emptyState).toContainText(
      /Sold, traded, and refunded deals will appear here/i
    );
    await expect(page.getByRole("button", { name: "Reset filters" })).toHaveCount(
      0
    );
    await expect(page.getByTestId("history-filter-empty")).toHaveCount(0);

    expect(consoleErrors).toEqual([]);
  });

  test("shows duplicate-username recovery steps in Quick Add & Record Trade and consistent FB caption toast casing", async ({
    page,
    context,
  }, testInfo) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const isMobile = testInfo.project.name.includes("mobile");
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.goto("/demo");
    await expect(page.getByRole("heading", { name: "In Stock" })).toBeVisible();

    // 1. Consistent FB caption toast casing across In Stock Cards, Compact, and Deal Detail
    await page
      .getByTestId("deal-card-FV-012")
      .getByRole("button", { name: "Copy FB" })
      .click();
    await expect(page.getByTestId("workspace-toast")).toHaveText(
      "Copied FB caption for FV-012"
    );

    await page.getByRole("button", { name: "Compact", exact: true }).click();
    await page
      .getByTestId("deal-compact-FV-012")
      .getByRole("button", { name: "Copy FB for FV-012" })
      .click();
    await expect(page.getByTestId("workspace-toast")).toHaveText(
      "Copied FB caption for FV-012"
    );

    await page.getByRole("button", { name: "Cards", exact: true }).click();
    await page
      .getByTestId("deal-card-FV-012")
      .getByRole("button", { name: "Open FV-012" })
      .click();
    const detail = page.getByTestId("deal-detail-FV-012");
    await detail.getByRole("button", { name: "FB post", exact: true }).click();
    await expect(page.getByTestId("workspace-toast")).toHaveText(
      "Copied FB caption for FV-012"
    );

    // 2. Record Trade duplicate-username banner & submit alert both include recovery steps
    await detail.getByRole("button", { name: "Record trade", exact: true }).click();
    const rtSheet = page.getByTestId("record-trade-sheet");
    await expect(rtSheet).toBeVisible();

    await rtSheet.locator("#rt-incoming-username").fill("zenith_op07");
    await expect(rtSheet.getByTestId("quick-add-duplicate-error")).toContainText(
      /Close the active deal first or enter a different Riot username\./i
    );

    await rtSheet.getByRole("button", { name: "Confirm trade", exact: true }).click();
    await expect(
      rtSheet.getByRole("alert").filter({
        hasText:
          /^zenith_op07 is already in stock as FV-013\. Close the active deal first or enter a different Riot username\.$/i,
      })
    ).toBeVisible();

    // Confirm zero horizontal overflow on mobile
    if (isMobile) {
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth
      );
      expect(overflow).toBe(false);
    }

    expect(consoleErrors).toEqual([]);
  });
});
