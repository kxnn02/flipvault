import { expect, test } from "@playwright/test";

test.describe("Capital Cycle Lineage in Deal Detail", () => {
  test("displays clickable FV-008 -> FV-012 lineage, navigates cleanly, and hides card on non-traded FV-013", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    await page.goto("/demo");
    await expect(page.getByTestId("deal-card-FV-012")).toBeVisible();

    // Open traded deal FV-012
    await page.getByRole("button", { name: "Open FV-012" }).click();
    await expect(page.getByTestId("deal-detail-FV-012")).toBeVisible();

    const lineageCard = page.getByTestId("capital-cycle-lineage");
    await expect(lineageCard).toBeVisible();
    await expect(
      lineageCard.getByRole("heading", { level: 2, name: "Capital Cycle Lineage" })
    ).toBeVisible();

    const hop008 = lineageCard.getByTestId("lineage-hop-FV-008");
    const hop012 = lineageCard.getByTestId("lineage-hop-FV-012");

    await expect(hop008).toBeVisible();
    await expect(hop008).toBeEnabled();
    await expect(hop008).toContainText("FV-008");
    await expect(hop008).toContainText("Traded");
    await expect(hop008).toContainText("You added ₱200");
    await expect(hop008).toContainText("Fees ₱60");

    await expect(hop012).toBeVisible();
    await expect(hop012).toBeDisabled();
    await expect(hop012).toHaveAttribute("aria-current", "step");
    await expect(hop012).toContainText("Current");

    // Verify defined design tokens (non-transparent Current pill + subtle active row) and tabular-nums
    const tokenChecks = await lineageCard.evaluate((el) => {
      const currentRow = el.querySelector<HTMLElement>(
        '[data-testid="lineage-hop-FV-012"]'
      );
      const currentPill = Array.from(el.querySelectorAll("span")).find(
        (span) => span.textContent?.trim() === "Current"
      );
      const tabularCount = el.querySelectorAll(".fv-tabular").length;
      const dealCodeSpan = Array.from(el.querySelectorAll("span")).find(
        (span) => span.textContent?.trim() === "FV-012"
      );
      return {
        currentRowBg: currentRow ? getComputedStyle(currentRow).backgroundColor : "",
        currentPillBg: currentPill ? getComputedStyle(currentPill).backgroundColor : "",
        currentPillColor: currentPill ? getComputedStyle(currentPill).color : "",
        tabularCount,
        dealCodeTabular: dealCodeSpan
          ? getComputedStyle(dealCodeSpan).fontVariantNumeric
          : "",
      };
    });
    expect(tokenChecks.currentRowBg).not.toBe("rgba(0, 0, 0, 0)");
    expect(tokenChecks.currentPillBg).not.toBe("rgba(0, 0, 0, 0)");
    expect(tokenChecks.currentPillColor).not.toBe(tokenChecks.currentPillBg);
    expect(tokenChecks.tabularCount).toBeGreaterThanOrEqual(4);
    expect(tokenChecks.dealCodeTabular).toContain("tabular-nums");

    // Verify >= 44px tap targets and zero horizontal overflow
    const box008 = await hop008.boundingBox();
    expect(box008?.height ?? 0).toBeGreaterThanOrEqual(44);
    const hasOverflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth
    );
    expect(hasOverflow).toBe(false);

    // Jump to FV-008
    await hop008.click();
    await expect(page).toHaveTitle(/FV-008/);
    await expect(page.getByTestId("lineage-hop-FV-008")).toBeDisabled();
    await expect(page.getByTestId("lineage-hop-FV-008")).toHaveAttribute(
      "aria-current",
      "step"
    );
    await expect(page.getByTestId("lineage-hop-FV-012")).toBeEnabled();

    // Jump back to FV-012
    await page.getByTestId("lineage-hop-FV-012").click();
    await expect(page).toHaveTitle(/FV-012/);
    await expect(page.getByTestId("lineage-hop-FV-012")).toBeDisabled();

    // Return to In Stock and open non-traded FV-013
    await page.getByRole("button", { name: /Back/i }).click();
    await expect(page.getByTestId("deal-card-FV-013")).toBeVisible();
    await page.getByRole("button", { name: "Open FV-013" }).click();
    await expect(page.getByTestId("deal-detail-FV-013")).toBeVisible();
    await expect(page.getByTestId("capital-cycle-lineage")).toHaveCount(0);

    expect(errors).toEqual([]);
  });

  test("reflows cleanly with zero horizontal overflow at 320x640 in Light and Dark themes", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/demo");
    await page.getByRole("button", { name: "Open FV-012" }).click();
    await expect(page.getByTestId("capital-cycle-lineage")).toBeVisible();

    const lightOverflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth
    );
    expect(lightOverflow).toBe(false);

    await page.getByRole("button", { name: /Switch to dark mode/i }).click();
    const darkOverflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth
    );
    expect(darkOverflow).toBe(false);
    const darkRowBg = await page
      .getByTestId("lineage-hop-FV-012")
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(darkRowBg).not.toBe("rgba(0, 0, 0, 0)");
  });
});
