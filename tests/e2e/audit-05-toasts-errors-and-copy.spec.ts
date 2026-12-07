import { expect, test } from "@playwright/test";

test.describe("Ticket #05: Persistent error toasts, recovery copy & Sentence case polish", () => {
  test("keeps error toasts visible until explicitly dismissed while info toasts auto-dismiss", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.goto("/demo");
    await page
      .getByTestId("deal-card-FV-012")
      .getByRole("button", { name: "Open FV-012" })
      .click();
    const detail = page.getByTestId("deal-detail-FV-012");
    await expect(detail).toBeVisible();

    // Trigger a real validation error toast by uploading an unsupported .txt file
    await detail.getByRole("button", { name: /Proof Pack Vault/i }).click();
    await detail.locator('input[type="file"]').setInputFiles({
      name: "invalid-note.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("not an image or pdf"),
    });

    const toast = page.getByTestId("workspace-toast");
    await expect(toast).toBeVisible();
    await expect(toast).toHaveAttribute("data-toast-tone", "error");
    await expect(
      page
        .getByTestId("workspace-shell")
        .locator('[role="alert"][aria-live="assertive"]')
    ).toBeVisible();

    const dismissBtn = toast.getByRole("button", {
      name: "Dismiss error notification",
    });
    await expect(dismissBtn).toBeVisible();
    const dismissBox = await dismissBtn.boundingBox();
    expect(dismissBox).not.toBeNull();
    expect(dismissBox!.width).toBeGreaterThanOrEqual(44);
    expect(dismissBox!.height).toBeGreaterThanOrEqual(44);

    // Must remain visible past the 2600ms info auto-dismiss window (WCAG 2.2.2)
    await page.waitForTimeout(3200);
    await expect(toast).toBeVisible();

    // Explicit dismiss clears the error toast
    await dismissBtn.click();
    await expect(toast).toHaveCount(0);

    // Routine info/success toast continues to auto-dismiss
    await detail.getByRole("button", { name: "Back" }).click();
    await page.getByRole("button", { name: "Settings" }).first().click();
    await page.getByRole("button", { name: "Save settings", exact: true }).click();
    await expect(toast).toBeVisible();
    await expect(toast).toHaveAttribute("data-toast-tone", "info");
    await expect(
      toast.getByRole("button", { name: "Dismiss error notification" })
    ).toHaveCount(0);
    await expect(toast).toHaveCount(0, { timeout: 5000 });

    expect(consoleErrors).toEqual([]);
  });

  test("renders Sentence case buttons, typographic ellipsis URL placeholder, and calm pullback warning across routes", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    // Entry page Sentence case CTAs
    await page.goto("/");
    await expect(
      page.getByRole("link", { name: "Launch demo sandbox", exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Owner sign in", exact: true })
    ).toBeVisible();

    // Demo workspace: In Stock Sentence case filter & header reset
    await page.goto("/demo");
    await expect(
      page.getByRole("button", { name: /Missing proof/ })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Reset demo", exact: true })
    ).toBeVisible();

    // Quick Add: calm pullback warning without exclamation mark + Sentence case Save deal
    await page
      .getByRole("button", { name: /Add deal|Add new deal/ })
      .first()
      .click();
    const qaSheet = page.getByTestId("quick-add-sheet");
    await expect(qaSheet).toBeVisible();
    await expect(
      qaSheet.getByRole("button", { name: "Save deal", exact: true })
    ).toBeVisible();
    await qaSheet.getByLabel(/Riot Login Username/i).fill("fv004_old");
    const pullbackWarning = qaSheet.getByTestId("quick-add-pullback-warning");
    await expect(pullbackWarning).toBeVisible();
    await expect(pullbackWarning).toContainText(
      "Pullback warning: previously refunded on FV-004."
    );
    await expect(pullbackWarning).not.toContainText("!");
    await qaSheet.getByRole("button", { name: /Close Quick Add Deal/i }).click();
    await qaSheet.getByRole("button", { name: "Discard", exact: true }).click();

    // Deal Detail: Drive backup placeholder uses typographic ellipsis and Sentence case action buttons
    await page
      .getByTestId("deal-card-FV-012")
      .getByRole("button", { name: "Open FV-012" })
      .click();
    const detail = page.getByTestId("deal-detail-FV-012");
    await expect(
      detail.getByRole("button", { name: "FB post", exact: true })
    ).toBeVisible();
    await expect(
      detail.getByRole("button", { name: "ZIP pack", exact: true })
    ).toBeVisible();
    await expect(
      detail.getByRole("button", { name: "24h link", exact: true })
    ).toBeVisible();
    await expect(
      detail.getByRole("button", { name: "MM text", exact: true })
    ).toBeVisible();
    await expect(
      detail.getByRole("button", { name: "Mark sold", exact: true })
    ).toBeVisible();
    await expect(
      detail.getByRole("button", { name: "Record trade", exact: true })
    ).toBeVisible();
    await expect(
      detail.getByRole("button", { name: "Mark refunded", exact: true })
    ).toBeVisible();
    await expect(
      detail.getByRole("button", { name: "Delete deal", exact: true })
    ).toBeVisible();

    await detail
      .getByRole("button", { name: /Credentials & Listing Details/i })
      .click();
    await expect(detail.getByLabel(/Consolidated Proofs Link/i)).toHaveAttribute(
      "placeholder",
      "https://drive.google.com/drive/folders/…"
    );
    await expect(
      detail.getByRole("button", { name: "Save details", exact: true })
    ).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });
});
