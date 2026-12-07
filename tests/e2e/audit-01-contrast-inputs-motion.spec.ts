import { expect, test, type Page } from "@playwright/test";

async function assertVisibleControlsBorderAndSize(
  page: Page,
  expectedBorderColor: string,
  require16px: boolean
) {
  const results = await page.evaluate(() => {
    const controls = Array.from(
      document.querySelectorAll<HTMLElement>(
        'input:not([type="file"]):not([type="checkbox"]):not([type="radio"]), select'
      )
    );
    return controls
      .filter((el) => el.getBoundingClientRect().width > 0)
      .map((el) => {
        const style = window.getComputedStyle(el);
        return {
          tag: el.tagName.toLowerCase(),
          id: el.id || el.getAttribute("aria-label") || "",
          borderTopWidth: style.borderTopWidth,
          borderTopColor: style.borderTopColor,
          fontSize: parseFloat(style.fontSize),
        };
      });
  });

  expect(results.length).toBeGreaterThan(0);
  for (const control of results) {
    expect(control.borderTopWidth, `${control.tag}#${control.id} border width`).toBe("1px");
    expect(control.borderTopColor, `${control.tag}#${control.id} border color`).toBe(
      expectedBorderColor
    );
    if (require16px) {
      expect(control.fontSize, `${control.tag}#${control.id} font size`).toBeGreaterThanOrEqual(
        16
      );
    }
  }
}

test.describe("Ticket #01: Contrast tokens, 16px mobile inputs, hover & motion-safe styling", () => {
  test("verifies filter pill opacity, 1px input borders, 16px mobile inputs, and clean theme switching", async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name.includes("mobile");
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.goto("/demo");
    await expect(page.getByRole("heading", { name: "In Stock" })).toBeVisible();

    // 1. Inactive filter pill counts on In Stock have full opacity (no opacity-80)
    const inactiveStockCountOpacities = await page
      .locator('[aria-label="Filter active stock"] button[aria-pressed="false"] span.fv-tabular')
      .evaluateAll((els) => els.map((el) => window.getComputedStyle(el).opacity));
    expect(inactiveStockCountOpacities.length).toBeGreaterThan(0);
    for (const opacity of inactiveStockCountOpacities) {
      expect(opacity).toBe("1");
    }

    // 2. Light Mode inputs/selects on In Stock have 1px #768291 border and >= 16px on mobile
    await assertVisibleControlsBorderAndSize(page, "rgb(118, 130, 145)", isMobile);

    // 3. Quick Add sheet inputs & selects (including expanded "Edit" section)
    const navScope = isMobile
      ? page.getByTestId("mobile-dock")
      : page.getByTestId("desktop-sidebar");
    if (isMobile) {
      await navScope.getByRole("button", { name: "Add new deal" }).click();
    } else {
      await navScope.getByRole("button", { name: "Add Deal" }).click();
    }
    const quickAdd = page.getByTestId("quick-add-sheet");
    await expect(quickAdd).toBeVisible();
    await quickAdd.getByTestId("quick-add-more-toggle").click();
    await assertVisibleControlsBorderAndSize(page, "rgb(118, 130, 145)", isMobile);
    await quickAdd.getByRole("button", { name: "Close" }).click();
    await expect(quickAdd).toHaveCount(0);

    // 4. History inactive filter pill counts & search input
    await navScope.getByRole("button", { name: "History" }).click();
    await expect(page.getByRole("heading", { name: "History" })).toBeVisible();
    const inactiveHistoryCountOpacities = await page
      .locator('[aria-label="Filter closed deals"] button[aria-pressed="false"] span.fv-tabular')
      .evaluateAll((els) => els.map((el) => window.getComputedStyle(el).opacity));
    expect(inactiveHistoryCountOpacities.length).toBeGreaterThan(0);
    for (const opacity of inactiveHistoryCountOpacities) {
      expect(opacity).toBe("1");
    }
    await assertVisibleControlsBorderAndSize(page, "rgb(118, 130, 145)", isMobile);

    // 5. Settings inputs + Light -> Dark theme swap
    await navScope.getByRole("button", { name: "Settings" }).click();
    await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
    await assertVisibleControlsBorderAndSize(page, "rgb(118, 130, 145)", isMobile);

    await page.getByRole("button", { name: /Switch to dark mode/i }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.locator("html")).not.toHaveAttribute("data-theme-switching", "");
    await assertVisibleControlsBorderAndSize(page, "rgb(110, 123, 143)", isMobile);

    // 6. Narrow 320px mobile viewport keeps >= 16px on inputs and selects
    if (isMobile) {
      await navScope.getByRole("button", { name: /Stock/i }).click();
      await page.setViewportSize({ width: 320, height: 640 });
      await assertVisibleControlsBorderAndSize(page, "rgb(110, 123, 143)", true);
    }

    expect(consoleErrors).toEqual([]);
  });

  test("respects prefers-reduced-motion on Overview budget bar and Quick Add chevron", async ({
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

    const navScope = isMobile
      ? page.getByTestId("mobile-dock")
      : page.getByTestId("desktop-sidebar");
    await navScope.getByRole("button", { name: "Overview" }).click();
    await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();

    const budgetTransition = await page
      .getByTestId("overview-budget-fill")
      .evaluate((el) => window.getComputedStyle(el).transitionDuration);
    expect(budgetTransition).toBe("0s");

    if (isMobile) {
      await navScope.getByRole("button", { name: "Add new deal" }).click();
    } else {
      await navScope.getByRole("button", { name: "Add Deal" }).click();
    }
    const chevronTransition = await page
      .getByTestId("quick-add-more-toggle")
      .locator("svg")
      .evaluate((el) => window.getComputedStyle(el).transitionDuration);
    expect(chevronTransition).toBe("0s");

    expect(consoleErrors).toEqual([]);
  });
});
