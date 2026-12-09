import { expect, test, type Locator } from "@playwright/test";

const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7+X3cAAAAASUVORK5CYII=",
  "base64"
);

async function expectProofOutline(
  img: Locator,
  expectedColor: "rgba(0, 0, 0, 0.1)" | "rgba(255, 255, 255, 0.1)"
) {
  await expect(img).toBeVisible();
  const outline = await img.evaluate((el) => {
    const s = window.getComputedStyle(el);
    return {
      outlineStyle: s.outlineStyle,
      outlineWidth: s.outlineWidth,
      outlineOffset: s.outlineOffset,
      outlineColor: s.outlineColor,
    };
  });
  expect(outline.outlineStyle).toBe("solid");
  expect(outline.outlineWidth).toBe("1px");
  expect(outline.outlineOffset).toBe("-1px");
  expect(outline.outlineColor).toBe(expectedColor);
}

async function expectTabularNums(locator: Locator) {
  await expect(locator).toBeVisible();
  const fontVariantNumeric = await locator.evaluate(
    (el) => window.getComputedStyle(el).fontVariantNumeric
  );
  expect(fontVariantNumeric).toContain("tabular-nums");
}

test.describe("Ticket #07: Concentric radii, proof preview containment, image outlines & tabular sheet figures", () => {
  test("verifies Deal Detail radii, proof preview overscroll containment, Light/Dark proof outlines, and tabular figures across all four sheets and Public Proof", async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name.includes("mobile");
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.goto("/demo");
    await expect(page.getByTestId("deal-card-FV-012")).toBeVisible();

    const navScope = isMobile
      ? page.getByTestId("mobile-dock")
      : page.getByTestId("desktop-sidebar");
    const addBtn = isMobile
      ? navScope.getByRole("button", { name: "Add new deal" })
      : navScope.getByRole("button", { name: "Add Deal" });

    // 1. Quick Add live footer tabular figures while typing prices
    await addBtn.click();
    const qaSheet = page.getByTestId("quick-add-sheet");
    await expect(qaSheet).toBeVisible();
    await qaSheet.locator("#qa-buy-price").fill("1000");
    await qaSheet.locator("#qa-target-price").fill("1500");
    await expectTabularNums(qaSheet.getByText(/Projected net \(cost ₱/));
    await expectTabularNums(qaSheet.getByTestId("quick-add-projected-profit"));
    await qaSheet.getByRole("button", { name: "Close Quick Add Deal" }).click();
    await qaSheet.getByRole("button", { name: "Discard" }).click();
    await expect(qaSheet).toHaveCount(0);

    // 2. Open Deal Detail FV-012 -> concentric radii
    await page.getByRole("button", { name: "Open FV-012" }).click();
    const detail = page.getByTestId("deal-detail-FV-012");
    await expect(detail).toBeVisible();

    const privateGroup = detail.getByTestId("handover-private-group");
    const outerHandoverCard = detail.locator("section").first();
    const outerRadius = await outerHandoverCard.evaluate(
      (el) => window.getComputedStyle(el).borderRadius
    );
    const privateRadius = await privateGroup.evaluate(
      (el) => window.getComputedStyle(el).borderRadius
    );
    expect(outerRadius).toBe("16px");
    expect(privateRadius).toBe("12px");

    const publicTiles = detail.getByTestId("handover-public-group").getByRole("button");
    expect(await publicTiles.count()).toBe(3);
    for (let i = 0; i < 3; i++) {
      const tileRadius = await publicTiles
        .nth(i)
        .evaluate((el) => window.getComputedStyle(el).borderRadius);
      expect(tileRadius).toBe("12px");
    }

    // 3. Delete seeded Skin Showcase metadata & upload skin showcase image -> Light & Dark inset outlines + preview overscroll containment
    await detail.getByRole("button", { name: /Proof Pack Vault/i }).click();
    await detail.getByRole("button", { name: "Delete Skin Showcase.png" }).click();
    await detail
      .getByRole("button", { name: "Confirm delete Skin Showcase.png" })
      .click();
    await detail.locator('input[type="file"]').setInputFiles({
      name: "skin-check.png",
      mimeType: "image/png",
      buffer: TINY_PNG,
    });

    const heroImg = detail.getByRole("img", { name: "FV-012 skin showcase" });
    const thumbImg = detail.getByRole("img", { name: "skin-check.png" });
    await expectProofOutline(heroImg, "rgba(0, 0, 0, 0.1)");
    await expectProofOutline(thumbImg, "rgba(0, 0, 0, 0.1)");

    await detail.getByRole("button", { name: "Preview skin-check.png" }).click();
    const previewModal = page.getByTestId("proof-preview-modal");
    await expect(previewModal).toBeVisible();
    const overscroll = await previewModal.evaluate(
      (el) => window.getComputedStyle(el).overscrollBehavior
    );
    expect(overscroll).toBe("contain");
    await expectProofOutline(
      previewModal.getByRole("img", { name: "skin-check.png" }),
      "rgba(0, 0, 0, 0.1)"
    );
    await previewModal.getByRole("button", { name: "Close proof preview" }).click();
    await expect(previewModal).toHaveCount(0);

    // Toggle Dark Mode -> verify white/10 inset outlines on Deal Detail images & modal
    await page.getByRole("button", { name: /Switch to dark mode/i }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    await expectProofOutline(heroImg, "rgba(255, 255, 255, 0.1)");
    await expectProofOutline(thumbImg, "rgba(255, 255, 255, 0.1)");

    await detail.getByRole("button", { name: "Preview skin-check.png" }).click();
    await expect(previewModal).toBeVisible();
    await expectProofOutline(
      previewModal.getByRole("img", { name: "skin-check.png" }),
      "rgba(255, 255, 255, 0.1)"
    );
    await previewModal.getByRole("button", { name: "Close proof preview" }).click();
    await expect(previewModal).toHaveCount(0);

    // 4. Lifecycle sheets (Mark Sold, Record Trade, Mark Refunded) tabular subtitles & footers
    await detail.getByRole("button", { name: "Mark Sold" }).click();
    const soldSheet = page.getByTestId("mark-sold-sheet");
    await expect(soldSheet).toBeVisible();
    await soldSheet.locator("#ms-actual-price").fill("2250");
    await expectTabularNums(soldSheet.getByText(/Cost tied up: ₱/));
    await expectTabularNums(soldSheet.getByTestId("mark-sold-realized-preview"));
    await soldSheet.getByRole("button", { name: /Close Mark/i }).click();
    await soldSheet.getByRole("button", { name: "Discard" }).click();
    await expect(soldSheet).toHaveCount(0);

    await detail.getByRole("button", { name: "Record Trade" }).click();
    const tradeSheet = page.getByTestId("record-trade-sheet");
    await expect(tradeSheet).toBeVisible();
    await expectTabularNums(tradeSheet.getByText(/Outgoing cost: ₱/));
    await expectTabularNums(tradeSheet.getByTestId("trade-carried-basis"));
    await tradeSheet.getByRole("button", { name: /Close Record Trade/i }).click();
    await expect(tradeSheet).toHaveCount(0);

    await detail.getByRole("button", { name: "Mark Refunded" }).click();
    const refundSheet = page.getByTestId("mark-refunded-sheet");
    await expect(refundSheet).toBeVisible();
    await expectTabularNums(refundSheet.getByText(/Preserves original cost \(₱/));
    await expectTabularNums(refundSheet.getByTestId("refund-net-preview"));
    await refundSheet.getByRole("button", { name: /Close Mark/i }).click();
    await expect(refundSheet).toHaveCount(0);

    // 5. 24-hour Public Proof (/p/demo-fv-012) outlines in Light & Dark modes
    await page.goto("/p/demo-fv-012");
    await expect(page.getByTestId("public-proof-page")).toBeVisible();

    // Theme persisted from Demo toggle -> Dark first, then switch to Light
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    const publicImgs = page.getByTestId("public-proof-page").locator("img");
    const publicImgCount = await publicImgs.count();
    expect(publicImgCount).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < publicImgCount; i++) {
      await expectProofOutline(publicImgs.nth(i), "rgba(255, 255, 255, 0.1)");
    }

    await page.getByRole("button", { name: /Switch to light mode/i }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    for (let i = 0; i < publicImgCount; i++) {
      await expectProofOutline(publicImgs.nth(i), "rgba(0, 0, 0, 0.1)");
    }

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(overflow).toBe(false);
    expect(consoleErrors).toEqual([]);
  });
});
