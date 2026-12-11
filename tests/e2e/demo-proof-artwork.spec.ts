import { expect, test } from "@playwright/test";

test.describe("Demo public proof generated artwork", () => {
  test("renders category-specific SVG proof artwork on /p/demo-fv-012 and opens original cleanly", async ({
    page,
    request,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto("/p/demo-fv-012");
    await expect(page.getByTestId("public-proof-page")).toBeVisible();

    const proofImages = page.locator('[data-testid="public-proof-page"] img');
    const count = await proofImages.count();
    expect(count).toBeGreaterThanOrEqual(4);

    for (let i = 0; i < count; i++) {
      const img = proofImages.nth(i);
      const src = await img.getAttribute("src");
      expect(src).toBeTruthy();
      expect(src).toContain("/api/demo-proof-artwork/FV-012/");
      expect(src).not.toContain("/icons/icon-512.png");

      await expect
        .poll(async () =>
          img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)
        )
        .toBe(true);
    }

    // Verify Open original href and response headers
    const openOriginalLinks = page.getByRole("link", { name: "Open original" });
    const linkCount = await openOriginalLinks.count();
    expect(linkCount).toBeGreaterThanOrEqual(4);

    const firstHref = await openOriginalLinks.first().getAttribute("href");
    expect(firstHref).toMatch(/^\/api\/demo-proof-artwork\/FV-012\//);

    const artworkResponse = await request.get(firstHref!);
    expect(artworkResponse.status()).toBe(200);
    expect(artworkResponse.headers()["content-type"]).toContain("image/svg+xml");
    expect(artworkResponse.headers()["content-security-policy"]).toContain(
      "sandbox"
    );
    expect(artworkResponse.headers()["x-content-type-options"]).toBe("nosniff");

    // Verify invalid deal code & category return 404
    const notFoundDeal = await request.get(
      "/api/demo-proof-artwork/FV-999/skin_image"
    );
    expect(notFoundDeal.status()).toBe(404);
    const notFoundCategory = await request.get(
      "/api/demo-proof-artwork/FV-012/unknown"
    );
    expect(notFoundCategory.status()).toBe(404);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("preserves expired and revoked demo proof unavailable states", async ({
    page,
  }) => {
    await page.goto("/p/demo-expired");
    await expect(page.getByTestId("public-proof-unavailable")).toBeVisible();
    await expect(
      page.getByText("This 24-hour HD proof link has expired.")
    ).toBeVisible();

    await page.goto("/p/demo-revoked");
    await expect(page.getByTestId("public-proof-unavailable")).toBeVisible();
    await expect(
      page.getByText("The seller has revoked this proof link.")
    ).toBeVisible();
  });
});
