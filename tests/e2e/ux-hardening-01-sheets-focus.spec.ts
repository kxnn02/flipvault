import { expect, test } from "@playwright/test";

const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7+X3cAAAAASUVORK5CYII=",
  "base64"
);

test.describe("UX Hardening #01 — Dialog focus, dirty-draft guard & reduced motion", () => {
  test("manages focus, unique title IDs, Tab trap, dirty-draft guard, and file focus-within rings", async ({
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

    // 1. Quick-Add: focus moves inside, unique aria-labelledby, Tab trap, file focus-within, Escape restores focus
    await addBtn.click();
    const qaSheet = page.getByTestId("quick-add-sheet");
    await expect(qaSheet).toBeVisible();

    const qaTitleId = await qaSheet.getAttribute("aria-labelledby");
    expect(qaTitleId).toBeTruthy();
    expect(qaTitleId).not.toBe("fv-sheet-title");
    await expect(qaSheet.locator(`[id="${qaTitleId}"]`)).toHaveText("Quick Add Deal");

    const focusInsideQa = await qaSheet.evaluate((el) =>
      el.contains(document.activeElement)
    );
    expect(focusInsideQa).toBe(true);

    // Shift+Tab from first focusable wraps to last inside dialog; Tab wraps back to first
    await page.keyboard.press("Shift+Tab");
    const focusAfterShiftTab = await qaSheet.evaluate((el) =>
      el.contains(document.activeElement)
    );
    expect(focusAfterShiftTab).toBe(true);
    await page.keyboard.press("Tab");
    const focusAfterTab = await qaSheet.evaluate((el) =>
      el.contains(document.activeElement)
    );
    expect(focusAfterTab).toBe(true);

    // Visually hidden file input shows focus-within ring on its label
    await qaSheet.getByTestId("quick-add-more-toggle").click();
    const qaFileRing = await page.evaluate(() => {
      const input = document.getElementById("qa-skin-image") as HTMLInputElement | null;
      input?.focus();
      const label = input?.closest("label");
      return label ? window.getComputedStyle(label).boxShadow : "none";
    });
    expect(qaFileRing).not.toBe("none");

    // Clean Escape closes immediately and restores focus to Add Deal trigger
    await page.keyboard.press("Escape");
    await expect(qaSheet).toBeHidden();
    const restoredToAddBtn = await addBtn.evaluate(
      (el) => document.activeElement === el
    );
    expect(restoredToAddBtn).toBe(true);

    // 2. Dirty-draft guard: backdrop tap and downward drag prompt instead of discarding
    await addBtn.click();
    await expect(qaSheet).toBeVisible();
    const usernameInput = qaSheet.locator("#qa-username");
    await usernameInput.fill("draft_user_99");

    // Backdrop tap on dirty sheet prompts confirmation and keeps input intact
    await qaSheet.getByTestId("sheet-backdrop").click({ position: { x: 10, y: 10 } });
    await expect(qaSheet.getByTestId("sheet-discard-guard")).toBeVisible();
    await expect(usernameInput).toHaveValue("draft_user_99");

    // Keep editing dismisses the guard without losing input
    await qaSheet.getByRole("button", { name: "Keep editing" }).click();
    await expect(qaSheet.getByTestId("sheet-discard-guard")).toBeHidden();
    await expect(usernameInput).toHaveValue("draft_user_99");

    // Downward swipe/drag on dirty sheet also triggers discard guard
    const handle = qaSheet.getByTestId("sheet-drag-handle");
    const box = await handle.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      const startX = box.x + box.width / 2;
      const startY = box.y + 10;
      await page.mouse.move(startX, startY);
      await page.mouse.down();
      await page.mouse.move(startX, startY + 160, { steps: 6 });
      await page.mouse.up();
    }
    await expect(qaSheet.getByTestId("sheet-discard-guard")).toBeVisible();
    await expect(usernameInput).toHaveValue("draft_user_99");

    // Explicit Discard closes the sheet and restores focus
    await qaSheet.getByRole("button", { name: "Discard" }).click();
    await expect(qaSheet).toBeHidden();

    // Clean backdrop tap still dismisses in one gesture
    await addBtn.click();
    await expect(qaSheet).toBeVisible();
    await qaSheet.getByTestId("sheet-backdrop").click({ position: { x: 10, y: 10 } });
    await expect(qaSheet).toBeHidden();

    // 3. Deal Detail lifecycle sheets + proof preview lightbox focus & unique title IDs
    await page.getByRole("button", { name: "Open FV-012" }).click();
    const detail012 = page.getByTestId("deal-detail-FV-012");
    await expect(detail012).toBeVisible();

    const lifecycleChecks = [
      { buttonName: "Mark Sold", sheetTestId: "mark-sold-sheet" },
      { buttonName: "Record Trade", sheetTestId: "record-trade-sheet" },
      { buttonName: "Mark Refunded", sheetTestId: "mark-refunded-sheet" },
    ];

    for (const check of lifecycleChecks) {
      const trigger = detail012.getByRole("button", { name: check.buttonName });
      await trigger.click();
      const sheet = page.getByTestId(check.sheetTestId);
      await expect(sheet).toBeVisible();

      const titleId = await sheet.getAttribute("aria-labelledby");
      expect(titleId).toBeTruthy();
      expect(titleId).not.toBe("fv-sheet-title");
      await expect(sheet.locator(`[id="${titleId}"]`)).toBeVisible();

      const focusInside = await sheet.evaluate((el) =>
        el.contains(document.activeElement)
      );
      expect(focusInside).toBe(true);

      if (check.sheetTestId === "record-trade-sheet") {
        await sheet.getByTestId("record-trade-more-toggle").click();
        const rtFileRing = await page.evaluate(() => {
          const input = document.getElementById("rt-skin-file") as HTMLInputElement | null;
          input?.focus();
          const label = input?.closest("label");
          return label ? window.getComputedStyle(label).boxShadow : "none";
        });
        expect(rtFileRing).not.toBe("none");
      }

      await page.keyboard.press("Escape");
      await expect(sheet).toBeHidden();
      const restored = await trigger.evaluate(
        (el) => document.activeElement === el
      );
      expect(restored).toBe(true);
    }

    // Proof upload trigger focus-within ring + lightbox focus trap & restoration
    await detail012.getByRole("button", { name: /Proof Pack Vault/i }).click();
    const proofFileRing = await detail012.evaluate((root) => {
      const input = root.querySelector<HTMLInputElement>('input[type="file"]');
      input?.focus();
      const label = input?.closest("label");
      return label ? window.getComputedStyle(label).boxShadow : "none";
    });
    expect(proofFileRing).not.toBe("none");

    await detail012.locator('input[type="file"]').setInputFiles({
      name: "verify-proof.png",
      mimeType: "image/png",
      buffer: TINY_PNG,
    });
    const previewTrigger = detail012.getByRole("button", {
      name: "Preview verify-proof.png",
    });
    await previewTrigger.click();
    const lightbox = page.getByTestId("proof-preview-modal");
    await expect(lightbox).toBeVisible();

    const lightboxTitleId = await lightbox.getAttribute("aria-labelledby");
    expect(lightboxTitleId).toBeTruthy();
    await expect(lightbox.locator(`[id="${lightboxTitleId}"]`)).toHaveText(
      "verify-proof.png"
    );
    expect(
      await lightbox.evaluate((el) => el.contains(document.activeElement))
    ).toBe(true);

    await page.keyboard.press("Tab");
    expect(
      await lightbox.evaluate((el) => el.contains(document.activeElement))
    ).toBe(true);

    await page.keyboard.press("Escape");
    await expect(lightbox).toBeHidden();
    expect(
      await previewTrigger.evaluate((el) => document.activeElement === el)
    ).toBe(true);

    expect(consoleErrors).toEqual([]);
  });

  test("honors prefers-reduced-motion on sheets and stock view transitions", async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name.includes("mobile");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/demo");
    await expect(page.getByTestId("stock-cards-grid")).toBeVisible();

    // Cards grid renders with no residual slide transform under reduced motion
    const cardsTransform = await page
      .getByTestId("stock-cards-grid")
      .evaluate((el) => window.getComputedStyle(el).transform);
    expect(cardsTransform).toBe("none");

    // Switching to Compact renders cleanly with no slide transform
    await page.getByRole("button", { name: "Compact" }).click();
    await expect(page.getByTestId("stock-compact-list")).toBeVisible();
    const compactTransform = await page
      .getByTestId("stock-compact-list")
      .evaluate((el) => window.getComputedStyle(el).transform);
    expect(compactTransform).toBe("none");

    // Opening Quick-Add under reduced motion renders immediately without spring offset
    const navScope = isMobile
      ? page.getByTestId("mobile-dock")
      : page.getByTestId("desktop-sidebar");
    const addBtn = isMobile
      ? navScope.getByRole("button", { name: "Add new deal" })
      : navScope.getByRole("button", { name: "Add Deal" });
    await addBtn.click();
    const qaSheet = page.getByTestId("quick-add-sheet");
    await expect(qaSheet).toBeVisible();
    const sheetPanelTransform = await qaSheet
      .locator("div.fv-surface")
      .first()
      .evaluate((el) => window.getComputedStyle(el).transform);
    expect(sheetPanelTransform).toBe("none");
    await page.keyboard.press("Escape");
    await expect(qaSheet).toBeHidden();
  });
});
