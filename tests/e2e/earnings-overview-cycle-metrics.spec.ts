import { expect, test } from "@playwright/test";

test.describe("Ticket 02 — Earnings-First Overview, True Cycle Metrics & Dual-Tag Attention", () => {
  test("renders earnings-first hero, True Cycle stats, Active Pipeline, urgency-sorted Needs Attention, and dual-tag aging + missing setup", async ({
    page,
  }) => {
    await page.goto("/demo");
    const isMobile = (page.viewportSize()?.width ?? 1280) < 768;
    const navScope = isMobile
      ? page.getByTestId("mobile-dock")
      : page.getByTestId("desktop-sidebar");

    await navScope.getByRole("button", { name: "Overview" }).click();
    await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();

    // Earnings Hero Card leads the page
    await expect(page.getByTestId("overview-month-profit")).toHaveText("+₱650");
    await expect(page.getByTestId("overview-alltime-profit")).toHaveText(
      "+₱2,670"
    );
    await expect(page.getByTestId("overview-completed-cycles")).toHaveText("8");
    await expect(page.getByTestId("overview-avg-net-cycle")).toHaveText(
      "+₱334"
    );
    await expect(page.getByTestId("overview-avg-turn")).toHaveText("4d");

    // Active Capital Card
    await expect(page.getByTestId("overview-cash-tied-up")).toHaveText(
      "₱3,530"
    );
    await expect(page.getByTestId("overview-active-pipeline")).toHaveText(
      "+₱1,390"
    );
    await expect(page.getByTestId("overview-budget-fill")).toBeVisible();

    // Urgency-sorted Needs Attention: urgent (FV-012) -> warn (FV-011) -> fresh missing (FV-013)
    const attentionButtons = page
      .getByTestId("overview-attention-list")
      .locator("button");
    await expect(attentionButtons).toHaveCount(3);
    await expect(attentionButtons.nth(0)).toContainText("FV-012");
    await expect(attentionButtons.nth(1)).toContainText("FV-011");
    await expect(attentionButtons.nth(2)).toContainText("FV-013");

    // Make FV-012 (urgent 6d) also missing Bound email and verify dual-tag display
    await attentionButtons.nth(0).click();
    const detail012 = page.getByTestId("deal-detail-FV-012");
    await expect(detail012).toBeVisible();
    await detail012
      .getByRole("button", { name: /Credentials & Listing Details/i })
      .click();
    const emailInput = detail012.getByLabel(/Bound email/i);
    await emailInput.fill("");
    await detail012.getByRole("button", { name: /Save details/i }).click();

    // Navigate back to Overview
    await navScope.getByRole("button", { name: "Overview" }).click();
    await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();

    const dualTag = page.getByTestId("attention-missing-FV-012");
    await expect(dualTag).toBeVisible();
    await expect(dualTag).toContainText("Missing: Bound email");
  });

  test("fits with zero horizontal overflow at 320px in both Light and Dark themes", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/demo");
    await page.getByTestId("mobile-dock").getByRole("button", { name: "Overview" }).click();
    await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();

    const lightOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(lightOverflow).toBe(false);

    // Toggle Dark theme
    const themeToggle = page.getByRole("button", {
      name: /switch to dark mode/i,
    });
    if (await themeToggle.isVisible()) {
      await themeToggle.click();
    }

    const darkOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(darkOverflow).toBe(false);
  });
});
