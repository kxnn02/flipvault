import { expect, test } from "@playwright/test";

test.describe("Acquisition Middleman picker & Clean Provenance MM Handover", () => {
  test("assigns via 1-tap Saved Middleman chip, saves custom HTTPS URL, rejects non-HTTPS, clears cleanly, and persists across reload", async ({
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

    await page.getByRole("button", { name: "Open FV-012" }).click();
    const detail = page.getByTestId("deal-detail-FV-012");
    await expect(detail).toBeVisible();

    // Expand Owner Chain section
    await detail
      .getByRole("button", { name: /Owner Chain \(1st Owner/i })
      .click();
    const mmSection = detail.getByTestId("acquisition-mm-section");
    await expect(mmSection).toBeVisible();

    const marcoChip = mmSection.getByRole("button", {
      name: "Admin Marco MM",
      exact: true,
    });
    const trixieChip = mmSection.getByRole("button", {
      name: "Admin Trixie MM",
      exact: true,
    });
    const urlInput = mmSection.getByLabel("Acquisition Middleman FB URL");

    // Seeded state: Admin Marco MM is selected
    await expect(marcoChip).toHaveAttribute("aria-pressed", "true");
    await expect(trixieChip).toHaveAttribute("aria-pressed", "false");
    await expect(urlInput).toHaveValue("https://fb.com/mm.marco.demo");
    await expect(
      mmSection.getByRole("link", {
        name: "Open saved acquisition middleman profile",
      })
    ).toHaveAttribute("href", "https://fb.com/mm.marco.demo");

    // 1. 1-tap switch to Admin Trixie MM chip -> saves immediately & updates MM text
    await trixieChip.click();
    await expect(trixieChip).toHaveAttribute("aria-pressed", "true");
    await expect(marcoChip).toHaveAttribute("aria-pressed", "false");
    await expect(urlInput).toHaveValue("https://fb.com/mm.trixie.demo");

    await detail.getByRole("button", { name: "MM text", exact: true }).click();
    const trixieClip = (
      await page.evaluate(() => navigator.clipboard.readText())
    ).replace(/\r\n/g, "\n");
    expect(trixieClip).toBe(
      [
        "username: val_kuro92",
        "1st owner: https://fb.com/owner.first.demo",
        "2nd owner: https://fb.com/seller.second.demo",
        "3rd owner: https://fb.com/seller.demo",
        "mm used: https://fb.com/mm.trixie.demo",
      ].join("\n\n")
    );

    // 2. Reject non-HTTPS URL with aria-invalid, aria-describedby, and focus
    await urlInput.fill("http://facebook.com/insecure.mm");
    await mmSection.getByRole("button", { name: "Save", exact: true }).click();
    await expect(urlInput).toHaveAttribute("aria-invalid", "true");
    await expect(urlInput).toHaveAttribute(
      "aria-describedby",
      "dd-acquisition-mm-url-error"
    );
    await expect(urlInput).toBeFocused();
    await expect(
      mmSection.getByTestId("acquisition-mm-url-error")
    ).toContainText("https://");

    // 3. Save a custom HTTPS URL -> persists across reload & appears in MM text
    const customMmUrl = "https://www.facebook.com/share/1EvFQpsZbt/";
    await urlInput.fill(customMmUrl);
    await mmSection.getByRole("button", { name: "Save", exact: true }).click();
    await expect(trixieChip).toHaveAttribute("aria-pressed", "false");
    await expect(
      mmSection.getByRole("link", {
        name: "Open saved acquisition middleman profile",
      })
    ).toHaveAttribute("href", customMmUrl);

    await page.reload({ waitUntil: "networkidle" });
    const reloadedDetail = page.getByTestId("deal-detail-FV-012");
    await expect(reloadedDetail).toBeVisible();
    await reloadedDetail
      .getByRole("button", { name: "MM text", exact: true })
      .click();
    const customClip = (
      await page.evaluate(() => navigator.clipboard.readText())
    ).replace(/\r\n/g, "\n");
    expect(customClip).toBe(
      [
        "username: val_kuro92",
        "1st owner: https://fb.com/owner.first.demo",
        "2nd owner: https://fb.com/seller.second.demo",
        "3rd owner: https://fb.com/seller.demo",
        `mm used: ${customMmUrl}`,
      ].join("\n\n")
    );

    // Check overflow in Light & Dark modes while Owner Chain is expanded
    await reloadedDetail
      .getByRole("button", { name: /Owner Chain \(1st Owner/i })
      .click();
    const lightOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(lightOverflow).toBe(false);

    await page
      .getByRole("button", { name: /Switch to Dark Mode/i })
      .first()
      .click();
    const darkOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(darkOverflow).toBe(false);

    // 4. Clear back to empty -> MM text omits mm used: & reload keeps it empty
    const reloadedMmSection = reloadedDetail.getByTestId(
      "acquisition-mm-section"
    );
    await reloadedMmSection
      .getByRole("button", { name: "Clear acquisition middleman" })
      .click();
    await expect(
      reloadedMmSection.getByLabel("Acquisition Middleman FB URL")
    ).toHaveValue("");

    await reloadedDetail
      .getByRole("button", { name: "MM text", exact: true })
      .click();
    const clearedClip = (
      await page.evaluate(() => navigator.clipboard.readText())
    ).replace(/\r\n/g, "\n");
    expect(clearedClip).toBe(
      [
        "username: val_kuro92",
        "1st owner: https://fb.com/owner.first.demo",
        "2nd owner: https://fb.com/seller.second.demo",
        "3rd owner: https://fb.com/seller.demo",
      ].join("\n\n")
    );
    expect(clearedClip).not.toContain("mm used:");

    // Reload after clearing to prove blank persistence across reload
    await page.reload({ waitUntil: "networkidle" });
    const postClearDetail = page.getByTestId("deal-detail-FV-012");
    await expect(postClearDetail).toBeVisible();
    await postClearDetail
      .getByRole("button", { name: /Owner Chain \(1st Owner/i })
      .click();
    const postClearMmSection = postClearDetail.getByTestId(
      "acquisition-mm-section"
    );
    await expect(
      postClearMmSection.getByLabel("Acquisition Middleman FB URL")
    ).toHaveValue("");

    // 5. Exercise tapping an active chip (aria-pressed="true") to toggle-clear it
    const postClearMarcoChip = postClearMmSection.getByRole("button", {
      name: "Admin Marco MM",
      exact: true,
    });
    await postClearMarcoChip.click();
    await expect(postClearMarcoChip).toHaveAttribute("aria-pressed", "true");
    await postClearMarcoChip.click();
    await expect(postClearMarcoChip).toHaveAttribute("aria-pressed", "false");
    await expect(
      postClearMmSection.getByLabel("Acquisition Middleman FB URL")
    ).toHaveValue("");

    // Confirm FV-012 remains Proof ready (no Missing setup / Needs Attention)
    await postClearDetail
      .getByRole("button", { name: "Back", exact: true })
      .click();
    await expect(page.getByTestId("deal-card-FV-012")).toContainText(
      "Proof ready"
    );

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
