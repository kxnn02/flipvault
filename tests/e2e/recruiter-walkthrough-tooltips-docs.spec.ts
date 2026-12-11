import { expect, test } from "@playwright/test";

test.describe("Ticket 07: /demo walkthrough, jargon tooltips & / GitHub link", () => {
  test("entry page exposes safe external GitHub repository link", async ({
    page,
  }) => {
    await page.goto("/");
    const githubLink = page.getByTestId("entry-github-link");
    await expect(githubLink).toBeVisible();
    await expect(githubLink).toHaveAttribute(
      "href",
      "https://github.com/kxnn02/flipvault"
    );
    await expect(githubLink).toHaveAttribute("target", "_blank");
    await expect(githubLink).toHaveAttribute("rel", "noopener noreferrer");
  });

  test("demo walkthrough actions, dismissal persistence, and Reset demo restore", async ({
    page,
  }) => {
    await page.goto("/demo");
    const strip = page.getByTestId("demo-walkthrough-strip");
    await expect(strip).toBeVisible();

    // 1. Privacy Boundary -> FV-012
    await page.getByTestId("walkthrough-privacy-boundary").click();
    await expect(page.getByText("FV-012").first()).toBeVisible();
    await expect(page.getByRole("button", { name: /FB post/i })).toBeVisible();
    await page.getByRole("button", { name: /Back/i }).click();
    await expect(strip).toBeVisible();

    // 2. Trade Carryover -> FV-012 with dual aging clock & lineage
    await page.getByTestId("walkthrough-trade-carryover").click();
    await expect(page.getByText(/Held 2d, locked 6d/i).first()).toBeVisible();
    await expect(page.getByText("FV-008").first()).toBeVisible();
    await page.getByRole("button", { name: /Back/i }).click();

    // 3. Prior-Refund Guard -> Quick Add with fv004_old cue
    await page.getByTestId("walkthrough-prior-refund").click();
    await expect(page.getByTestId("quick-add-guided-hint")).toContainText(
      "fv004_old"
    );
    await page.locator("#qa-username").fill("fv004_old");
    await expect(page.getByTestId("quick-add-pullback-warning")).toBeVisible();
    await page.locator("#qa-username").fill("");
    await page.keyboard.press("Escape");

    // Dismiss persists across reload
    await page.getByTestId("demo-walkthrough-dismiss").click();
    await expect(strip).toBeHidden();
    await page.reload();
    await expect(page.getByTestId("demo-walkthrough-strip")).toBeHidden();

    // Reset demo restores walkthrough strip
    await page.getByRole("button", { name: /^Settings$/i }).first().click();
    await page
      .locator("#workspace-main")
      .getByRole("button", { name: /Reset demo/i })
      .click();
    await page.getByRole("button", { name: /Confirm reset/i }).click();
    await expect(page.getByTestId("demo-walkthrough-strip")).toBeVisible();
  });

  test("jargon tooltips meet >= 44px tap targets, render visible border, and work via hover, click, and Escape", async ({
    page,
  }, testInfo) => {
    const isDesktop = testInfo.project.name.includes("desktop");
    await page.goto("/demo");

    // Quick Add: WTR, Clean Premier, MM
    await page.getByTestId("walkthrough-prior-refund").click();
    const wtrTrigger = page.getByTestId("jargon-tooltip-trigger-wtr").first();
    await expect.poll(async () => (await wtrTrigger.boundingBox())?.width ?? 0).toBeGreaterThanOrEqual(44);
    await expect.poll(async () => (await wtrTrigger.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);

    if (isDesktop) {
      await wtrTrigger.hover();
      await expect(
        page.getByTestId("jargon-tooltip-content-wtr")
      ).toContainText(/Welcome to Riot/i);
      await page.mouse.move(0, 0);
      await expect(page.getByTestId("jargon-tooltip-content-wtr")).toBeHidden();
    }

    await wtrTrigger.click();
    const wtrPopover = page.getByTestId("jargon-tooltip-content-wtr");
    await expect(wtrPopover).toContainText(/Welcome to Riot/i);
    const popoverBorderWidth = await wtrPopover.evaluate(
      (el) => parseFloat(getComputedStyle(el).borderTopWidth) || 0
    );
    expect(popoverBorderWidth).toBeGreaterThanOrEqual(1);
    await page.keyboard.press("Escape");
    await expect(wtrPopover).toBeHidden();

    // Expand Fees section to check MM tooltip in Quick Add
    await page.getByRole("button", { name: /Fees:/i }).first().click();
    await page.getByTestId("jargon-tooltip-trigger-mm").first().click();
    await expect(
      page.getByTestId("jargon-tooltip-content-mm")
    ).toContainText(/middleman/i);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");

    // Deal Detail: MM tooltip
    await page.getByTestId("walkthrough-privacy-boundary").click();
    const detailMmTrigger = page
      .getByTestId("jargon-tooltip-trigger-mm")
      .first();
    await detailMmTrigger.click();
    await expect(
      page.getByTestId("jargon-tooltip-content-mm")
    ).toContainText(/middleman/i);
    await page.keyboard.press("Escape");

    // /p/[token]: WTR & Clean Premier tooltips
    await page.goto("/p/demo-fv-012");
    await page.getByTestId("jargon-tooltip-trigger-cleanPremier").click();
    await expect(
      page.getByTestId("jargon-tooltip-content-cleanPremier")
    ).toContainText(/no phone linked/i);
    await page.keyboard.press("Escape");
    await expect(
      page.getByTestId("jargon-tooltip-content-cleanPremier")
    ).toBeHidden();
  });
});
