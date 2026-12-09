import { expect, test } from "@playwright/test";

const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7+X3cAAAAASUVORK5CYII=",
  "base64"
);

test.describe("Ticket #06: Sheet presence exits, instant stock switching, composited progress & button polish", () => {
  test("animates sheet exits across all four sheets, hands off swipe-to-dismiss cleanly, switches In Stock instantly, and uses composited Overview progress & button fv-press", async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name.includes("mobile");
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.goto("/demo");
    await expect(page.getByTestId("deal-card-FV-012")).toBeVisible();

    const navScope = isMobile
      ? page.getByTestId("mobile-dock")
      : page.getByTestId("desktop-sidebar");
    const addBtn = isMobile
      ? navScope.getByRole("button", { name: "Add new deal" })
      : navScope.getByRole("button", { name: "Add Deal" });

    // ------------------------------------------------------------------
    // 1. Instant In Stock Cards <-> Compact switching (no mount springs)
    // ------------------------------------------------------------------
    await page.getByRole("button", { name: "Compact" }).click();
    const compactStyle = await page.getByTestId("stock-compact-list").evaluate((el) => {
      const s = window.getComputedStyle(el);
      return { opacity: s.opacity, transform: s.transform };
    });
    expect(compactStyle.opacity).toBe("1");
    expect(compactStyle.transform).toBe("none");

    await page.getByRole("button", { name: "Cards" }).click();
    const cardsStyle = await page.getByTestId("stock-cards-grid").evaluate((el) => {
      const s = window.getComputedStyle(el);
      return { opacity: s.opacity, transform: s.transform };
    });
    expect(cardsStyle.opacity).toBe("1");
    expect(cardsStyle.transform).toBe("none");

    // ------------------------------------------------------------------
    // 2. Overview composited scaleX budget progress & ease-out transitions
    // ------------------------------------------------------------------
    await navScope.getByRole("button", { name: "Overview" }).click();
    const progressBar = page.getByRole("progressbar", {
      name: "Budget cap utilization",
    });
    await expect(progressBar).toHaveAttribute("aria-valuemin", "0");
    await expect(progressBar).toHaveAttribute("aria-valuemax", "100");
    await expect(progressBar).toHaveAttribute("aria-valuenow", /^\d+$/);

    const fillMetrics = await page.getByTestId("overview-budget-fill").evaluate((el) => {
      const s = window.getComputedStyle(el);
      return {
        transitionProperty: s.transitionProperty,
        transitionTimingFunction: s.transitionTimingFunction,
        transform: s.transform,
        transformOrigin: s.transformOrigin,
      };
    });
    expect(fillMetrics.transitionProperty).toContain("transform");
    expect(fillMetrics.transitionProperty).not.toContain("width");
    expect(fillMetrics.transitionTimingFunction).toContain("cubic-bezier(0, 0, 0.2, 1)");
    expect(fillMetrics.transform).toMatch(/^matrix\(/);
    expect(fillMetrics.transformOrigin.startsWith("0px")).toBe(true);

    // Return to In Stock: renders immediately without mount spring
    await navScope
      .getByRole("button", { name: isMobile ? "Stock" : "In Stock" })
      .click();
    const backToStockStyle = await page.getByTestId("stock-cards-grid").evaluate((el) => {
      const s = window.getComputedStyle(el);
      return { opacity: s.opacity, transform: s.transform };
    });
    expect(backToStockStyle.opacity).toBe("1");
    expect(backToStockStyle.transform).toBe("none");

    // ------------------------------------------------------------------
    // 3. Clear search & Deal Detail action buttons use fv-press + ease-out
    // ------------------------------------------------------------------
    const searchInput = page.getByRole("searchbox", { name: "Search active stock" });
    await searchInput.fill("FV-012");
    const clearSearchBtn = page.getByRole("button", { name: "Clear search" });
    await expect(clearSearchBtn).toHaveClass(/fv-press/);
    const clearTiming = await clearSearchBtn.evaluate(
      (el) => window.getComputedStyle(el).transitionTimingFunction
    );
    expect(clearTiming).toBe("ease-out, ease-out, ease-out");
    await clearSearchBtn.click();

    // ------------------------------------------------------------------
    // 4. Quick Add presence exit (button close, dirty Escape guard, focus/inert)
    // ------------------------------------------------------------------
    await addBtn.click();
    const qaSheet = page.getByTestId("quick-add-sheet");
    const qaPanel = qaSheet.getByTestId("sheet-panel");
    const qaBackdrop = qaSheet.getByTestId("sheet-backdrop");
    await expect(qaSheet).toBeVisible();
    await expect
      .poll(async () =>
        qaPanel.evaluate((el) => window.getComputedStyle(el).opacity)
      )
      .toBe("1");
    await expect
      .poll(async () =>
        qaBackdrop.evaluate((el) => window.getComputedStyle(el).opacity)
      )
      .toBe("1");

    const openPanelBox = await qaPanel.boundingBox();
    expect(openPanelBox).not.toBeNull();

    // Close via button: observe active exit transition before unmount
    await qaSheet.getByRole("button", { name: "Close Quick Add Deal" }).click();
    await page.waitForTimeout(30);
    await expect(qaSheet).toHaveCount(1);
    const exitState = await qaSheet.evaluate((el) => {
      const panel = el.querySelector('[data-testid="sheet-panel"]') as HTMLElement | null;
      const backdrop = el.querySelector('[data-testid="sheet-backdrop"]') as HTMLElement | null;
      return {
        ariaHidden: el.getAttribute("aria-hidden"),
        role: el.getAttribute("role"),
        panelOpacity: panel ? parseFloat(window.getComputedStyle(panel).opacity) : null,
        panelY: panel ? panel.getBoundingClientRect().y : null,
        panelTransform: panel ? window.getComputedStyle(panel).transform : null,
        backdropOpacity: backdrop ? parseFloat(window.getComputedStyle(backdrop).opacity) : null,
      };
    });
    expect(exitState.ariaHidden).toBe("true");
    expect(exitState.role).toBeNull();
    expect(exitState.backdropOpacity).toBeLessThan(1);
    expect(exitState.panelOpacity).toBeLessThan(1);
    if (isMobile) {
      expect(exitState.panelY!).toBeGreaterThan(openPanelBox!.y);
    } else {
      expect(exitState.panelTransform).toMatch(/^matrix\(/);
    }
    await expect(qaSheet).toHaveCount(0);
    expect(
      await page.getByTestId("workspace-shell").evaluate((el) => (el as HTMLElement).inert)
    ).toBe(false);
    expect(await addBtn.evaluate((el) => document.activeElement === el)).toBe(true);

    // Dirty Escape discard guard remains intact
    await addBtn.click();
    await expect(qaSheet).toBeVisible();
    await qaSheet.locator("#qa-username").fill("dirty_motion_check");
    await page.keyboard.press("Escape");
    await expect(qaSheet.getByTestId("sheet-discard-guard")).toBeVisible();
    await qaSheet.getByRole("button", { name: "Discard" }).click();
    await expect(qaSheet).toHaveCount(0);

    // ------------------------------------------------------------------
    // 5. Swipe-to-dismiss handoff without flashing back to y = 0 (mobile)
    // ------------------------------------------------------------------
    if (isMobile) {
      await addBtn.click();
      await expect(qaSheet).toBeVisible();
      await expect
        .poll(async () =>
          qaPanel.evaluate((el) => window.getComputedStyle(el).transform)
        )
        .toBe("none");

      const restBox = await qaPanel.boundingBox();
      const handleBox = await qaSheet.getByTestId("sheet-drag-handle").boundingBox();
      expect(restBox).not.toBeNull();
      expect(handleBox).not.toBeNull();

      const startX = handleBox!.x + handleBox!.width / 2;
      const startY = handleBox!.y + handleBox!.height / 2;
      await page.mouse.move(startX, startY);
      await page.mouse.down();
      await page.mouse.move(startX, startY + 145, { steps: 6 });

      const draggedBox = await qaPanel.boundingBox();
      expect(draggedBox).not.toBeNull();
      expect(draggedBox!.y).toBeGreaterThan(restBox!.y + 100);

      await page.mouse.up();
      await page.waitForTimeout(30);
      await expect(qaPanel).toHaveCount(1);
      const afterReleaseBox = await qaPanel.boundingBox();
      expect(afterReleaseBox).not.toBeNull();
      // Must continue downward from dragged position rather than snapping back to restBox.y
      expect(afterReleaseBox!.y).toBeGreaterThanOrEqual(draggedBox!.y - 8);
      await expect(qaSheet).toHaveCount(0);
    }

    // ------------------------------------------------------------------
    // 6. Lifecycle sheets (Mark Sold, Record Trade, Mark Refunded) presence exits
    //    & remaining Deal Detail fv-press buttons
    // ------------------------------------------------------------------
    await page.getByRole("button", { name: "Open FV-012" }).click();
    const detail = page.getByTestId("deal-detail-FV-012");
    await expect(detail).toBeVisible();

    for (const entry of [
      { buttonName: "Mark Sold", testId: "mark-sold-sheet" },
      { buttonName: "Record Trade", testId: "record-trade-sheet" },
      { buttonName: "Mark Refunded", testId: "mark-refunded-sheet" },
    ]) {
      const trigger = detail.getByRole("button", { name: entry.buttonName });
      await trigger.click();
      const sheet = page.getByTestId(entry.testId);
      await expect(sheet).toBeVisible();
      await expect
        .poll(async () =>
          sheet
            .getByTestId("sheet-panel")
            .evaluate((el) => window.getComputedStyle(el).opacity)
        )
        .toBe("1");

      await page.keyboard.press("Escape");
      await page.waitForTimeout(30);
      await expect(sheet).toHaveCount(1);
      const midExitOpacity = await sheet
        .getByTestId("sheet-panel")
        .evaluate((el) => parseFloat(window.getComputedStyle(el).opacity));
      expect(midExitOpacity).toBeLessThan(1);
      await expect(sheet).toHaveCount(0);
      expect(await trigger.evaluate((el) => document.activeElement === el)).toBe(true);
    }

    // Verify fv-press on Mark refunded, Remove owner, Delete proof, Delete deal, Confirm delete
    await expect(detail.getByRole("button", { name: "Mark refunded" })).toHaveClass(
      /fv-press/
    );

    await detail.getByRole("button", { name: /Owner Chain/i }).click();
    await expect(detail.getByRole("button", { name: "Remove owner 1" })).toHaveClass(
      /fv-press/
    );

    await detail.getByRole("button", { name: /Proof Pack Vault/i }).click();
    await detail.locator('input[type="file"]').setInputFiles({
      name: "press-check.png",
      mimeType: "image/png",
      buffer: TINY_PNG,
    });
    await expect(
      detail.getByRole("button", { name: "Delete press-check.png" })
    ).toHaveClass(/fv-press/);

    const deleteDealBtn = detail.getByRole("button", { name: "Delete deal" });
    await expect(deleteDealBtn).toHaveClass(/fv-press/);
    await deleteDealBtn.click();
    await expect(detail.getByRole("button", { name: "Confirm delete" })).toHaveClass(
      /fv-press/
    );

    expect(consoleErrors).toEqual([]);
  });

  test("cross-fades sheet panel and backdrop opacity cleanly under prefers-reduced-motion: reduce without travel or scaling", async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name.includes("mobile");
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/demo");
    await expect(page.getByTestId("deal-card-FV-012")).toBeVisible();

    const navScope = isMobile
      ? page.getByTestId("mobile-dock")
      : page.getByTestId("desktop-sidebar");
    const addBtn = isMobile
      ? navScope.getByRole("button", { name: "Add new deal" })
      : navScope.getByRole("button", { name: "Add Deal" });

    await addBtn.click();
    const qaSheet = page.getByTestId("quick-add-sheet");
    const qaPanel = qaSheet.getByTestId("sheet-panel");
    const qaBackdrop = qaSheet.getByTestId("sheet-backdrop");
    await expect(qaSheet).toBeVisible();
    await expect
      .poll(async () =>
        qaPanel.evaluate((el) => window.getComputedStyle(el).opacity)
      )
      .toBe("1");

    // No vertical travel or scaling on open
    expect(
      await qaPanel.evaluate((el) => window.getComputedStyle(el).transform)
    ).toBe("none");

    await qaSheet.getByRole("button", { name: "Close Quick Add Deal" }).click();
    await page.waitForTimeout(30);
    await expect(qaSheet).toHaveCount(1);
    const reducedExit = await qaSheet.evaluate(() => {
      const panel = document.querySelector('[data-testid="sheet-panel"]') as HTMLElement | null;
      const backdrop = document.querySelector('[data-testid="sheet-backdrop"]') as HTMLElement | null;
      return {
        panelOpacity: panel ? parseFloat(window.getComputedStyle(panel).opacity) : null,
        panelTransform: panel ? window.getComputedStyle(panel).transform : null,
        backdropOpacity: backdrop ? parseFloat(window.getComputedStyle(backdrop).opacity) : null,
      };
    });
    expect(reducedExit.panelTransform).toBe("none");
    expect(reducedExit.panelOpacity).toBeGreaterThan(0);
    expect(reducedExit.panelOpacity).toBeLessThan(1);
    expect(reducedExit.backdropOpacity).toBeGreaterThan(0);
    expect(reducedExit.backdropOpacity).toBeLessThan(1);
    await expect(qaSheet).toHaveCount(0);
    expect(consoleErrors).toEqual([]);
  });
});
