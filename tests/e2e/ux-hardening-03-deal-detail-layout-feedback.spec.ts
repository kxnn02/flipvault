import { expect, test } from "@playwright/test";

test.describe("UX Hardening #03 — Deal Detail calm layout, live breakdown preview & mobile feedback", () => {
  test("collapses edit/maintenance sections by default, keeps single primary CTA, previews breakdown live, and caps bound email chips to 4", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.goto("/demo");
    await page.locator("header").getByRole("button", { name: "Reset Demo" }).click();
    await page.locator("header").getByRole("button", { name: "Confirm Reset" }).click();
    await expect(page.getByTestId("deal-card-FV-012")).toBeVisible();

    // Seed 5 unique bound emails in demo snapshot to verify top-4 chip cap vs full datalist
    await page.evaluate(() => {
      const key = "flipvault:demo:workspace:v1";
      const raw = window.localStorage.getItem(key);
      if (!raw) return;
      const snap = JSON.parse(raw) as {
        deals: Array<{ boundEmail: string }>;
      };
      const emails = [
        "hold01@gmail.com",
        "hold02@gmail.com",
        "hold03@gmail.com",
        "hold04@gmail.com",
        "hold05@gmail.com",
      ];
      snap.deals.forEach((deal, idx) => {
        if (idx < emails.length) {
          deal.boundEmail = emails[idx];
        }
      });
      window.localStorage.setItem(key, JSON.stringify(snap));
    });
    await page.reload();
    await expect(page.getByTestId("deal-card-FV-012")).toBeVisible();

    await page.getByRole("button", { name: "Open FV-012" }).click();
    const detail = page.getByTestId("deal-detail-FV-012");
    await expect(detail).toBeVisible();

    // 1. Editing & maintenance sections start collapsed for calm handover view
    const detailsToggle = detail.getByRole("button", {
      name: /Credentials & Listing Details/i,
    });
    const ownerToggle = detail.getByRole("button", { name: /Owner Chain/i });
    const proofToggle = detail.getByRole("button", { name: /Proof Pack Vault/i });

    await expect(detailsToggle).toHaveAttribute("aria-expanded", "false");
    await expect(ownerToggle).toHaveAttribute("aria-expanded", "false");
    await expect(proofToggle).toHaveAttribute("aria-expanded", "false");

    // Only Mark Sold has primary lime styling on an unmodified in-stock deal
    await expect(detail.locator(".fv-btn-primary")).toHaveCount(1);
    await expect(detail.locator(".fv-btn-primary")).toHaveText("Mark sold");

    // 2. Expand Credentials & Listing Details -> check top-4 bound email chips vs 5 datalist options
    await detailsToggle.click();
    await expect(detailsToggle).toHaveAttribute("aria-expanded", "true");
    await expect(
      detail.getByTestId("bound-email-quick-picks").getByRole("button")
    ).toHaveCount(4);
    expect(
      await detail.locator("#fv-bound-email-suggestions option").count()
    ).toBeGreaterThanOrEqual(5);

    // 3. Editing Target Price & Other Fees updates Fee & Profit Breakdown live with "Unsaved preview"
    const breakdown = detail.getByTestId("deal-fee-breakdown");
    await expect(
      breakdown.getByTestId("breakdown-unsaved-preview")
    ).toHaveCount(0);

    // FV-012 seeded: buy 1560 (trade carryover), mmBuy 0, out 0, other 0 -> cost 1560, in 10
    // Change target to 2500 and otherFees to 40 -> cost 1600, projected 2500 - 1600 - 10 = +890
    await detail.locator("#dd-target-price").fill("2500");
    await detail.locator("#dd-other-fees").fill("40");

    await expect(
      breakdown.getByTestId("breakdown-unsaved-preview")
    ).toBeVisible();
    await expect(breakdown).toContainText("₱1,600");
    await expect(breakdown).toContainText("₱2,500");
    await expect(breakdown).toContainText("+₱890");

    // When dirty, Save Details elevates to primary lime and Mark Sold demotes to secondary (still 1 primary CTA)
    await expect(detail.locator(".fv-btn-primary")).toHaveCount(1);
    await expect(detail.locator(".fv-btn-primary")).toContainText("Save details");

    // 4. Expand Owner Chain & Proof Pack Vault -> Add & Upload proof use secondary styling
    await ownerToggle.click();
    await proofToggle.click();
    await expect(detail.locator(".fv-btn-primary")).toHaveCount(1);
    await expect(detail.locator(".fv-btn-primary")).toContainText("Save details");

    // 5. Blank highlightNote falls back to deal code + current rank instead of "Valorant Account"
    await detail.locator("#dd-highlight").fill("");
    await detail.getByRole("button", { name: /Save Details/i }).click();
    await expect(detail.locator("h1")).toHaveText("FV-012 · Ascendant 1");
    await expect(detail.locator("h1")).not.toContainText("Valorant Account");
    await expect(
      breakdown.getByTestId("breakdown-unsaved-preview")
    ).toHaveCount(0);

    expect(consoleErrors).toEqual([]);
  });

  test("stacks Owner Chain rows cleanly on mobile with >=44px link target, labels inputs, shows inline validation, and handles clipboard errors", async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name.includes("mobile");

    // Force clipboard write delay + failure to verify both loading feedback and honest error toast
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: async () => {
            await new Promise((resolve) => setTimeout(resolve, 250));
            throw new DOMException("Permission denied", "NotAllowedError");
          },
        },
      });
    });

    await page.goto("/demo");
    await page.locator("header").getByRole("button", { name: "Reset Demo" }).click();
    await page.locator("header").getByRole("button", { name: "Confirm Reset" }).click();
    await page.getByRole("button", { name: "Open FV-012" }).click();

    const detail = page.getByTestId("deal-detail-FV-012");
    await expect(detail).toBeVisible();

    // 1. Triggering 24h Link shows active loading feedback & disabled handover state while running
    const linkBtn = detail.getByRole("button", { name: "24h Link" });
    await linkBtn.click();
    const busyLinkBtn = detail.getByRole("button", { name: "Creating…" });
    await expect(busyLinkBtn).toBeVisible();
    await expect(busyLinkBtn).toHaveAttribute("aria-busy", "true");
    await expect(busyLinkBtn).toBeDisabled();
    await expect(detail.getByRole("button", { name: "ZIP Pack" })).toBeDisabled();
    await expect(detail.getByTestId("active-share-link-bar")).toBeVisible();

    // 2. Clipboard failure reports error toast instead of falsely claiming success
    await detail.getByRole("button", { name: "FB Post" }).click();
    const toast = page.getByTestId("workspace-toast");
    await expect(toast).toContainText(/could not copy/i);
    await expect(toast).not.toContainText(/copied fb caption/i);

    // 2. Owner Chain mobile layout & programmatic accessible labels
    await detail.getByRole("button", { name: /Owner Chain/i }).click();

    const ownerLink = detail
      .getByTestId("owner-chain-section")
      .locator('a[href^="https://"]')
      .first();
    await expect(ownerLink).toBeVisible();
    const linkBox = await ownerLink.boundingBox();
    expect(linkBox).not.toBeNull();
    expect(linkBox!.height).toBeGreaterThanOrEqual(44);
    if (isMobile) {
      expect(linkBox!.width).toBeGreaterThanOrEqual(150);
      const editBtnBox = await detail
        .getByRole("button", { name: "Edit owner 1" })
        .boundingBox();
      expect(editBtnBox).not.toBeNull();
      expect(editBtnBox!.y).toBeGreaterThanOrEqual(
        linkBox!.y + linkBox!.height - 2
      );
    }

    // All three Owner Chain inputs have programmatic accessible labels
    await expect(detail.getByLabel("Owner name")).toBeVisible();
    await expect(detail.getByLabel("Facebook profile URL")).toBeVisible();
    await expect(detail.getByLabel("Owner note")).toBeVisible();

    // Inline validation error on non-HTTPS owner FB URL
    await detail.getByLabel("Facebook profile URL").fill("http://fb.com/unsafe");
    await detail.getByRole("button", { name: "Add", exact: true }).click();
    await expect(detail.getByLabel("Facebook profile URL")).toHaveAttribute(
      "aria-invalid",
      "true"
    );
    await expect(
      detail.getByTestId("owner-fb-url-error")
    ).toContainText(/https:\/\//i);

    // 3. Inline validation error on non-HTTPS Consolidated Proofs Link (Google Drive)
    await detail
      .getByRole("button", { name: /Credentials & Listing Details/i })
      .click();
    const driveInput = detail.getByLabel(
      "Consolidated Proofs Link (Google Drive)"
    );
    await driveInput.fill("http://drive.google.com/unsafe");
    await detail.getByRole("button", { name: /Save Details/i }).click();
    await expect(driveInput).toHaveAttribute("aria-invalid", "true");
    await expect(detail.getByTestId("drive-url-error")).toContainText(
      /https:\/\//i
    );

    // Zero horizontal overflow
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth
    );
    expect(overflow).toBe(false);
  });
});
