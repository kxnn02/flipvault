import { expect, test } from "@playwright/test";

test.describe("Configurable Current Owner FB URL in Settings & MM handover", () => {
  test("edits Current Owner FB URL, updates MM text immediately, handles blank omission + toast, and rejects invalid URLs", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto("/demo");
    await page.locator("header").getByRole("button", { name: "Reset Demo" }).click();
    await page.locator("header").getByRole("button", { name: "Confirm Reset" }).click();

    // Navigate to Settings
    await page.getByRole("button", { name: "Settings" }).first().click();
    const urlInput = page.getByLabel("Current Owner FB URL");
    await expect(urlInput).toHaveValue("https://fb.com/seller.demo");

    // 1. Reject invalid non-HTTPS URL with inline aria-invalid / aria-describedby error
    await urlInput.fill("http://fb.com/insecure.seller");
    await page.getByRole("button", { name: "Save Settings" }).click();
    await expect(urlInput).toHaveAttribute("aria-invalid", "true");
    await expect(
      page.getByText("Current Owner FB URL must be a valid https:// URL.")
    ).toBeVisible();

    // 2. Save a valid custom HTTPS URL
    const customUrl = "https://www.facebook.com/custom.seller.e2e";
    await urlInput.fill(customUrl);
    await page.getByRole("button", { name: "Save Settings" }).click();
    await expect(urlInput).toHaveAttribute("aria-invalid", "false");
    await expect(page.getByText("Settings saved")).toBeVisible();

    // Verify MM text immediately uses the custom URL
    await page.getByRole("button", { name: "Stock" }).first().click();
    await page.getByRole("button", { name: "Open FV-012" }).click();
    await page.getByRole("button", { name: "MM Text" }).click();
    const customClip = (
      await page.evaluate(() => navigator.clipboard.readText())
    ).replace(/\r\n/g, "\n");
    expect(customClip).toBe(
      [
        "username: val_kuro92",
        "1st owner: https://fb.com/owner.first.demo",
        "2nd owner: https://fb.com/seller.second.demo",
        `3rd owner: ${customUrl}`,
        "mm used: https://fb.com/mm.marco.demo",
      ].join("\n\n")
    );
    expect(customClip).not.toContain("List of owners");
    expect(customClip).not.toContain("(current)");

    // 3. Clear the URL in Settings -> MM text omits seller line and shows tip toast
    await page.getByRole("button", { name: "Settings" }).first().click();
    await urlInput.fill("");
    await page.getByRole("button", { name: "Save Settings" }).click();
    await expect(page.getByText("Settings saved")).toBeVisible();

    await page.getByRole("button", { name: "Stock" }).first().click();
    await page.getByRole("button", { name: "Open FV-012" }).click();
    await page.getByRole("button", { name: "MM Text" }).click();
    const blankClip = (
      await page.evaluate(() => navigator.clipboard.readText())
    ).replace(/\r\n/g, "\n");
    expect(blankClip).toBe(
      [
        "username: val_kuro92",
        "1st owner: https://fb.com/owner.first.demo",
        "2nd owner: https://fb.com/seller.second.demo",
        "mm used: https://fb.com/mm.marco.demo",
      ].join("\n\n")
    );
    expect(blankClip).not.toContain(customUrl);
    expect(blankClip).not.toContain("(current)");
    await expect(
      page.getByText(
        /set Current Owner FB URL in Settings to auto-append your profile link/i
      )
    ).toBeVisible();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
