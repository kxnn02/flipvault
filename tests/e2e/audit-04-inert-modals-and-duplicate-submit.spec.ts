import { expect, test, type Page } from "@playwright/test";

const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7+X3cAAAAASUVORK5CYII=",
  "base64"
);

async function expectShellInert(page: Page, expected: boolean) {
  const isInert = await page
    .getByTestId("workspace-shell")
    .evaluate((el) => (el as HTMLElement).inert);
  expect(isInert).toBe(expected);
}

test.describe("Ticket #04: Inert modal sheets, focus/Escape lifecycle, and duplicate-submit validation", () => {
  test("marks workspace-shell inert while any sheet or proof preview is open and restores interactivity and focus on close", async ({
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
    await expectShellInert(page, false);

    const navScope = isMobile
      ? page.getByTestId("mobile-dock")
      : page.getByTestId("desktop-sidebar");
    const addBtn = isMobile
      ? navScope.getByRole("button", { name: "Add new deal" })
      : navScope.getByRole("button", { name: "Add Deal" });

    // 1. Quick Add sheet: shell becomes inert, dialog stays outside inert shell, dirty Escape respects guard
    await addBtn.click();
    const qaSheet = page.getByTestId("quick-add-sheet");
    await expect(qaSheet).toBeVisible();
    await expectShellInert(page, true);
    expect(
      await qaSheet.evaluate((el) => el.closest("[inert]") !== null)
    ).toBe(false);

    // Dirty draft Escape shows discard guard while keeping shell inert
    await qaSheet.locator("#qa-username").fill("dirty_draft_04");
    await page.keyboard.press("Escape");
    await expect(qaSheet.getByTestId("sheet-discard-guard")).toBeVisible();
    await expectShellInert(page, true);

    // Discard closes sheet, clears inert, and restores focus to trigger
    await qaSheet.getByRole("button", { name: "Discard" }).click();
    await expect(qaSheet).toBeHidden();
    await expectShellInert(page, false);
    expect(
      await addBtn.evaluate((el) => document.activeElement === el)
    ).toBe(true);

    // 2. Lifecycle sheets on Deal Detail: Mark Sold, Record Trade, Mark Refunded
    await page.getByRole("button", { name: "Open FV-012" }).click();
    const detail = page.getByTestId("deal-detail-FV-012");
    await expect(detail).toBeVisible();

    const sheets = [
      { buttonName: "Mark Sold", testId: "mark-sold-sheet" },
      { buttonName: "Record Trade", testId: "record-trade-sheet" },
      { buttonName: "Mark Refunded", testId: "mark-refunded-sheet" },
    ];

    for (const sheet of sheets) {
      const trigger = detail.getByRole("button", { name: sheet.buttonName });
      await trigger.click();
      const dialog = page.getByTestId(sheet.testId);
      await expect(dialog).toBeVisible();
      await expectShellInert(page, true);
      expect(
        await dialog.evaluate((el) => el.closest("[inert]") !== null)
      ).toBe(false);

      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expectShellInert(page, false);
      expect(
        await trigger.evaluate((el) => document.activeElement === el)
      ).toBe(true);
    }

    // 3. Proof preview modal: shell becomes inert, Escape closes, restores interactivity and focus
    await detail.getByRole("button", { name: /Proof Pack Vault/i }).click();
    await detail.locator('input[type="file"]').setInputFiles({
      name: "inert-proof.png",
      mimeType: "image/png",
      buffer: TINY_PNG,
    });
    const previewBtn = detail.getByRole("button", {
      name: "Preview inert-proof.png",
    });
    await previewBtn.click();
    const lightbox = page.getByTestId("proof-preview-modal");
    await expect(lightbox).toBeVisible();
    await expectShellInert(page, true);
    expect(
      await lightbox.evaluate((el) => el.closest("[inert]") !== null)
    ).toBe(false);

    await page.keyboard.press("Escape");
    await expect(lightbox).toBeHidden();
    await expectShellInert(page, false);
    expect(
      await previewBtn.evaluate((el) => document.activeElement === el)
    ).toBe(true);

    expect(consoleErrors).toEqual([]);
  });

  test("keeps Quick Add and Record Trade submit buttons enabled on active duplicate usernames and alerts on submit without creating duplicates", async ({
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

    const initialCardCount = await page.locator('[data-testid^="deal-card-"]').count();

    const navScope = isMobile
      ? page.getByTestId("mobile-dock")
      : page.getByTestId("desktop-sidebar");
    const addBtn = isMobile
      ? navScope.getByRole("button", { name: "Add new deal" })
      : navScope.getByRole("button", { name: "Add Deal" });

    // Quick Add: duplicate active username keeps Save Deal enabled, alerts and focuses input on submit
    await addBtn.click();
    const qaSheet = page.getByTestId("quick-add-sheet");
    await qaSheet.locator("#qa-username").fill("VAL_KURO92");
    await qaSheet.locator("#qa-buy-price").fill("1000");

    const saveBtn = qaSheet.getByRole("button", { name: "Save Deal" });
    await expect(saveBtn).toBeEnabled();
    await saveBtn.click();

    await expect(qaSheet).toBeVisible();
    await expect(qaSheet.getByTestId("quick-add-duplicate-error")).toBeVisible();
    await expect(
      qaSheet
        .getByRole("alert")
        .filter({ hasText: /Already in stock as FV-012\. Close it before re-adding\./i })
    ).toBeVisible();
    expect(
      await qaSheet
        .locator("#qa-username")
        .evaluate((el) => document.activeElement === el)
    ).toBe(true);

    await qaSheet.getByRole("button", { name: "Close Quick Add Deal" }).click();
    await qaSheet.getByRole("button", { name: "Discard" }).click();
    await expect(qaSheet).toBeHidden();
    expect(await page.locator('[data-testid^="deal-card-"]').count()).toBe(
      initialCardCount
    );

    // Record Trade: duplicate active username keeps Confirm Trade enabled, alerts and focuses input on submit
    await page.getByRole("button", { name: "Open FV-012" }).click();
    const detail = page.getByTestId("deal-detail-FV-012");
    await detail.getByRole("button", { name: "Record Trade" }).click();
    const rtSheet = page.getByTestId("record-trade-sheet");
    await expect(rtSheet).toBeVisible();

    await rtSheet.locator("#rt-incoming-username").fill("zenith_op07");
    const confirmTradeBtn = rtSheet.getByRole("button", {
      name: "Confirm Trade",
    });
    await expect(confirmTradeBtn).toBeEnabled();
    await confirmTradeBtn.click();

    await expect(rtSheet).toBeVisible();
    await expect(rtSheet.getByTestId("quick-add-duplicate-error")).toBeVisible();
    await expect(
      rtSheet
        .getByRole("alert")
        .filter({ hasText: /^zenith_op07 is already in stock as FV-013\.$/i })
    ).toBeVisible();
    expect(
      await rtSheet
        .locator("#rt-incoming-username")
        .evaluate((el) => document.activeElement === el)
    ).toBe(true);

    await rtSheet.getByRole("button", { name: /Close Record Trade/i }).click();
    await rtSheet.getByRole("button", { name: "Discard" }).click();
    await expect(rtSheet).toBeHidden();

    // Still viewing FV-012 and no new deal was created
    await expect(detail).toBeVisible();
    expect(consoleErrors).toEqual([]);
  });
});
