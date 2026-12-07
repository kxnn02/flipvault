import { expect, test } from "@playwright/test";

test.describe("Ticket #03: Destructive confirmations, Deal Detail wrapping & labels", () => {
  test("guards Settings Reset Demo with 2-step confirmation and exposes Proof Storage Meter progressbar semantics", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.goto("/demo");
    await expect(page.getByRole("heading", { name: "In Stock" })).toBeVisible();

    // Navigate to Settings and mutate Budget Cap so we can prove Cancel preserves edits and Confirm Reset restores defaults
    await page.getByRole("button", { name: "Settings" }).first().click();
    await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();

    // Proof Storage Meter exposes progressbar semantics
    const progressbar = page.locator("main").getByRole("progressbar", {
      name: /Proof storage usage/i,
    });
    await expect(progressbar).toBeVisible();
    await expect(progressbar).toHaveAttribute("aria-valuemin", "0");
    await expect(progressbar).toHaveAttribute("aria-valuemax", "100");
    const valueNow = Number(await progressbar.getAttribute("aria-valuenow"));
    expect(Number.isFinite(valueNow)).toBe(true);
    expect(valueNow).toBeGreaterThanOrEqual(0);
    expect(valueNow).toBeLessThanOrEqual(100);

    // Save a modified Budget Cap
    const budgetInput = page.getByLabel(/Budget Cap/i);
    await budgetInput.fill("7777");
    await page.getByRole("button", { name: "Save Settings" }).click();
    await expect(budgetInput).toHaveValue("7777");

    // 2-step Reset Demo inside Settings: Cancel keeps modified settings
    const main = page.locator("main");
    await main.getByRole("button", { name: "Reset Demo" }).click();
    const confirmResetBtn = main.getByRole("button", { name: "Confirm Reset" });
    await expect(confirmResetBtn).toBeVisible();

    // Verify destructive red styling on Confirm Reset
    const confirmStyles = await confirmResetBtn.evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        color: style.color,
        backgroundColor: style.backgroundColor,
      };
    });
    expect(confirmStyles.color).not.toBe(confirmStyles.backgroundColor);

    await main.getByRole("button", { name: "Cancel" }).click();
    await expect(confirmResetBtn).toHaveCount(0);
    await expect(budgetInput).toHaveValue("7777");

    // Confirm Reset restores default 5000 budget cap and persists after reload
    await main.getByRole("button", { name: "Reset Demo" }).click();
    await main.getByRole("button", { name: "Confirm Reset" }).click();
    await expect(page.getByRole("heading", { name: "In Stock" })).toBeVisible();

    await page.getByRole("button", { name: "Settings" }).first().click();
    await expect(page.getByLabel(/Budget Cap/i)).toHaveValue("5000");

    await page.reload();
    await page.getByRole("button", { name: "Settings" }).first().click();
    await expect(page.getByLabel(/Budget Cap/i)).toHaveValue("5000");

    expect(consoleErrors).toEqual([]);
  });

  test("guards Deal Detail 24h link Revoke with 2-step confirmation, shows visible Owner Chain labels, and wraps long Owner Chain & Proof Pack text", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.goto("/demo");
    await page.getByTestId("deal-card-FV-012").getByRole("button", { name: "Open FV-012" }).click();
    const detail = page.getByTestId("deal-detail-FV-012");
    await expect(detail).toBeVisible();

    // 1. Create active 24h share link and verify 2-step Revoke (Cancel keeps it, Confirm Revoke removes it & persists)
    await detail.getByRole("button", { name: "24h Link" }).click();
    const shareBar = detail.getByTestId("active-share-link-bar");
    await expect(shareBar).toBeVisible();

    await shareBar.getByRole("button", { name: "Revoke" }).click();
    const confirmRevokeBtn = shareBar.getByRole("button", {
      name: "Confirm Revoke",
    });
    await expect(confirmRevokeBtn).toBeVisible();
    await shareBar.getByRole("button", { name: "Cancel" }).click();
    await expect(confirmRevokeBtn).toHaveCount(0);
    await expect(shareBar).toBeVisible();

    await shareBar.getByRole("button", { name: "Revoke" }).click();
    await confirmRevokeBtn.click();
    await expect(shareBar).toHaveCount(0);

    // Reload (URL query stays on FV-012) and verify revoked link stays absent
    await page.reload();
    await expect(detail).toBeVisible();
    await expect(detail.getByTestId("active-share-link-bar")).toHaveCount(0);

    // 2. Owner Chain visible labels (not sr-only) and realistic example placeholders
    await detail.getByRole("button", { name: /Owner Chain/i }).click();
    const ownerSection = detail.getByTestId("owner-chain-section");

    for (const labelText of ["Owner name", "Facebook profile URL", "Owner note"]) {
      const label = ownerSection.locator("label", { hasText: labelText });
      await expect(label).toBeVisible();
      const box = await label.boundingBox();
      expect(box, `${labelText} label box`).not.toBeNull();
      expect(box!.width).toBeGreaterThan(20);
      expect(box!.height).toBeGreaterThan(10);
    }

    await expect(ownerSection.getByLabel("Owner name")).toHaveAttribute(
      "placeholder",
      /^e\.g\./
    );
    await expect(ownerSection.getByLabel("Facebook profile URL")).toHaveAttribute(
      "placeholder",
      /^https:\/\/facebook\.com\//
    );
    await expect(ownerSection.getByLabel("Owner note")).toHaveAttribute(
      "placeholder",
      /^e\.g\./
    );

    // Add a long Owner Chain entry and verify clean wrapping without truncation or horizontal overflow
    const longOwnerName =
      "Alexander_Constantinople_Valorant_Collector_Verified_2026";
    const longOwnerUrl =
      "https://facebook.com/alexander.constantinople.valorant.collector.verified.profile.2026";
    const longOwnerNote =
      "Original creator with full first-receipt PDF, original recovery email history, and MM vouches from three trusted Philippine servers.";

    await ownerSection.getByLabel("Owner name").fill(longOwnerName);
    await ownerSection.getByLabel("Facebook profile URL").fill(longOwnerUrl);
    await ownerSection.getByLabel("Owner note").fill(longOwnerNote);
    await ownerSection.getByRole("button", { name: "Add", exact: true }).click();

    const ownerNameEl = ownerSection.getByText(longOwnerName);
    const ownerNoteEl = ownerSection.getByText(longOwnerNote);
    await expect(ownerNameEl).toBeVisible();
    await expect(ownerNoteEl).toBeVisible();

    const ownerWrapCheck = await ownerNameEl.evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        textOverflow: style.textOverflow,
        whiteSpace: style.whiteSpace,
        overflowWrap: style.overflowWrap,
      };
    });
    expect(ownerWrapCheck.textOverflow).not.toBe("ellipsis");
    expect(ownerWrapCheck.whiteSpace).not.toBe("nowrap");
    expect(ownerWrapCheck.overflowWrap).toBe("break-word");

    // 3. Proof Pack Vault long filename wraps cleanly without truncation
    await detail.getByRole("button", { name: /Proof Pack Vault/i }).click();
    const longProofName =
      "valorant_canva_prime_reaver_oni_showcase_banner_uncompressed_2026_final_v2.png";
    const pngBytes = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "base64"
    );
    await detail.locator('input[type="file"]').setInputFiles({
      name: longProofName,
      mimeType: "image/png",
      buffer: pngBytes,
    });

    const proofNameEl = detail.getByText(longProofName);
    await expect(proofNameEl).toBeVisible();
    const proofWrapCheck = await proofNameEl.evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        textOverflow: style.textOverflow,
        whiteSpace: style.whiteSpace,
        overflowWrap: style.overflowWrap,
      };
    });
    expect(proofWrapCheck.textOverflow).not.toBe("ellipsis");
    expect(proofWrapCheck.whiteSpace).not.toBe("nowrap");
    expect(proofWrapCheck.overflowWrap).toBe("break-word");

    // Zero horizontal overflow on the page
    const noOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
    );
    expect(noOverflow).toBe(true);

    expect(consoleErrors).toEqual([]);
  });
});
