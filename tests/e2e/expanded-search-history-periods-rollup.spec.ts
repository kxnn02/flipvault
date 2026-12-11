import { expect, test } from "@playwright/test";

test.describe("Ticket #01: Expanded account search, History period filters & P&L rollup bar", () => {
  test("searches In Stock and History by boundEmail and Owner Chain, filters History periods, and updates P&L rollup", async ({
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

    const stockSearch = page.getByRole("searchbox", {
      name: /Search active stock/i,
    });

    // 1. In Stock: match by boundEmail
    await stockSearch.fill("ken.hold03@gmail.com");
    await expect(page.getByTestId("deal-card-FV-012")).toBeVisible();
    await expect(page.getByTestId("deal-card-FV-011")).toHaveCount(0);

    // 2. In Stock: match by Owner Chain ownerName
    await stockSearch.fill("Mid Owner");
    await expect(page.getByTestId("deal-card-FV-011")).toBeVisible();
    await expect(page.getByTestId("deal-card-FV-012")).toHaveCount(0);

    // 3. In Stock: match by Owner Chain fbProfileUrl
    await stockSearch.fill("og.owner.demo");
    await expect(page.getByTestId("deal-card-FV-013")).toBeVisible();
    await expect(page.getByTestId("deal-card-FV-011")).toHaveCount(0);
    await stockSearch.fill("");

    // 4. Navigate to History
    const navScope = isMobile
      ? page.getByTestId("mobile-dock")
      : page.getByTestId("desktop-sidebar");
    await navScope.getByRole("button", { name: "History" }).click();
    await expect(page.getByRole("heading", { name: "History" })).toBeVisible();

    // Rollup bar is visible with 10 seeded closed deals, fee context, and refund impact
    const rollupBar = page.getByTestId("history-rollup-bar");
    await expect(rollupBar).toBeVisible();
    await expect(rollupBar).toContainText("10 deals");
    await expect(page.getByTestId("history-rollup-fees")).toContainText(/Fees ₱/);
    await expect(rollupBar).toContainText("Refunds");
    await expect(page.getByTestId("history-rollup-net")).toBeVisible();

    // 5. Period filter group
    const periodGroup = page.getByRole("group", {
      name: "Filter history period",
    });
    await expect(
      periodGroup.getByRole("button", { name: "All Time" })
    ).toHaveAttribute("aria-pressed", "true");
    await periodGroup.getByRole("button", { name: "This Month" }).click();
    await expect(
      periodGroup.getByRole("button", { name: "This Month" })
    ).toHaveAttribute("aria-pressed", "true");
    await periodGroup.getByRole("button", { name: "Last 30d" }).click();
    await expect(
      periodGroup.getByRole("button", { name: "Last 30d" })
    ).toHaveAttribute("aria-pressed", "true");
    await periodGroup.getByRole("button", { name: "All Time" }).click();

    // 6. History: match by boundEmail, ownerName, and fbProfileUrl
    const historySearch = page.getByRole("searchbox", {
      name: /Search history/i,
    });
    await historySearch.fill("ken.hold02@gmail.com");
    await expect(page.getByTestId("history-row-FV-010")).toBeVisible();
    await expect(rollupBar).toContainText("4 deals");
    await expect(rollupBar).not.toContainText("Refunds");

    await historySearch.fill("Original Owner");
    await expect(page.getByTestId("history-row-FV-010")).toBeVisible();

    await historySearch.fill("owner.fv010.demo");
    await expect(page.getByTestId("history-row-FV-010")).toBeVisible();

    // 7. Filtered-empty state resets search, status, and period together
    await periodGroup.getByRole("button", { name: "This Month" }).click();
    await historySearch.fill("nonexistent-owner-xyz");
    await expect(page.getByTestId("history-filter-empty")).toBeVisible();
    await expect(rollupBar).toHaveCount(0);

    await page.getByRole("button", { name: "Reset filters" }).click();
    await expect(historySearch).toHaveValue("");
    await expect(
      periodGroup.getByRole("button", { name: "All Time" })
    ).toHaveAttribute("aria-pressed", "true");
    await expect(rollupBar).toBeVisible();
    await expect(rollupBar).toContainText("10 deals");

    // 8. Check zero horizontal overflow at current viewport (and 320px on mobile)
    const checkNoOverflow = async () => {
      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth
      );
      expect(overflow).toBe(false);
    };

    await checkNoOverflow();
    if (isMobile) {
      await page.setViewportSize({ width: 320, height: 640 });
      await checkNoOverflow();
    }

    expect(consoleErrors).toEqual([]);
  });
});
