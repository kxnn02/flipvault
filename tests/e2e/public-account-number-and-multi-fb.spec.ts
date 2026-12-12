import { expect, test, type Page } from "@playwright/test";

async function readClipboardNormalized(page: Page): Promise<string> {
  return (await page.evaluate(() => navigator.clipboard.readText())).replace(
    /\r\n/g,
    "\n"
  );
}

async function assertNoHorizontalOverflow(page: Page) {
  const hasOverflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth
  );
  expect(hasOverflow).toBe(false);
}

test.describe("Public Account Number, #N search & Multi-FB inline selection", () => {
  test.beforeEach(async ({ context, page, baseURL }) => {
    const origin = baseURL ?? "http://127.0.0.1:3100";
    await context.grantPermissions(["clipboard-read", "clipboard-write"], {
      origin,
    });
    await page.goto("/demo");
    await page.getByRole("button", { name: "Reset demo" }).click();
    await page.getByRole("button", { name: "Confirm reset" }).click();
    await expect(page.getByTestId("deal-card-FV-012")).toBeVisible();
  });

  test("copies Account #12 single-FB caption, exercises Multi FB across Cards & Compact, and searches #12/#4", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    // 1. Single-account Copy FB from In Stock card includes Account #12
    await page
      .getByTestId("deal-card-FV-012")
      .getByRole("button", { name: "Copy FB" })
      .click();
    expect(await readClipboardNormalized(page)).toBe(
      [
        "Account #12",
        "FS ₱2,150 / FT",
        "",
        "WTR: ✅ | RECEIPTS: ✅ | CLEAN PREMIER: ✅",
        "",
        "Via Group Admin MIDMAN Only",
      ].join("\n")
    );

    // 2. Single-account FB post from Deal Detail includes Account #12
    await page.getByRole("button", { name: "Open FV-012" }).click();
    const detail = page.getByTestId("deal-detail-FV-012");
    await expect(detail).toBeVisible();
    await detail.getByRole("button", { name: "FB post", exact: true }).click();
    expect(await readClipboardNormalized(page)).toBe(
      [
        "Account #12",
        "FS ₱2,150 / FT",
        "",
        "WTR: ✅ | RECEIPTS: ✅ | CLEAN PREMIER: ✅",
        "",
        "Via Group Admin MIDMAN Only",
      ].join("\n")
    );
    await detail.getByRole("button", { name: "Back", exact: true }).click();
    await expect(page.getByTestId("deal-card-FV-012")).toBeVisible();

    // 3. Enter Multi FB mode in Cards view: tap FV-013 first, then FV-012
    const multiFbBtn = page.getByRole("button", { name: "Multi FB", exact: true });
    await expect(multiFbBtn).toBeVisible();
    await expect(multiFbBtn).toHaveAttribute("aria-pressed", "false");
    await multiFbBtn.click();
    await expect(multiFbBtn).toHaveAttribute("aria-pressed", "true");

    const selectionBar = page.getByTestId("multi-fb-selection-bar");
    const floatingBar = page.getByTestId("multi-fb-floating-bar");
    await expect(selectionBar).toBeVisible();
    await expect(floatingBar).toBeVisible();
    await expect(
      floatingBar.getByRole("button", { name: "Copy FB (0)" })
    ).toBeDisabled();

    // Single-deal Copy FB buttons hidden during selection mode
    await expect(
      page.getByTestId("deal-card-FV-012").getByRole("button", { name: "Copy FB" })
    ).toHaveCount(0);

    // Tap FV-013 (#1) then FV-012 (#2)
    await page
      .getByRole("button", { name: "Select FV-013 for Multi FB" })
      .click();
    await expect(page.getByTestId("selection-badge-FV-013")).toHaveText("1");
    await page
      .getByRole("button", { name: "Select FV-012 for Multi FB" })
      .click();
    await expect(page.getByTestId("selection-badge-FV-012")).toHaveText("2");
    await expect(selectionBar).toContainText("2 selected");

    // Deselect FV-013 -> FV-012 renumbers from 2 to 1
    const deselect013 = page.getByRole("button", {
      name: "Deselect FV-013, position 1",
    });
    await expect(deselect013).toHaveAttribute("aria-pressed", "true");
    await deselect013.click();
    await expect(page.getByTestId("selection-badge-FV-013")).toHaveCount(0);
    await expect(page.getByTestId("selection-badge-FV-012")).toHaveText("1");

    // 1-deal Copy FB (1) falls back cleanly to single-account format + exits mode
    await floatingBar.getByRole("button", { name: "Copy FB (1)" }).click();
    expect(await readClipboardNormalized(page)).toBe(
      [
        "Account #12",
        "FS ₱2,150 / FT",
        "",
        "WTR: ✅ | RECEIPTS: ✅ | CLEAN PREMIER: ✅",
        "",
        "Via Group Admin MIDMAN Only",
      ].join("\n")
    );
    await expect(
      page.locator('[role="status"] [data-testid="workspace-toast"]')
    ).toContainText("Copied FB caption for FV-012");
    await expect(selectionBar).toBeHidden();
    await expect(floatingBar).toBeHidden();

    // 4. Re-enter Multi FB, switch to Compact view, verify Select all with active filter, Clear, and 2-deal batch copy
    await multiFbBtn.click();
    await page.getByRole("button", { name: "Compact" }).click();
    await expect(page.getByTestId("deal-compact-FV-012")).toBeVisible();
    await expect(
      page
        .getByTestId("deal-compact-FV-012")
        .getByRole("button", { name: "Copy FB for FV-012" })
    ).toHaveCount(0);

    // Filter to Missing proof (only FV-013), click Select all -> only FV-013 selected (#1)
    await page.getByRole("button", { name: /Missing proof/i }).click();
    await selectionBar.getByRole("button", { name: "Select all" }).click();
    await expect(page.getByTestId("selection-badge-FV-013")).toHaveText("1");
    await expect(selectionBar).toContainText("1 selected");

    // Return to All -> Select all appends remaining visible deals preserving FV-013 as #1
    await page.getByRole("button", { name: /^All\b/i }).click();
    await selectionBar.getByRole("button", { name: "Select all" }).click();
    await expect(page.getByTestId("selection-badge-FV-013")).toHaveText("1");
    await expect(page.getByTestId("selection-badge-FV-012")).toHaveText("2");
    await expect(page.getByTestId("selection-badge-FV-011")).toHaveText("3");

    // Clear resets count to 0 while staying in Multi FB mode
    await selectionBar.getByRole("button", { name: "Clear" }).click();
    await expect(selectionBar).toContainText("0 selected");

    // Select FV-013 (#1) then FV-012 (#2) in Compact view, verify sort-while-selecting preserves order, and copy batch caption
    await page
      .getByRole("button", { name: "Select FV-013 for Multi FB" })
      .click();
    await page
      .getByRole("button", { name: "Select FV-012 for Multi FB" })
      .click();
    await expect(floatingBar).toContainText("#13 · #12");
    await page.getByLabel("Sort active stock").selectOption("projected_net");
    await expect(page.getByTestId("selection-badge-FV-013")).toHaveText("1");
    await expect(page.getByTestId("selection-badge-FV-012")).toHaveText("2");
    await page.getByLabel("Sort active stock").selectOption("default");
    await assertNoHorizontalOverflow(page);

    await floatingBar.getByRole("button", { name: "Copy FB (2)" }).click();
    const multiClip = await readClipboardNormalized(page);
    expect(multiClip).toBe(
      [
        "FS / FT",
        "",
        "Account #13 — ₱1,650",
        "WTR: ✅ | RECEIPTS: ✅ | CLEAN PREMIER: ❌",
        "",
        "Account #12 — ₱2,150",
        "WTR: ✅ | RECEIPTS: ✅ | CLEAN PREMIER: ✅",
        "",
        "Via Group Admin MIDMAN Only",
      ].join("\n")
    );
    expect(multiClip).not.toContain("val_kuro92");
    expect(multiClip).not.toContain("mm.marco.demo");
    await expect(
      page.locator('[role="status"] [data-testid="workspace-toast"]')
    ).toContainText("Copied Multi-FB caption for 2 deals");
    await expect(selectionBar).toBeHidden();

    // 5. Keyboard activation (Enter / Space) toggles Multi FB, selects a deal, and Cancel exits cleanly
    await multiFbBtn.focus();
    await page.keyboard.press("Enter");
    await expect(selectionBar).toBeVisible();
    const select012Btn = page.getByRole("button", {
      name: "Select FV-012 for Multi FB",
    });
    await select012Btn.focus();
    await page.keyboard.press("Space");
    await expect(page.getByTestId("selection-badge-FV-012")).toHaveText("1");
    await selectionBar.getByRole("button", { name: "Cancel" }).click();
    await expect(selectionBar).toBeHidden();

    // 6. Search #12 and Account #12 in In Stock
    const stockSearch = page.getByLabel(/Search active stock/i);
    await stockSearch.fill("#12");
    await expect(page.getByTestId("deal-compact-FV-012")).toBeVisible();
    await expect(page.getByTestId("deal-compact-FV-013")).toHaveCount(0);

    await stockSearch.fill("Account #12");
    await expect(page.getByTestId("deal-compact-FV-012")).toBeVisible();
    await page.getByRole("button", { name: "Clear search" }).click();

    // 7. Search #4 and Account #4 in History
    await page.getByRole("button", { name: /^History$/i }).click();
    const historySearch = page.getByLabel(/Search history/i);
    await historySearch.fill("#4");
    await expect(page.getByTestId("history-row-FV-004")).toBeVisible();
    await historySearch.fill("Account #4");
    await expect(page.getByTestId("history-row-FV-004")).toBeVisible();

    // 8. Hides Multi FB when fewer than 2 deals remain in stock (sell FV-013 and FV-011 -> only FV-012 remains)
    await page.getByRole("button", { name: /^(In Stock|Stock)\b/i }).click();
    for (const dealCode of ["FV-013", "FV-011"]) {
      await page.getByRole("button", { name: `Open ${dealCode}` }).click();
      await page
        .getByTestId(`deal-detail-${dealCode}`)
        .getByRole("button", { name: /^Mark sold$/i })
        .click();
      const soldSheet = page.getByTestId("mark-sold-sheet");
      await expect(soldSheet).toBeVisible();
      await soldSheet.getByRole("button", { name: "Confirm sale" }).click();
      await expect(soldSheet).toBeHidden();
      await page.getByRole("button", { name: /^(In Stock|Stock)\b/i }).click();
    }
    await expect(page.getByTestId("deal-compact-FV-012")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Multi FB", exact: true })
    ).toHaveCount(0);

    expect(errors).toEqual([]);
  });

  test("preserves Multi FB selection when clipboard write fails", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    await page.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: () => Promise.reject(new Error("Clipboard denied")),
        },
      });
    });

    await page.getByRole("button", { name: "Multi FB", exact: true }).click();
    await page
      .getByRole("button", { name: "Select FV-013 for Multi FB" })
      .click();
    await page
      .getByRole("button", { name: "Select FV-012 for Multi FB" })
      .click();

    await page
      .getByTestId("multi-fb-floating-bar")
      .getByRole("button", { name: "Copy FB (2)" })
      .click();

    await expect(
      page.locator('[role="alert"] [data-testid="workspace-toast"]')
    ).toContainText(/Could not copy to clipboard/i);
    await expect(page.getByTestId("multi-fb-selection-bar")).toBeVisible();
    await expect(page.getByTestId("selection-badge-FV-013")).toHaveText("1");
    await expect(page.getByTestId("selection-badge-FV-012")).toHaveText("2");

    expect(errors).toEqual([]);
  });

  test("maintains zero overflow and solid floating bar in OLED Dark mode across native and 320px viewports", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    await page.getByRole("button", { name: /Switch to dark mode/i }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    await page.getByRole("button", { name: "Multi FB", exact: true }).click();
    await page
      .getByRole("button", { name: "Select FV-012 for Multi FB" })
      .click();
    const floatingBar = page.getByTestId("multi-fb-floating-bar");
    await expect(page.getByTestId("multi-fb-selection-bar")).toBeVisible();
    await expect(floatingBar).toBeVisible();
    await expect(floatingBar).toContainText("#12");

    // Solid .fv-surface floating bar (no backdrop-filter blur)
    const floatingBackdrop = await floatingBar
      .locator("> div")
      .evaluate((el) => window.getComputedStyle(el).backdropFilter);
    expect(floatingBackdrop).toBe("none");

    // Zero overflow at project native viewport (393x852 on mobile-poco-m3-pro, 1440x900 on desktop-1440)
    await assertNoHorizontalOverflow(page);

    // Zero overflow at 320x640 narrow viewport in Cards and Compact
    await page.setViewportSize({ width: 320, height: 640 });
    await assertNoHorizontalOverflow(page);

    await page.getByRole("button", { name: "Compact" }).click();
    await expect(page.getByTestId("selection-badge-FV-012")).toHaveText("1");
    await assertNoHorizontalOverflow(page);

    expect(errors).toEqual([]);
  });
});
