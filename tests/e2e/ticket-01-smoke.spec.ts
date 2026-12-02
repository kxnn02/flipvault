import { expect, test } from "@playwright/test";

test.describe("FlipVault Ticket 01 — App Shell, Tokens, PWA & Demo Sandbox", () => {
  test("entry screen defaults to Light Mode, routes cleanly, and serves valid Android PWA manifest + PNG icons", async ({
    page,
    request,
  }) => {
    await page.goto("/");

    // Default Apple Light Mode
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    const bgColor = await page.evaluate(
      () => getComputedStyle(document.body).backgroundColor
    );
    expect(bgColor).toBe("rgb(242, 244, 247)");

    // Entry screen primary actions
    const launchDemo = page.getByRole("link", { name: /Launch Demo Sandbox/i });
    const ownerSignIn = page.getByRole("link", { name: /Owner Sign In/i });
    await expect(launchDemo).toBeVisible();
    await expect(ownerSignIn).toBeVisible();

    // Zero horizontal overflow
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(hasOverflow).toBe(false);

    // Owner Sign In route works cleanly
    await ownerSignIn.click();
    await expect(page).toHaveURL(/\/sign-in$/);
    await expect(
      page.getByRole("heading", { name: "Owner Sign In" })
    ).toBeVisible();

    // PWA manifest link and valid PNG icons
    const manifestHref = await page
      .locator('link[rel="manifest"]')
      .getAttribute("href");
    expect(manifestHref).toBe("/manifest.webmanifest");

    const manifestResponse = await request.get("/manifest.webmanifest");
    expect(manifestResponse.status()).toBe(200);
    const manifestJson = (await manifestResponse.json()) as {
      name: string;
      short_name: string;
      display: string;
      icons: Array<{ src: string; sizes: string; type: string }>;
    };
    expect(manifestJson.name).toBe("FlipVault");
    expect(manifestJson.display).toBe("standalone");
    expect(manifestJson.icons.some((icon) => icon.sizes === "192x192")).toBe(
      true
    );
    expect(manifestJson.icons.some((icon) => icon.sizes === "512x512")).toBe(
      true
    );

    for (const icon of manifestJson.icons) {
      const iconRes = await request.get(icon.src);
      expect(iconRes.status()).toBe(200);
      expect(iconRes.headers()["content-type"]).toContain("image/png");
      const bytes = await iconRes.body();
      // PNG magic header: 89 50 4E 47 0D 0A 1A 0A
      expect(bytes.subarray(0, 4).toString("hex")).toBe("89504e47");
    }

    // Navigate into Demo Sandbox
    await page.getByRole("link", { name: /Launch Demo Sandbox/i }).click();
    await expect(page).toHaveURL(/\/demo$/);
  });

  test("renders responsive shell, single-elevation light/dark surfaces, Cards/Compact toggle, persistence, and Reset Demo", async ({
    page,
  }, testInfo) => {
    const isMobileProject = testInfo.project.name.includes("mobile");

    await page.goto("/demo");

    // Responsive navigation chrome
    const mobileDock = page.getByTestId("mobile-dock");
    const desktopSidebar = page.getByTestId("desktop-sidebar");
    if (isMobileProject) {
      await expect(mobileDock).toBeVisible();
      await expect(desktopSidebar).toBeHidden();
    } else {
      await expect(desktopSidebar).toBeVisible();
      await expect(mobileDock).toBeHidden();
      await expect(page.getByTestId("sidebar-stock-count")).toHaveText("3");
    }

    // Zero horizontal overflow
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(hasOverflow).toBe(false);

    // Seeded Figma specimen cards & masked usernames
    await expect(page.getByTestId("stock-cards-grid")).toBeVisible();
    const fv012Card = page.getByTestId("deal-card-FV-012");
    await expect(fv012Card).toBeVisible();
    await expect(fv012Card).toContainText("Ascendant 1");
    await expect(fv012Card).toContainText("Held 2d, locked 6d");
    await expect(fv012Card).toContainText("va••••92");
    await expect(fv012Card).toContainText("₱1,560");
    await expect(fv012Card).toContainText("+₱580");
    await expect(fv012Card).toContainText("Proof ready");

    await expect(page.getByTestId("deal-card-FV-013")).toContainText(
      "Missing 2"
    );
    await expect(page.getByTestId("deal-card-FV-011")).toContainText(
      "4d in stock"
    );

    // Single-elevation check in Apple Light Mode: 16px radius, shadow only, 0px border
    const lightSurfaceStyle = await fv012Card.evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        borderRadius: style.borderRadius,
        borderTopWidth: style.borderTopWidth,
        boxShadow: style.boxShadow,
        fontVariantNumeric: getComputedStyle(
          el.querySelector(".fv-tabular") as Element
        ).fontVariantNumeric,
      };
    });
    expect(lightSurfaceStyle.borderRadius).toBe("16px");
    expect(lightSurfaceStyle.borderTopWidth).toBe("0px");
    expect(lightSurfaceStyle.boxShadow).not.toBe("none");
    expect(lightSurfaceStyle.fontVariantNumeric).toContain("tabular-nums");

    // Touch target ergonomics on mobile (>= 44px height on dock & interactive controls)
    if (isMobileProject) {
      const dockButtonHeights = await mobileDock
        .locator("button")
        .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
      for (const height of dockButtonHeights) {
        expect(height).toBeGreaterThanOrEqual(44);
      }
    }

    // Explicit username reveal & hide
    const revealBtn = page.getByRole("button", {
      name: "Reveal username for FV-012",
    });
    await revealBtn.click();
    await expect(fv012Card).toContainText("val_kuro92");

    // Switch to OLED Dark Mode and verify single-elevation switch + persistence across reload
    const themeToggle = isMobileProject
      ? page.locator("header").getByRole("button", { name: /Switch to dark mode/i })
      : desktopSidebar.getByRole("button", { name: /Switch to dark mode/i });
    await themeToggle.click();

    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    const darkSurfaceStyle = await fv012Card.evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        bodyBg: getComputedStyle(document.body).backgroundColor,
        borderTopWidth: style.borderTopWidth,
        boxShadow: style.boxShadow,
      };
    });
    expect(darkSurfaceStyle.bodyBg).toBe("rgb(10, 11, 14)");
    expect(darkSurfaceStyle.borderTopWidth).toBe("1px");
    expect(darkSurfaceStyle.boxShadow).toBe("none");

    // Switch Cards -> Compact and reload to verify persistence of BOTH theme and view mode
    await page.getByRole("button", { name: "Compact" }).click();
    await expect(page.getByTestId("stock-compact-list")).toBeVisible();
    await expect(page.getByTestId("deal-compact-FV-012")).toContainText(
      "Held 2d, locked 6d"
    );

    // Mutate persisted demo deals in localStorage to verify Reset Demo genuinely restores seed
    await page.evaluate(() => {
      const raw = window.localStorage.getItem("flipvault:demo:workspace:v1");
      if (!raw) return;
      const parsed = JSON.parse(raw);
      parsed.deals = parsed.deals.filter(
        (d: { dealCode: string }) => d.dealCode !== "FV-011"
      );
      window.localStorage.setItem(
        "flipvault:demo:workspace:v1",
        JSON.stringify(parsed)
      );
    });

    await page.reload();

    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.getByTestId("stock-compact-list")).toBeVisible();
    await expect(page.getByTestId("deal-compact-FV-011")).toHaveCount(0);

    // 1-click Reset Demo restores all 3 seeded active accounts & default Cards layout
    await page
      .locator("header")
      .getByRole("button", { name: "Reset Demo" })
      .click();
    await expect(page.getByTestId("stock-cards-grid")).toBeVisible();
    await expect(page.getByTestId("deal-card-FV-011")).toBeVisible();
    await expect(page.getByTestId("deal-card-FV-012")).toContainText("va••••92");
    await expect(page.getByRole("status")).toContainText("Demo sandbox reset");

    // Verify Overview & History tabs work cleanly in shell
    const navScope = isMobileProject ? mobileDock : desktopSidebar;
    await navScope.getByRole("button", { name: "Overview" }).click();
    await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
    await expect(page.locator("main")).toContainText("₱3,530");
    await expect(page.locator("main")).toContainText("₱1,470 remaining");

    await navScope.getByRole("button", { name: "History" }).click();
    await expect(page.getByRole("heading", { name: "History" })).toBeVisible();
    await expect(page.locator("main")).toContainText("FV-010");
    await expect(page.locator("main")).toContainText("+₱720");

    // Verify prefers-contrast: more and prefers-reduced-motion: reduce media queries apply cleanly
    await page.emulateMedia({
      contrast: "more",
      reducedMotion: "reduce",
    });
    const highContrastBorder = await page
      .locator(".fv-surface")
      .first()
      .evaluate((el) => getComputedStyle(el).borderTopWidth);
    expect(parseFloat(highContrastBorder)).toBeGreaterThanOrEqual(1.5);
  });
});
