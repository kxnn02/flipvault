import { expect, test } from "@playwright/test";

test.describe("Ticket #05: Overview, In Stock & AppShell ergonomics, contrast & keyboard shortcuts", () => {
  test("In Stock Cards/Compact ergonomics, sorting, empty state, Overview polish, AppShell hardening & shortcuts", async ({
    page,
    context,
  }, testInfo) => {
    const isMobile = testInfo.project.name.includes("mobile");
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/demo");

    // 1. Two-step confirmation for Reset Demo
    const header = page.locator("header");
    await header.getByRole("button", { name: "Reset Demo" }).click();
    await expect(
      header.getByRole("button", { name: "Confirm Reset" })
    ).toBeVisible();
    await header.getByRole("button", { name: "Cancel" }).click();
    await expect(
      header.getByRole("button", { name: "Reset Demo" })
    ).toBeVisible();

    // Perform actual two-step reset
    await header.getByRole("button", { name: "Reset Demo" }).click();
    await header.getByRole("button", { name: "Confirm Reset" }).click();
    await expect(page.getByTestId("deal-card-FV-012")).toBeVisible();

    // 2. Cards view: no repeated primary lime Open buttons, plain non-button verification metadata, banner opens deal
    const card012 = page.getByTestId("deal-card-FV-012");
    await expect(card012.locator(".fv-btn-primary")).toHaveCount(0);
    const flags012 = page.getByTestId("deal-flags-FV-012");
    await expect(flags012.locator("button")).toHaveCount(0);
    await expect(flags012.locator(".rounded-full")).toHaveCount(0);

    // Tap card banner/headline to open deal
    await card012.getByRole("button", { name: "Open FV-012" }).click();
    await expect(page.getByTestId("deal-detail-FV-012")).toBeVisible();

    // Upload a skin image on FV-012 so we can verify it renders in Compact view thumbnail
    const detail012 = page.getByTestId("deal-detail-FV-012");
    await detail012.getByRole("button", { name: /Proof Pack Vault/i }).click();
    const tinyPng = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7+X3cAAAAASUVORK5CYII=",
      "base64"
    );
    await detail012.locator('input[type="file"]').setInputFiles({
      name: "compact-thumb.png",
      mimeType: "image/png",
      buffer: tinyPng,
    });
    await expect(detail012).toContainText("compact-thumb.png");

    // Keyboard shortcut Esc exits Deal Detail on desktop (use Back button on mobile)
    if (!isMobile) {
      await page.keyboard.press("Escape");
      await expect(page.getByTestId("deal-detail-FV-012")).toHaveCount(0);
      await expect(page.getByTestId("stock-cards-grid")).toBeVisible();
    } else {
      await detail012.getByRole("button", { name: "Back" }).click();
      await expect(page.getByTestId("stock-cards-grid")).toBeVisible();
    }

    // 3. In Stock sort control reorders deals
    const sortSelect = page.getByRole("combobox", {
      name: "Sort active stock",
    });
    await expect(sortSelect).toBeVisible();
    await sortSelect.selectOption("buy_cost");
    const cardsByCost = await page
      .locator('[data-testid^="deal-card-"]')
      .evaluateAll((els) => els.map((el) => el.getAttribute("data-testid")));
    expect(cardsByCost.length).toBeGreaterThanOrEqual(2);
    await sortSelect.selectOption("oldest");
    const cardsByOldest = await page
      .locator('[data-testid^="deal-card-"]')
      .evaluateAll((els) => els.map((el) => el.getAttribute("data-testid")));
    expect(cardsByOldest[0]).toBe("deal-card-FV-012");

    // 4. Compact view: uploaded skin thumbnail renders + single >= 44px row header tap target
    await page.getByRole("button", { name: "Compact" }).click();
    const compact012 = page.getByTestId("deal-compact-FV-012");
    await expect(compact012).toBeVisible();
    await expect(
      compact012.locator('img[alt="FV-012 skin thumbnail"]')
    ).toBeVisible();
    const compactOpenBtn = compact012.getByRole("button", {
      name: "Open FV-012",
    });
    const compactBox = await compactOpenBtn.boundingBox();
    expect(compactBox).not.toBeNull();
    expect(compactBox!.height).toBeGreaterThanOrEqual(44);

    // Toast wraps within mobile 393px viewport without horizontal clipping
    await compact012.getByRole("button", { name: "Copy FB for FV-012" }).click();
    const toast = page.getByTestId("workspace-toast");
    await expect(toast).toBeVisible();
    const toastBox = await toast.boundingBox();
    expect(toastBox).not.toBeNull();
    const viewportWidth = page.viewportSize()!.width;
    expect(toastBox!.x).toBeGreaterThanOrEqual(0);
    expect(toastBox!.x + toastBox!.width).toBeLessThanOrEqual(viewportWidth);

    // 5. Desktop sidebar storage meter exposes role="progressbar" with aria-valuenow
    const navScope = isMobile
      ? page.getByTestId("mobile-dock")
      : page.getByTestId("desktop-sidebar");
    if (!isMobile) {
      const storageBar = page
        .getByTestId("desktop-sidebar")
        .getByRole("progressbar");
      await expect(storageBar).toBeVisible();
      await expect(storageBar).toHaveAttribute("aria-valuenow", /^\d+$/);
    }

    // 6. Overview: single In Stock CTA (no duplicate "See all"), high-contrast green budget fill, clear non-aging attention badge
    await navScope.getByRole("button", { name: "Overview" }).click();
    await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "View In Stock" })
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "See all" })).toHaveCount(0);

    const budgetFillColor = await page
      .getByTestId("overview-budget-fill")
      .evaluate((el) => {
        const inlineBg = (el as HTMLElement).style.backgroundColor;
        return inlineBg;
      });
    expect(budgetFillColor).toContain("var(--fv-green)");

    // Non-aging attention item (FV-011 missing setup) renders icon + missing-proof aria-label
    const missingBadge = page
      .getByTestId("overview-attention-list")
      .locator('[aria-label*="missing proof"]')
      .first();
    await expect(missingBadge).toBeVisible();
    await expect(missingBadge.locator("svg")).toHaveCount(1);

    // 7. Desktop keyboard shortcuts require Alt modifier (WCAG 2.1.4): bare / and n do not fire; Alt+/ focuses stock search, Alt+N opens Quick-Add
    if (!isMobile) {
      await page.keyboard.press("/");
      await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
      await page.keyboard.press("n");
      await expect(page.getByRole("dialog")).toHaveCount(0);

      await page.keyboard.press("Alt+/");
      const searchInput = page.getByRole("searchbox", {
        name: "Search active stock",
      });
      await expect(searchInput).toBeFocused();

      // Typing "n" inside search input must NOT open Quick-Add
      await searchInput.type("n");
      await expect(searchInput).toHaveValue("n");
      await expect(page.getByRole("dialog")).toHaveCount(0);

      // Clear and blur search input, then press Alt+N to open Quick-Add
      await searchInput.fill("");
      await searchInput.blur();
      await page.keyboard.press("Alt+n");
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
    } else {
      await page.getByRole("button", { name: "View In Stock" }).click();
    }

    // 8. Empty state renders inline + Add Deal CTA
    await page.evaluate(() => {
      const raw = window.localStorage.getItem("flipvault:demo:workspace:v1");
      if (!raw) return;
      const parsed = JSON.parse(raw);
      parsed.deals = parsed.deals.filter(
        (d: { status: string }) => d.status !== "in_stock"
      );
      window.localStorage.setItem(
        "flipvault:demo:workspace:v1",
        JSON.stringify(parsed)
      );
    });
    await page.reload();
    const emptyState = page.getByTestId("stock-empty-state");
    await expect(emptyState).toBeVisible();
    await emptyState.getByRole("button", { name: "Add Deal" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });
});
