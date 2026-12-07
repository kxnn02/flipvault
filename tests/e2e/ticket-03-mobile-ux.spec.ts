import { expect, test } from "@playwright/test";

test.describe("Field Polish #03 — Live Browser Verification", () => {
  test("verifies URL reload sync, in-app Back without loop, scroll lock, proof lightbox, native Web Share, and /p/[token]", async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name.includes("mobile");
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    // Stub navigator.canShare + navigator.share before navigation to verify Web Share wiring
    await page.addInitScript(() => {
      const sharedCalls: Array<{ title?: string; fileNames: string[] }> = [];
      (window as unknown as { __fvSharedCalls?: typeof sharedCalls }).__fvSharedCalls =
        sharedCalls;
      Object.defineProperty(navigator, "canShare", {
        configurable: true,
        value: (data?: ShareData) =>
          Boolean(data?.files && data.files.length > 0),
      });
      Object.defineProperty(navigator, "share", {
        configurable: true,
        value: async (data?: ShareData) => {
          sharedCalls.push({
            title: data?.title,
            fileNames: (data?.files ?? []).map((f) => f.name),
          });
        },
      });
    });

    await page.goto("/demo");
    await page.locator("header").getByRole("button", { name: "Reset Demo" }).click();
    await page.locator("header").getByRole("button", { name: "Confirm Reset" }).click();
    await expect(page.getByTestId("deal-card-FV-012")).toBeVisible();

    // 1. Open FV-012 -> URL syncs -> Reload preserves FV-012
    await page.getByRole("button", { name: "Open FV-012" }).click();
    const detail012 = page.getByTestId("deal-detail-FV-012");
    await expect(detail012).toBeVisible();
    await expect(page).toHaveURL(/\/demo\?tab=stock&deal=fv-012/);

    await page.reload();
    await expect(page.getByTestId("deal-detail-FV-012")).toBeVisible();
    await expect(page).toHaveURL(/\/demo\?tab=stock&deal=fv-012/);

    // 2. Owner Chain link is clickable with target=_blank & rel=noopener noreferrer
    await detail012.getByRole("button", { name: /Owner Chain/i }).click();
    const detailOwnerLink = detail012.locator('a[href^="https://"]').first();
    await expect(detailOwnerLink).toHaveAttribute("target", "_blank");
    await expect(detailOwnerLink).toHaveAttribute("rel", "noopener noreferrer");

    // 3. Upload PNG -> Lightbox opens & locks body scroll -> Esc closes & restores scroll
    await detail012.getByRole("button", { name: /Proof Pack Vault/i }).click();
    const tinyPng = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7+X3cAAAAASUVORK5CYII=",
      "base64"
    );
    await detail012.locator('input[type="file"]').setInputFiles({
      name: "verify-proof.png",
      mimeType: "image/png",
      buffer: tinyPng,
    });
    await detail012
      .getByRole("button", { name: "Preview verify-proof.png" })
      .click();
    await expect(page.getByTestId("proof-preview-modal")).toBeVisible();
    expect(
      await page.evaluate(() => document.body.style.overflow)
    ).toBe("hidden");
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("proof-preview-modal")).toBeHidden();
    expect(
      await page.evaluate(() => document.body.style.overflow)
    ).toBe("");

    // 4. Native Web Share button appears when canShare({ files }) is true & shares untouched files
    const shareBtn = detail012.getByTestId("share-proofs-button");
    await expect(shareBtn).toBeVisible();
    await shareBtn.click();
    await expect(page.getByRole("status")).toContainText(/Shared \d+ proof file/);
    const sharedCalls = await page.evaluate(
      () =>
        (
          window as unknown as {
            __fvSharedCalls?: Array<{ title?: string; fileNames: string[] }>;
          }
        ).__fvSharedCalls ?? []
    );
    expect(sharedCalls).toHaveLength(1);
    expect(sharedCalls[0].fileNames).toContain("verify-proof.png");

    // 5. In-app Back returns cleanly to In Stock without creating a Back-swipe loop
    await detail012.getByRole("button", { name: "Back" }).click();
    await expect(detail012).toBeHidden();
    await expect(page.getByTestId("deal-card-FV-012")).toBeVisible();
    await expect(page).toHaveURL(/\/demo$/);

    // Re-open FV-012, click in-app Back, confirm history didn't push a duplicate /demo
    await page.getByRole("button", { name: "Open FV-012" }).click();
    await expect(detail012).toBeVisible();
    await detail012.getByRole("button", { name: "Back" }).click();
    await expect(detail012).toBeHidden();
    await expect(page).toHaveURL(/\/demo$/);

    // 6. DraggableSheet locks body scroll while open and restores on close
    const navScope = isMobile
      ? page.getByTestId("mobile-dock")
      : page.getByTestId("desktop-sidebar");
    const addBtn = isMobile
      ? navScope.getByRole("button", { name: "Add new deal" })
      : navScope.getByRole("button", { name: "Add Deal" });
    await addBtn.click();
    await expect(page.getByTestId("quick-add-sheet")).toBeVisible();
    expect(
      await page.evaluate(() => document.body.style.overflow)
    ).toBe("hidden");
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("quick-add-sheet")).toBeHidden();
    expect(
      await page.evaluate(() => document.body.style.overflow)
    ).toBe("");

    // 7. /p/demo-fv-012 dynamic countdown, clickable Owner Chain, zero overflow
    await page.goto("/p/demo-fv-012");
    await expect(page.getByTestId("public-proof-expiry")).toHaveText(
      /Expires in \d+h|<1h left/
    );
    const publicOwnerLink = page
      .getByTestId("public-proof-page")
      .locator('a[href^="https://"]')
      .first();
    await expect(publicOwnerLink).toHaveAttribute("target", "_blank");
    await expect(publicOwnerLink).toHaveAttribute(
      "rel",
      "noopener noreferrer"
    );

    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth
    );
    expect(overflow).toBe(false);
    expect(consoleErrors).toEqual([]);
  });
});
