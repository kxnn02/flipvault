import { expect, test } from "@playwright/test";

test.describe("Active Backlog #04: Route focus/titles, dual live regions, form validation linkage & headings", () => {
  test("updates document.title and focuses #workspace-main on tab and Deal Detail transitions without disrupting initial load", async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name.includes("mobile");
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.goto("/demo");
    await expect(page.getByRole("heading", { name: "In Stock" })).toBeVisible();
    await expect(page).toHaveTitle(/FlipVault$/);

    // Initial page load does not focus #workspace-main
    const initialFocusedId = await page.evaluate(
      () => document.activeElement?.id ?? document.activeElement?.tagName
    );
    expect(initialFocusedId).not.toBe("workspace-main");

    const navScope = isMobile
      ? page.getByTestId("mobile-dock")
      : page.getByTestId("desktop-sidebar");

    const tabSteps = [
      { buttonName: /^Overview$/, heading: "Overview", title: "Overview — FlipVault" },
      { buttonName: /^History$/, heading: "History", title: "History — FlipVault" },
      { buttonName: /^Settings$/, heading: "Settings", title: "Settings — FlipVault" },
      {
        buttonName: isMobile ? /^Stock$/ : /^In Stock\b/,
        heading: "In Stock",
        title: "In Stock — FlipVault",
      },
    ];

    for (const step of tabSteps) {
      await navScope.getByRole("button", { name: step.buttonName }).click();
      await expect(page.getByRole("heading", { name: step.heading })).toBeVisible();
      await expect(page).toHaveTitle(step.title);
      await expect(page.locator("#workspace-main")).toBeFocused();
    }

    // Open Deal Detail -> updates title to FV-012 and focuses #workspace-main
    await page
      .getByTestId("deal-card-FV-012")
      .getByRole("button", { name: "Open FV-012" })
      .click();
    await expect(page.getByTestId("deal-detail-FV-012")).toBeVisible();
    await expect(page).toHaveTitle("FV-012 — FlipVault");
    await expect(page.locator("#workspace-main")).toBeFocused();

    // Back button -> restores In Stock title and focuses #workspace-main
    await page
      .getByTestId("deal-detail-FV-012")
      .getByRole("button", { name: "Back" })
      .click();
    await expect(page.getByRole("heading", { name: "In Stock" })).toBeVisible();
    await expect(page).toHaveTitle("In Stock — FlipVault");
    await expect(page.locator("#workspace-main")).toBeFocused();

    expect(consoleErrors).toEqual([]);
  });

  test("keeps separate polite status and assertive alert live regions permanently mounted across info and error toasts", async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name.includes("mobile");
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.goto("/demo");
    const shell = page.getByTestId("workspace-shell");
    const statusRegion = shell.locator('[role="status"][aria-live="polite"]');
    const alertRegion = shell.locator('[role="alert"][aria-live="assertive"]');

    // Both regions are permanently mounted in the DOM before any toast appears
    await expect(statusRegion).toHaveCount(1);
    await expect(alertRegion).toHaveCount(1);
    await expect(page.getByTestId("workspace-toast")).toHaveCount(0);

    // Info toast renders inside statusRegion; alertRegion stays mounted and empty
    const navScope = isMobile
      ? page.getByTestId("mobile-dock")
      : page.getByTestId("desktop-sidebar");
    await navScope.getByRole("button", { name: "Settings", exact: true }).click();
    await page.getByRole("button", { name: "Save settings", exact: true }).click();

    await expect(statusRegion.getByTestId("workspace-toast")).toHaveText(
      "Settings saved"
    );
    await expect(alertRegion).toBeEmpty();
    await expect(statusRegion).toHaveCount(1);
    await expect(alertRegion).toHaveCount(1);

    // Error toast renders inside alertRegion; statusRegion stays mounted and empty
    await navScope
      .getByRole("button", { name: isMobile ? /^Stock$/ : /^In Stock\b/ })
      .click();
    await page
      .getByTestId("deal-card-FV-012")
      .getByRole("button", { name: "Open FV-012" })
      .click();
    const detail = page.getByTestId("deal-detail-FV-012");
    await detail.getByRole("button", { name: /Proof Pack Vault/i }).click();
    await detail.locator('input[type="file"]').setInputFiles({
      name: "bad.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("invalid"),
    });

    await expect(alertRegion.getByTestId("workspace-toast")).toBeVisible();
    await expect(statusRegion).toBeEmpty();
    await alertRegion
      .getByRole("button", { name: "Dismiss error notification" })
      .click();
    await expect(page.getByTestId("workspace-toast")).toHaveCount(0);

    expect(consoleErrors).toEqual([]);
  });

  test("marks invalid inputs with aria-invalid, links aria-describedby, and focuses the first invalid input across Quick Add, Mark Sold, and Deal Detail", async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name.includes("mobile");
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.goto("/demo");

    // 1. Quick Add: invalid buy price focuses #qa-buy-price with aria-invalid & aria-describedby
    const addBtn = isMobile
      ? page.getByTestId("mobile-dock").getByRole("button", { name: "Add new deal" })
      : page.getByTestId("desktop-sidebar").getByRole("button", { name: "Add deal" });
    await addBtn.click();
    const qaSheet = page.getByTestId("quick-add-sheet");
    await expect(qaSheet).toBeVisible();

    await qaSheet.locator("#qa-username").fill("val_fresh_test99");
    await qaSheet.locator("#qa-buy-price").fill("0");
    await qaSheet.getByRole("button", { name: "Save deal", exact: true }).click();

    const qaBuy = qaSheet.locator("#qa-buy-price");
    await expect(qaBuy).toHaveAttribute("aria-invalid", "true");
    await expect(qaBuy).toHaveAttribute("aria-describedby", "qa-form-error");
    await expect(qaSheet.locator("#qa-form-error")).toContainText(
      /Buy price is required/i
    );
    await expect(qaBuy).toBeFocused();

    await qaSheet.getByRole("button", { name: /Close Quick Add Deal/i }).click();
    await qaSheet.getByRole("button", { name: "Discard", exact: true }).click();
    await expect(qaSheet).toBeHidden();

    // 2. Deal Detail: invalid bound email + drive URL -> focuses first invalid (#dd-bound-email), then #dd-drive-url, then #dd-login-username
    await page
      .getByTestId("deal-card-FV-012")
      .getByRole("button", { name: "Open FV-012" })
      .click();
    const detail = page.getByTestId("deal-detail-FV-012");
    await detail
      .getByRole("button", { name: /Credentials & Listing Details/i })
      .click();

    const boundEmailInput = detail.locator("#dd-bound-email");
    const driveUrlInput = detail.locator("#dd-drive-url");
    await boundEmailInput.fill("not-an-email");
    await driveUrlInput.fill("http://drive.google.com/invalid");
    await detail.getByRole("button", { name: /Save details/i }).click();

    await expect(boundEmailInput).toHaveAttribute("aria-invalid", "true");
    await expect(boundEmailInput).toHaveAttribute(
      "aria-describedby",
      "dd-bound-email-error"
    );
    await expect(driveUrlInput).toHaveAttribute("aria-invalid", "true");
    await expect(driveUrlInput).toHaveAttribute(
      "aria-describedby",
      "dd-drive-url-error"
    );
    await expect(boundEmailInput).toBeFocused();

    // Fix boundEmail -> next submit focuses #dd-drive-url
    await boundEmailInput.fill("ken.valid@example.com");
    await detail.getByRole("button", { name: /Save details/i }).click();
    await expect(driveUrlInput).toBeFocused();

    // Fix driveUrl, open cost editor, unlock username and clear it -> focuses #dd-login-username
    await driveUrlInput.fill("https://drive.google.com/drive/folders/valid");
    await detail
      .getByRole("button", { name: /Edit username, costs & fees/i })
      .click();
    await detail.getByRole("button", { name: "Unlock username" }).click();
    const loginInput = detail.locator("#dd-login-username");
    await loginInput.fill("");
    await detail.getByRole("button", { name: /Save details/i }).click();

    await expect(loginInput).toHaveAttribute("aria-invalid", "true");
    await expect(loginInput).toHaveAttribute(
      "aria-describedby",
      "dd-login-username-error"
    );
    await expect(loginInput).toBeFocused();

    // Restore valid username before Mark Sold check
    await loginInput.fill("val_kuro92");

    // 3. Mark Sold: empty actual sell price focuses #ms-actual-price with aria-invalid & aria-describedby
    await detail.getByRole("button", { name: "Mark sold", exact: true }).click();
    const soldSheet = page.getByTestId("mark-sold-sheet");
    await expect(soldSheet).toBeVisible();

    const sellInput = soldSheet.locator("#ms-actual-price");
    await sellInput.fill("");
    await soldSheet.getByRole("button", { name: "Confirm sale", exact: true }).click();

    await expect(sellInput).toHaveAttribute("aria-invalid", "true");
    await expect(sellInput).toHaveAttribute("aria-describedby", "ms-form-error");
    await expect(soldSheet.locator("#ms-form-error")).toContainText(
      /Actual sell price is required/i
    );
    await expect(sellInput).toBeFocused();

    expect(consoleErrors).toEqual([]);
  });

  test("aligns theme toggle accessible name without aria-pressed and exposes semantic <h2> headings in Settings and Public Proof", async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name.includes("mobile");
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    // Landing page theme toggle
    await page.goto("/");
    const landingToggle = page.getByRole("button", {
      name: "Switch to dark mode",
    });
    await expect(landingToggle).toBeVisible();
    expect(await landingToggle.getAttribute("aria-pressed")).toBeNull();
    await landingToggle.click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    const landingLightToggle = page.getByRole("button", {
      name: "Switch to light mode",
    });
    expect(await landingLightToggle.getAttribute("aria-pressed")).toBeNull();
    await landingLightToggle.click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

    // Workspace Settings headings + workspace theme toggle
    await page.goto("/demo");
    const wsToggle = isMobile
      ? page.locator("header").getByRole("button", { name: "Switch to dark mode" })
      : page
          .getByTestId("desktop-sidebar")
          .getByRole("button", { name: "Switch to dark mode" });
    await expect(wsToggle).toBeVisible();
    expect(await wsToggle.getAttribute("aria-pressed")).toBeNull();

    const navScope = isMobile
      ? page.getByTestId("mobile-dock")
      : page.getByTestId("desktop-sidebar");
    await navScope.getByRole("button", { name: "Settings", exact: true }).click();

    await expect(
      page.getByRole("heading", { level: 1, name: "Settings" })
    ).toBeVisible();
    for (const heading of [
      "Fees, Capital & Aging Thresholds",
      "Proof Storage Meter",
      "Data Portability & Backups",
      "Demo Sandbox",
    ]) {
      await expect(
        page.getByRole("heading", { level: 2, name: heading })
      ).toBeVisible();
    }

    // Public Proof headings
    await page.goto("/p/demo-fv-012");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(
      page.getByRole("heading", {
        level: 2,
        name: "Owner Chain (1st Owner → Current)",
      })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", {
        level: 2,
        name: "Attached HD Proof Files",
      })
    ).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });
});
