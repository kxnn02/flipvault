import { expect, test } from "@playwright/test";

test.describe("UX Hardening #04 — 15-second Quick-Add, Record Trade & hardened lifecycle sheets", () => {
  test("streamlines Quick-Add and Record Trade, hardens Mark Sold & Mark Refunded, shows hints & profit toast, and guards dirty drafts across all four sheets", async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name.includes("mobile");
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.goto("/demo");
    await page.locator("header").getByRole("button", { name: "Reset Demo" }).click();
    await page.locator("header").getByRole("button", { name: "Confirm Reset" }).click();
    await expect(page.getByTestId("deal-card-FV-012")).toBeVisible();

    const navScope = isMobile
      ? page.getByTestId("mobile-dock")
      : page.getByTestId("desktop-sidebar");
    const addBtn = isMobile
      ? navScope.getByRole("button", { name: "Add new deal" })
      : navScope.getByRole("button", { name: "Add Deal" });

    // ------------------------------------------------------------------
    // 1. Quick-Add: collapsed fees/optionals, micro-hints, single file label,
    //    accurate math in collapsed AND expanded states
    // ------------------------------------------------------------------
    await addBtn.click();
    const qaSheet = page.getByTestId("quick-add-sheet");
    await expect(qaSheet).toBeVisible();

    // Summary disclosure starts collapsed showing default fee total (50 + 10 + 10 = ₱70)
    const qaToggle = qaSheet.getByTestId("quick-add-more-toggle");
    await expect(qaToggle).toHaveAttribute("aria-expanded", "false");
    await expect(qaToggle).toContainText("Fees: ₱70 default");
    await expect(qaSheet.getByLabel(/MM Buy/i)).toHaveCount(0);
    await expect(qaSheet.getByLabel(/Highlight Note/i)).toHaveCount(0);

    // Inline micro-hints explain WTR and Clean Premier
    await expect(qaSheet).toContainText(/WTR\s*=/i);
    await expect(qaSheet).toContainText(/Clean Premier\s*=/i);

    // Submit in collapsed state -> accurate integer PHP math using default fees
    await qaSheet.getByLabel(/Riot Login Username/i).fill("fast_qa_user1");
    await qaSheet.getByLabel(/Buy Price/i).fill("1000");
    await qaSheet.getByLabel(/Target Sell/i).fill("1600");
    // 1600 - (1000 + 50 + 10) - 10 = +530
    await expect(page.getByTestId("quick-add-projected-profit")).toHaveText("+₱530");
    await qaSheet.getByRole("button", { name: "Save Deal" }).click();
    await expect(qaSheet).toBeHidden();
    await expect(page.getByTestId("deal-card-FV-014")).toContainText("+₱530");

    // Re-open Quick-Add, expand disclosure, verify single <label for="qa-skin-image">, edit fees, submit
    await addBtn.click();
    await expect(qaSheet).toBeVisible();
    await qaToggle.click();
    await expect(qaToggle).toHaveAttribute("aria-expanded", "true");

    const skinLabelCount = await page.evaluate(
      () => document.querySelectorAll('label[for="qa-skin-image"]').length
    );
    expect(skinLabelCount).toBe(1);

    await qaSheet.getByLabel(/Riot Login Username/i).fill("expanded_qa_user2");
    await qaSheet.getByLabel(/Buy Price/i).fill("1000");
    await qaSheet.getByLabel(/Target Sell/i).fill("1600");
    await qaSheet.getByLabel(/MM Buy/i).fill("100");
    await expect(qaToggle).toContainText("Fees: ₱120");
    // 1600 - (1000 + 100 + 10) - 10 = +480
    await expect(page.getByTestId("quick-add-projected-profit")).toHaveText("+₱480");
    await qaSheet.getByLabel(/Highlight Note/i).fill("Expanded QA Bundle");
    await qaSheet.getByRole("button", { name: "Save Deal" }).click();
    await expect(qaSheet).toBeHidden();
    await expect(page.getByTestId("deal-card-FV-015")).toContainText("+₱480");

    // ------------------------------------------------------------------
    // 2. Record Trade: collapsed fees/optionals, opt-in false flags, dirty guard,
    //    accurate math in collapsed state
    // ------------------------------------------------------------------
    await page.getByRole("button", { name: "Open FV-014" }).click();
    const detail014 = page.getByTestId("deal-detail-FV-014");
    await expect(detail014).toBeVisible();

    await detail014.getByRole("button", { name: "Record Trade" }).click();
    const tradeSheet = page.getByTestId("record-trade-sheet");
    await expect(tradeSheet).toBeVisible();

    // Incoming flags default to opt-in false
    await expect(tradeSheet.getByRole("button", { name: "WTR" })).toHaveAttribute(
      "aria-pressed",
      "false"
    );
    await expect(
      tradeSheet.getByRole("button", { name: "Receipts" })
    ).toHaveAttribute("aria-pressed", "false");
    await expect(
      tradeSheet.getByRole("button", { name: "Clean Premier" })
    ).toHaveAttribute("aria-pressed", "false");

    // Summary disclosure starts collapsed showing default trade fees (50 + 10 = ₱60)
    const rtToggle = tradeSheet.getByTestId("record-trade-more-toggle");
    await expect(rtToggle).toHaveAttribute("aria-expanded", "false");
    await expect(rtToggle).toContainText("Fees: ₱60 default");
    await expect(tradeSheet.getByLabel(/Trade MM/i)).toHaveCount(0);

    // Dirty guard triggers on backdrop tap once user types
    await tradeSheet.getByLabel(/Incoming Riot Username/i).fill("trade_draft_16");
    await tradeSheet
      .getByTestId("sheet-backdrop")
      .click({ position: { x: 10, y: 10 } });
    await expect(tradeSheet.getByTestId("sheet-discard-guard")).toBeVisible();
    await tradeSheet.getByRole("button", { name: "Keep editing" }).click();
    await expect(tradeSheet.getByTestId("sheet-discard-guard")).toBeHidden();

    // Submit in collapsed state -> carried cost basis = 1060 + 50 + 10 = ₱1,120
    await expect(page.getByTestId("trade-carried-basis")).toHaveText("₱1,120");
    await tradeSheet.getByRole("button", { name: "Confirm Trade" }).click();
    await expect(tradeSheet).toBeHidden();
    await expect(page.getByTestId("deal-detail-FV-016")).toBeVisible();

    // ------------------------------------------------------------------
    // 3. Mark Sold: dirty guard, blocks empty & ₱0 without explicit confirm,
    //    and shows signed realized PHP profit in toast
    // ------------------------------------------------------------------
    const detail016 = page.getByTestId("deal-detail-FV-016");
    await detail016.getByRole("button", { name: "Mark Sold" }).click();
    const soldSheet = page.getByTestId("mark-sold-sheet");
    await expect(soldSheet).toBeVisible();

    // Empty actual sell price is blocked with inline alert
    await soldSheet.getByLabel(/Actual Sell Price/i).fill("");
    await soldSheet.getByRole("button", { name: "Confirm Sale" }).click();
    await expect(
      soldSheet.getByRole("alert").filter({ hasText: /Actual sell price is required/i })
    ).toBeVisible();
    await expect(soldSheet).toBeVisible();

    // Entering 0 requires explicit two-step confirmation
    await soldSheet.getByLabel(/Actual Sell Price/i).fill("0");
    await soldSheet.getByRole("button", { name: "Confirm Sale" }).click();
    await expect(soldSheet.getByTestId("mark-sold-zero-confirm")).toBeVisible();
    await soldSheet.getByRole("button", { name: "Cancel" }).click();
    await expect(soldSheet.getByTestId("mark-sold-zero-confirm")).toBeHidden();

    // Dirty guard triggers on backdrop tap when edited
    await soldSheet.getByLabel(/Actual Sell Price/i).fill("1580");
    await soldSheet
      .getByTestId("sheet-backdrop")
      .click({ position: { x: 10, y: 10 } });
    await expect(soldSheet.getByTestId("sheet-discard-guard")).toBeVisible();
    await soldSheet.getByRole("button", { name: "Keep editing" }).click();

    // Confirm valid sale: 1580 - 1120 - 0 - 10 = +₱450 net
    await expect(page.getByTestId("mark-sold-realized-preview")).toHaveText("+₱450");
    await soldSheet.getByRole("button", { name: "Confirm Sale" }).click();
    await expect(soldSheet).toBeHidden();

    // Toast displays signed realized PHP profit
    await expect(page.getByRole("status")).toContainText("Sold FV-016 · +₱450 net");

    // ------------------------------------------------------------------
    // 4. Mark Refunded: Recovered from Owner defaults to 0, semantic red CTA,
    //    Domino refund hint, and dirty guard
    // ------------------------------------------------------------------
    await page.getByTestId("history-row-FV-016").click();
    await page
      .getByTestId("deal-detail-FV-016")
      .getByRole("button", { name: "Mark Refunded" })
      .click();
    const refundSheet = page.getByTestId("mark-refunded-sheet");
    await expect(refundSheet).toBeVisible();

    await expect(refundSheet.getByLabel(/Recovered from Owner/i)).toHaveValue("0");
    await expect(refundSheet).toContainText(/Domino refund:/i);

    const confirmRefundBtn = refundSheet.getByRole("button", {
      name: "Confirm Refund",
    });
    const redBg = await confirmRefundBtn.evaluate(
      (el) => window.getComputedStyle(el).backgroundColor
    );
    // Semantic red in light mode is rgb(185, 28, 28), not lime rgb(159, 232, 112)
    expect(redBg).not.toBe("rgb(159, 232, 112)");

    // Dirty guard triggers on backdrop tap when note is edited
    await refundSheet.getByLabel(/Refund Note/i).fill("Pending owner payback");
    await refundSheet
      .getByTestId("sheet-backdrop")
      .click({ position: { x: 10, y: 10 } });
    await expect(refundSheet.getByTestId("sheet-discard-guard")).toBeVisible();
    await refundSheet.getByRole("button", { name: "Discard" }).click();
    await expect(refundSheet).toBeHidden();

    // ------------------------------------------------------------------
    // 5. Mark Sold explicit ₱0 confirmation path completes cleanly
    // ------------------------------------------------------------------
    await navScope
      .getByRole("button", { name: isMobile ? "Stock" : "In Stock" })
      .click();
    await page.getByRole("button", { name: "Open FV-015" }).click();
    await page
      .getByTestId("deal-detail-FV-015")
      .getByRole("button", { name: "Mark Sold" })
      .click();
    await expect(soldSheet).toBeVisible();
    await soldSheet.getByLabel(/Actual Sell Price/i).fill("0");
    await soldSheet.getByRole("button", { name: "Confirm Sale" }).click();
    await expect(soldSheet.getByTestId("mark-sold-zero-confirm")).toBeVisible();
    await soldSheet.getByRole("button", { name: "Confirm ₱0 Sale" }).click();
    await expect(soldSheet).toBeHidden();
    // 0 - 1110 - 0 - 10 = -₱1,120 net
    await expect(page.getByRole("status")).toContainText(
      "Sold FV-015 · -₱1,120 net"
    );

    // Zero horizontal overflow on mobile/desktop
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(hasOverflow).toBe(false);
    expect(consoleErrors).toEqual([]);
  });
});
