import { expect, test } from "@playwright/test";

test.describe("Ticket #02: Accessible username reveal, 320px reflow, shortcuts & landmarks", () => {
  test("exposes masked and revealed usernames in the button accessible name and preserves privacy", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.goto("/demo");
    const card012 = page.getByTestId("deal-card-FV-012");
    await expect(card012).toBeVisible();

    const maskedBtn = card012.getByRole("button", {
      name: /^va••••92\s+Reveal username for FV-012$/i,
    });
    await expect(maskedBtn).toBeVisible();
    await expect(maskedBtn).toHaveAttribute("aria-pressed", "false");

    await maskedBtn.click();

    const revealedBtn = card012.getByRole("button", {
      name: /^val_kuro92\s+Hide username for FV-012$/i,
    });
    await expect(revealedBtn).toBeVisible();
    await expect(revealedBtn).toHaveAttribute("aria-pressed", "true");

    await expect(card012).toMatchAriaSnapshot(`
      - button "val_kuro92 Hide username for FV-012" [pressed]
    `);

    expect(consoleErrors).toEqual([]);
  });

  test("fits mobile dock and Compact rows cleanly at 320px width with zero horizontal overflow", async ({
    page,
  }, testInfo) => {
    test.skip(!testInfo.project.name.includes("mobile"), "Mobile reflow check");

    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/demo");
    await expect(page.getByRole("heading", { name: "In Stock" })).toBeVisible();

    // Zero document overflow in Cards view at 320px
    const cardsOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
    );
    expect(cardsOverflow).toBe(true);

    // All 5 mobile dock controls fit inside [0, 320] with >= 44x44 tap targets
    const dockButtons = page.getByTestId("mobile-dock").locator("button");
    await expect(dockButtons).toHaveCount(5);
    for (let i = 0; i < 5; i += 1) {
      const box = await dockButtons.nth(i).boundingBox();
      expect(box, `dock button ${i} bounding box`).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(320.5);
      expect(box!.width).toBeGreaterThanOrEqual(44);
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }

    // Switch to Compact view and verify unclipped title/cost + zero horizontal overflow
    await page.getByRole("button", { name: "Compact" }).click();
    const compact012 = page.getByTestId("deal-compact-FV-012");
    await expect(compact012).toBeVisible();

    const compactOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
    );
    expect(compactOverflow).toBe(true);

    const openBtnBox = await compact012
      .getByRole("button", { name: "Open FV-012" })
      .boundingBox();
    expect(openBtnBox).not.toBeNull();
    expect(openBtnBox!.width).toBeGreaterThanOrEqual(220);

    const compactBox = await compact012.boundingBox();
    expect(compactBox).not.toBeNull();
    expect(compactBox!.x + compactBox!.width).toBeLessThanOrEqual(320.5);

    expect(consoleErrors).toEqual([]);
  });

  test("provides desktop Skip to content link, modifier-gated shortcuts, and Public Proof landmarks/icons", async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name.includes("mobile");
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    if (!isMobile) {
      await page.goto("/demo");
      await expect(page.getByRole("heading", { name: "In Stock" })).toBeVisible();

      // First Tab focuses Skip to content link before desktop sidebar
      await page.keyboard.press("Tab");
      const skipLink = page.getByRole("link", { name: "Skip to content" });
      await expect(skipLink).toBeFocused();
      await expect(skipLink).toBeVisible();
      await page.keyboard.press("Enter");
      await expect(page.locator("#workspace-main")).toBeFocused();

      // Bare single-character keys do not fire shortcuts (WCAG 2.1.4)
      await page.keyboard.press("n");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await page.keyboard.press("/");
      await expect(
        page.getByRole("searchbox", { name: "Search active stock" })
      ).not.toBeFocused();

      // Modifier shortcuts work
      await page.keyboard.press("Alt+/");
      await expect(
        page.getByRole("searchbox", { name: "Search active stock" })
      ).toBeFocused();
      await page.getByRole("searchbox", { name: "Search active stock" }).blur();

      await page.keyboard.press("Alt+n");
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
    }

    // Public Proof active & expired pages have <main> and aria-hidden on decorative icons
    await page.goto("/p/demo-fv-012");
    await expect(page.locator("main")).toBeVisible();
    const activeSvgs = await page
      .locator("main svg")
      .evaluateAll((els) => els.map((el) => el.getAttribute("aria-hidden")));
    expect(activeSvgs.length).toBeGreaterThan(0);
    for (const val of activeSvgs) {
      expect(val).toBe("true");
    }

    await page.goto("/p/demo-expired");
    await expect(page.locator("main")).toBeVisible();
    const expiredSvgs = await page
      .locator("main svg")
      .evaluateAll((els) => els.map((el) => el.getAttribute("aria-hidden")));
    expect(expiredSvgs.length).toBeGreaterThan(0);
    for (const val of expiredSvgs) {
      expect(val).toBe("true");
    }

    expect(consoleErrors).toEqual([]);
  });
});
