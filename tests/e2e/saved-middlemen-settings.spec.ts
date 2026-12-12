import { expect, test } from "@playwright/test";

test.describe("Saved Middlemen directory in Settings", () => {
  test("supports add, edit, inline validation, two-step remove, empty state, and reload persistence with zero overflow", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto("/demo");
    await page
      .locator("header")
      .getByRole("button", { name: "Reset Demo" })
      .click();
    await page
      .locator("header")
      .getByRole("button", { name: "Confirm Reset" })
      .click();

    await page.getByRole("button", { name: "Settings" }).first().click();
    const section = page.getByTestId("saved-middlemen-section");
    await expect(
      section.getByRole("heading", { level: 2, name: "Saved Middlemen" })
    ).toBeVisible();

    // Seeded synthetic demo middlemen are present
    await expect(section.getByText("Admin Marco MM")).toBeVisible();
    await expect(section.getByText("Admin Trixie MM")).toBeVisible();
    const marcoLink = section.getByRole("link", {
      name: "https://fb.com/mm.marco.demo",
    });
    await expect(marcoLink).toHaveAttribute("target", "_blank");
    await expect(marcoLink).toHaveAttribute("rel", "noopener noreferrer");

    const nameInput = section.getByLabel("Middleman Name");
    const urlInput = section.getByLabel("Middleman FB Profile URL");

    // 1. Blank name + invalid URL validation with aria-invalid / aria-describedby + focus management
    await nameInput.fill("   ");
    await urlInput.fill("http://fb.com/insecure.mm");
    await section.getByRole("button", { name: "Add middleman" }).click();
    await expect(nameInput).toHaveAttribute("aria-invalid", "true");
    await expect(nameInput).toHaveAttribute(
      "aria-describedby",
      "set-mm-name-error"
    );
    await expect(nameInput).toBeFocused();
    await expect(section.getByText("Middleman name is required.")).toBeVisible();
    await expect(urlInput).toHaveAttribute("aria-invalid", "true");
    await expect(urlInput).toHaveAttribute(
      "aria-describedby",
      "set-mm-fb-url-error"
    );

    // Fix name only -> focus moves to invalid URL input
    await nameInput.fill("Admin Kyla MM");
    await section.getByRole("button", { name: "Add middleman" }).click();
    await expect(urlInput).toBeFocused();
    await expect(
      section.getByText("Middleman FB profile URL must be a valid https:// URL.")
    ).toBeVisible();

    // 2. Add valid Saved Middleman without wiping unsaved defaults-form edits
    const budgetCapInput = page.getByLabel("Budget Cap (₱)");
    await budgetCapInput.fill("7500");
    await urlInput.fill("https://www.facebook.com/mm.kyla.very.long.profile.demo");
    await section.getByRole("button", { name: "Add middleman" }).click();
    await expect(page.getByText("Saved middlemen updated")).toBeVisible();
    await expect(section.getByText("Admin Kyla MM")).toBeVisible();
    await expect(budgetCapInput).toHaveValue("7500");
    await expect(nameInput).toHaveValue("");
    await expect(urlInput).toHaveValue("");

    // Zero horizontal overflow in Light and Dark modes while populated with a long URL
    const lightPopulatedOverflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth
    );
    expect(lightPopulatedOverflow).toBe(false);

    await page
      .getByRole("button", { name: /Switch to dark mode/i })
      .first()
      .click();
    const darkPopulatedOverflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth
    );
    expect(darkPopulatedOverflow).toBe(false);
    await page
      .getByRole("button", { name: /Switch to light mode/i })
      .first()
      .click();

    // 3. Edit + Cancel edit, then save real edit
    await section.getByRole("button", { name: "Edit Admin Kyla MM" }).click();
    await expect(nameInput).toHaveValue("Admin Kyla MM");
    await section.getByRole("button", { name: "Cancel edit" }).click();
    await expect(nameInput).toHaveValue("");

    await section.getByRole("button", { name: "Edit Admin Kyla MM" }).click();
    await nameInput.fill("Admin Kyla (Backup)");
    await urlInput.fill("https://fb.com/mm.kyla.backup.demo");
    await section.getByRole("button", { name: "Save middleman" }).click();
    await expect(section.getByText("Admin Kyla (Backup)")).toBeVisible();
    await expect(
      section.getByRole("link", { name: "https://fb.com/mm.kyla.backup.demo" })
    ).toBeVisible();

    // 4. Two-step remove with Cancel then Confirm remove
    await section
      .getByRole("button", { name: "Remove Admin Trixie MM" })
      .click();
    await section.getByRole("button", { name: "Cancel" }).click();
    await expect(section.getByText("Admin Trixie MM")).toBeVisible();

    await section
      .getByRole("button", { name: "Remove Admin Trixie MM" })
      .click();
    await section
      .getByRole("button", { name: "Confirm remove Admin Trixie MM" })
      .click();
    await expect(section.getByText("Admin Trixie MM")).not.toBeVisible();

    // 5. Reload persistence
    await page.reload();
    await page.getByRole("button", { name: "Settings" }).first().click();
    const reloadedSection = page.getByTestId("saved-middlemen-section");
    await expect(reloadedSection.getByText("Admin Marco MM")).toBeVisible();
    await expect(reloadedSection.getByText("Admin Kyla (Backup)")).toBeVisible();
    await expect(
      reloadedSection.getByText("Admin Trixie MM")
    ).not.toBeVisible();

    // 6. Remove remaining entries -> empty state renders cleanly
    await reloadedSection
      .getByRole("button", { name: "Remove Admin Marco MM" })
      .click();
    await reloadedSection
      .getByRole("button", { name: "Confirm remove Admin Marco MM" })
      .click();
    await reloadedSection
      .getByRole("button", { name: "Remove Admin Kyla (Backup)" })
      .click();
    await reloadedSection
      .getByRole("button", { name: "Confirm remove Admin Kyla (Backup)" })
      .click();
    await expect(
      reloadedSection.getByText(/No saved middlemen yet/i)
    ).toBeVisible();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
