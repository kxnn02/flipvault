import { expect, test, type Page } from "@playwright/test";

const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7+X3cAAAAASUVORK5CYII=",
  "base64"
);

async function setDocumentVisibility(page: Page, state: "hidden" | "visible") {
  await page.evaluate((nextState) => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => nextState,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);
}

test.describe("UX Hardening #02 — Deal Detail data safety, privacy boundary & auto-remask", () => {
  test("preserves unsaved edits across proof/owner/link mutations, resets on deal switch, and guards destructive deletes", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.goto("/demo");
    await page.locator("header").getByRole("button", { name: "Reset Demo" }).click();
    await page.locator("header").getByRole("button", { name: "Confirm Reset" }).click();
    await expect(page.getByTestId("deal-card-FV-012")).toBeVisible();

    await page.getByRole("button", { name: "Open FV-012" }).click();
    const detail = page.getByTestId("deal-detail-FV-012");
    await expect(detail).toBeVisible();

    await detail
      .getByRole("button", { name: /Credentials & Listing Details/i })
      .click();
    const saveBtn = detail.getByRole("button", { name: /Save Details/i });
    const highlightInput = detail.locator("#dd-highlight");
    const targetPriceInput = detail.locator("#dd-target-price");

    // Clean initial state
    await expect(saveBtn).toHaveAttribute("data-dirty", "false");
    await expect(detail.getByTestId("unsaved-details-badge")).toHaveCount(0);

    // Type unsaved edits
    await highlightInput.fill("Unsaved Prime + Reaver Draft");
    await targetPriceInput.fill("2799");
    await expect(saveBtn).toHaveAttribute("data-dirty", "true");
    await expect(detail.getByTestId("unsaved-details-badge")).toBeVisible();

    // 1. Upload proof file -> unsaved edits stay intact
    await detail.getByRole("button", { name: /Proof Pack Vault/i }).click();
    await detail.locator('input[type="file"]').setInputFiles({
      name: "safety-proof.png",
      mimeType: "image/png",
      buffer: TINY_PNG,
    });
    await expect(detail).toContainText("safety-proof.png");
    await expect(highlightInput).toHaveValue("Unsaved Prime + Reaver Draft");
    await expect(targetPriceInput).toHaveValue("2799");
    await expect(saveBtn).toHaveAttribute("data-dirty", "true");

    // 2. Add & reorder owner chain -> unsaved edits stay intact
    await detail.getByRole("button", { name: /Owner Chain/i }).click();
    await detail.getByLabel("Owner name").fill("Draft Guard Owner");
    await detail
      .getByLabel("Facebook profile URL")
      .fill("https://fb.com/draft.guard.owner");
    await detail.getByRole("button", { name: "Add", exact: true }).click();
    await expect(detail).toContainText("Draft Guard Owner");
    await expect(highlightInput).toHaveValue("Unsaved Prime + Reaver Draft");
    await expect(targetPriceInput).toHaveValue("2799");

    const moveUpBtn = detail.getByRole("button", { name: "Move owner 2 up" });
    if ((await moveUpBtn.count()) > 0 && (await moveUpBtn.isEnabled())) {
      await moveUpBtn.click();
      await expect(highlightInput).toHaveValue("Unsaved Prime + Reaver Draft");
      await expect(saveBtn).toHaveAttribute("data-dirty", "true");
    }

    // 3. Create & revoke 24h share link (2-step) -> unsaved edits stay intact
    await detail.getByRole("button", { name: "24h Link" }).click();
    await expect(detail.getByTestId("active-share-link-bar")).toBeVisible();
    await detail.getByRole("button", { name: "Revoke" }).click();
    await detail.getByRole("button", { name: "Confirm Revoke" }).click();
    await expect(detail.getByTestId("active-share-link-bar")).toHaveCount(0);
    await expect(highlightInput).toHaveValue("Unsaved Prime + Reaver Draft");
    await expect(targetPriceInput).toHaveValue("2799");
    await expect(saveBtn).toHaveAttribute("data-dirty", "true");

    // 4. Two-step confirmation for deleting proof file (cancel keeps it, confirm deletes it)
    await detail.getByRole("button", { name: "Delete safety-proof.png" }).click();
    await expect(detail).toContainText("safety-proof.png");
    const confirmProofBtn = detail.getByRole("button", {
      name: "Confirm delete safety-proof.png",
    });
    await expect(confirmProofBtn).toBeVisible();
    await confirmProofBtn
      .locator("..")
      .getByRole("button", { name: "Cancel" })
      .click();
    await expect(detail).toContainText("safety-proof.png");

    await detail.getByRole("button", { name: "Delete safety-proof.png" }).click();
    await detail
      .getByRole("button", { name: "Confirm delete safety-proof.png" })
      .click();
    await expect(detail).not.toContainText("safety-proof.png");
    await expect(highlightInput).toHaveValue("Unsaved Prime + Reaver Draft");

    // 5. Two-step confirmation for removing owner-chain entry (cancel keeps it, confirm removes it)
    const draftOwnerRow = detail
      .locator("div")
      .filter({ hasText: "Draft Guard Owner" })
      .filter({ has: page.getByRole("button", { name: /^Remove owner \d+$/ }) })
      .last();
    await draftOwnerRow.getByRole("button", { name: /^Remove owner \d+$/ }).click();
    const confirmOwnerBtn = detail.getByRole("button", {
      name: /^Confirm remove owner \d+$/,
    });
    await expect(confirmOwnerBtn).toBeVisible();
    await confirmOwnerBtn
      .locator("..")
      .getByRole("button", { name: "Cancel" })
      .click();
    await expect(detail).toContainText("Draft Guard Owner");

    await draftOwnerRow.getByRole("button", { name: /^Remove owner \d+$/ }).click();
    await detail.getByRole("button", { name: /^Confirm remove owner \d+$/ }).click();
    await expect(detail).not.toContainText("Draft Guard Owner");
    await expect(highlightInput).toHaveValue("Unsaved Prime + Reaver Draft");

    // 6. Switching to a different deal in-place (via Capital Cycle Lineage) cleanly resets the form
    await detail.getByTestId("lineage-hop-FV-008").click();
    const detail008 = page.getByTestId("deal-detail-FV-008");
    await expect(detail008).toBeVisible();
    await detail008
      .getByRole("button", { name: /Credentials & Listing Details/i })
      .click();
    await expect(detail008.locator("#dd-highlight")).not.toHaveValue(
      "Unsaved Prime + Reaver Draft"
    );
    await expect(
      detail008.getByRole("button", { name: /Save Details/i })
    ).toHaveAttribute("data-dirty", "false");

    expect(consoleErrors).toEqual([]);
  });

  test("visually separates public vs private handover in Light and Dark modes and preserves field-visibility boundary", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/demo");
    await page.locator("header").getByRole("button", { name: "Reset Demo" }).click();
    await page.locator("header").getByRole("button", { name: "Confirm Reset" }).click();
    await page.getByRole("button", { name: "Open FV-012" }).click();

    const detail = page.getByTestId("deal-detail-FV-012");
    const publicGroup = detail.getByTestId("handover-public-group");
    const privateGroup = detail.getByTestId("handover-private-group");

    await expect(publicGroup).toContainText("Public · Safe to share");
    await expect(publicGroup.getByRole("button", { name: "FB Post" })).toBeVisible();
    await expect(publicGroup.getByRole("button", { name: "ZIP Pack" })).toBeVisible();
    await expect(publicGroup.getByRole("button", { name: "24h Link" })).toBeVisible();

    await expect(privateGroup).toContainText("Private · Credentials");
    await expect(privateGroup.getByRole("button", { name: "MM Text" })).toBeVisible();

    // Distinct semantic tint in Light mode
    const lightPublicBg = await publicGroup.evaluate(
      (el) => window.getComputedStyle(el).backgroundColor
    );
    const lightPrivateBg = await privateGroup.evaluate(
      (el) => window.getComputedStyle(el).backgroundColor
    );
    expect(lightPrivateBg).not.toBe(lightPublicBg);

    // Distinct semantic tint in Dark mode
    await page.getByRole("button", { name: /Switch to dark mode/i }).click();
    const darkPublicBg = await publicGroup.evaluate(
      (el) => window.getComputedStyle(el).backgroundColor
    );
    const darkPrivateBg = await privateGroup.evaluate(
      (el) => window.getComputedStyle(el).backgroundColor
    );
    expect(darkPrivateBg).not.toBe(darkPublicBg);

    // Field-visibility boundary preserved
    await publicGroup.getByRole("button", { name: "FB Post" }).click();
    const fbClip = (
      await page.evaluate(() => navigator.clipboard.readText())
    ).replace(/\r\n/g, "\n");
    expect(fbClip).toBe(
      [
        "Account #12",
        "FS ₱2,150 / FT",
        "",
        "WTR: ✅ | RECEIPTS: ✅ | CLEAN PREMIER: ✅",
        "",
        "Via Group Admin MIDMAN Only",
      ].join("\n")
    );
    expect(fbClip).not.toContain("val_kuro92");
    expect(fbClip).not.toContain("ken.hold03@gmail.com");
    expect(fbClip).not.toContain("₱1,400");
    expect(fbClip).not.toContain("Ascendant 1");
    expect(fbClip).not.toContain("Kuronami");

    await privateGroup.getByRole("button", { name: "MM Text" }).click();
    const mmClip = (
      await page.evaluate(() => navigator.clipboard.readText())
    ).replace(/\r\n/g, "\n");
    expect(mmClip).toBe(
      [
        "username: val_kuro92",
        "1st owner: https://fb.com/owner.first.demo",
        "2nd owner: https://fb.com/seller.second.demo",
        "3rd owner: https://fb.com/seller.demo",
        "mm used: https://fb.com/mm.marco.demo",
      ].join("\n\n")
    );
    expect(mmClip).not.toContain("WTR:");
    expect(mmClip).not.toContain("List of owners");
    expect(mmClip).not.toContain("(current)");
    expect(mmClip).not.toContain("FV-012");
    expect(mmClip).not.toContain("ken.hold03@gmail.com");
    expect(mmClip).not.toContain("₱1,400");
  });

  test("auto-remasks revealed usernames on timeout, visibilitychange, and navigation, and keeps cost-editor username locked", async ({
    page,
  }) => {
    await page.clock.install();
    await page.goto("/demo");
    await page.locator("header").getByRole("button", { name: "Reset Demo" }).click();
    await page.locator("header").getByRole("button", { name: "Confirm Reset" }).click();
    await page.getByRole("button", { name: "Open FV-012" }).click();

    const detail = page.getByTestId("deal-detail-FV-012");
    await expect(detail).toBeVisible();

    // 1. Reveal -> auto-remasks after 25s inactivity timeout
    await detail.getByRole("button", { name: "Reveal username for FV-012" }).click();
    await expect(
      detail.getByRole("button", { name: "Hide username for FV-012" })
    ).toContainText("val_kuro92");

    await page.clock.runFor(25_500);
    await expect(
      detail.getByRole("button", { name: "Reveal username for FV-012" })
    ).toContainText("va••••92");

    // 2. Reveal -> immediately re-masks when page becomes hidden (visibilitychange)
    await detail.getByRole("button", { name: "Reveal username for FV-012" }).click();
    await expect(
      detail.getByRole("button", { name: "Hide username for FV-012" })
    ).toContainText("val_kuro92");

    await setDocumentVisibility(page, "hidden");
    await expect(
      detail.getByRole("button", { name: "Reveal username for FV-012" })
    ).toContainText("va••••92");
    await setDocumentVisibility(page, "visible");

    // 3. Reveal -> re-masks when navigating away
    await detail.getByRole("button", { name: "Reveal username for FV-012" }).click();
    await expect(
      detail.getByRole("button", { name: "Hide username for FV-012" })
    ).toContainText("val_kuro92");
    await detail.getByRole("button", { name: "Back" }).click();
    await page.getByRole("button", { name: "Open FV-012" }).click();
    await expect(
      detail.getByRole("button", { name: "Reveal username for FV-012" })
    ).toContainText("va••••92");

    // 4. Opening cost editor keeps login_username masked until unlocked, re-locks on timeout & visibilitychange
    await detail
      .getByRole("button", { name: /Credentials & Listing Details/i })
      .click();
    await detail
      .getByRole("button", { name: /Edit username, costs & fees/i })
      .click();
    const costEditor = detail.getByTestId("deal-cost-editor");
    await expect(costEditor).toBeVisible();
    await expect(costEditor.getByTestId("cost-editor-username-locked")).toContainText(
      "va••••92"
    );
    await expect(costEditor).not.toContainText("val_kuro92");
    await expect(costEditor.locator("#dd-login-username")).toHaveCount(0);

    await costEditor.getByRole("button", { name: "Unlock username" }).click();
    await expect(costEditor.locator("#dd-login-username")).toHaveValue("val_kuro92");
    await page.clock.runFor(25_500);
    await expect(costEditor.getByTestId("cost-editor-username-locked")).toBeVisible();

    await costEditor.getByRole("button", { name: "Unlock username" }).click();
    await expect(costEditor.locator("#dd-login-username")).toHaveValue("val_kuro92");
    await setDocumentVisibility(page, "hidden");
    await expect(costEditor.getByTestId("cost-editor-username-locked")).toBeVisible();
    await expect(costEditor.locator("#dd-login-username")).toHaveCount(0);
  });
});
