import { expect, test } from "@playwright/test";

test.describe("Ticket 03: Interactive 6-month PHT earnings chart & History drill-down", () => {
  test("renders 6-month chart with positive, zero, and negative bars and drills down into History", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/demo?tab=overview");

    const chart = page.getByTestId("overview-earnings-chart");
    await expect(chart).toBeVisible();

    const bars = chart.locator('button[data-testid^="overview-chart-bar-"]');
    await expect(bars).toHaveCount(6);

    const count = await bars.count();
    let hasPositive = false;
    let hasZero = false;
    let positiveBarTestId = "";

    for (let i = 0; i < count; i += 1) {
      const bar = bars.nth(i);
      const box = await bar.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.height).toBeGreaterThanOrEqual(44);

      const ariaLabel = await bar.getAttribute("aria-label");
      expect(ariaLabel).toMatch(/net profit\. View deals in History$/);

      const direction = await bar.getAttribute("data-bar-direction");
      if (direction === "positive") {
        hasPositive = true;
        positiveBarTestId = (await bar.getAttribute("data-testid")) ?? "";
      }
      if (direction === "zero") hasZero = true;
    }

    expect(hasPositive).toBe(true);
    expect(hasZero).toBe(true);

    // Zero horizontal overflow on current viewport
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(0);

    // Tap a positive month bar to drill down into History filtered to that month
    await page.getByTestId(positiveBarTestId).click();

    await expect(page).toHaveTitle("History — FlipVault");
    const monthChip = page.getByTestId("history-month-chip");
    await expect(monthChip).toBeVisible();
    await expect(page.getByTestId("history-rollup-bar")).toBeVisible();

    // One-tap reset back to All Time
    await monthChip.click();
    await expect(monthChip).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "All Time", exact: true })
    ).toHaveAttribute("aria-pressed", "true");

    // Mark FV-012 refunded (₱1,560 loss) so current month becomes net-negative
    await page.goto("/demo?tab=stock&deal=fv-012");
    await page.getByRole("button", { name: "Mark Refunded" }).click();
    await page.getByRole("button", { name: /Confirm refund/i }).click();
    await expect(page.getByTestId("mark-refunded-sheet")).toBeHidden();

    // Return to Overview and verify negative bar renders & drills down
    await page.goto("/demo?tab=overview");
    const negativeBar = page
      .getByTestId("overview-earnings-chart")
      .locator('button[data-bar-direction="negative"]')
      .first();
    await expect(negativeBar).toBeVisible();

    // Keyboard activation (Enter) on the negative bar drills down into History
    await negativeBar.focus();
    await page.keyboard.press("Enter");

    await expect(page).toHaveTitle("History — FlipVault");
    await expect(page.getByTestId("history-month-chip")).toBeVisible();
    const rollupNetText = await page
      .getByTestId("history-rollup-net")
      .textContent();
    expect(rollupNetText).toMatch(/^-/);

    expect(errors).toEqual([]);
  });

  test("renders without horizontal overflow at 320x640 narrow mobile", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/demo?tab=overview");

    await expect(page.getByTestId("overview-earnings-chart")).toBeVisible();
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
