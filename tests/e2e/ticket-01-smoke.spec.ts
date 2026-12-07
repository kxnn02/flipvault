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
      "Missing Bound email"
    );
    await expect(page.getByTestId("deal-card-FV-011")).toContainText(
      "4d in stock"
    );

    // Single-elevation check in Apple Light Mode: 16px radius, shadow only, transparent 1px forced-colors border
    const lightSurfaceStyle = await fv012Card.evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        borderRadius: style.borderRadius,
        borderTopWidth: style.borderTopWidth,
        borderTopColor: style.borderTopColor,
        boxShadow: style.boxShadow,
        fontVariantNumeric: getComputedStyle(
          el.querySelector(".fv-tabular") as Element
        ).fontVariantNumeric,
      };
    });
    expect(lightSurfaceStyle.borderRadius).toBe("16px");
    expect(lightSurfaceStyle.borderTopWidth).toBe("1px");
    expect(lightSurfaceStyle.borderTopColor).toBe("rgba(0, 0, 0, 0)");
    expect(lightSurfaceStyle.boxShadow).not.toBe("none");
    expect(lightSurfaceStyle.fontVariantNumeric).toContain("tabular-nums");

    // Touch target ergonomics on mobile (>= 44x44px on all visible header & dock controls)
    if (isMobileProject) {
      const mobileHeaderBoxes = await page
        .locator("header")
        .locator("a, button")
        .evaluateAll((els) =>
          els
            .filter((el) => {
              const style = getComputedStyle(el);
              const rect = el.getBoundingClientRect();
              return (
                style.display !== "none" &&
                style.visibility !== "hidden" &&
                rect.width > 0 &&
                rect.height > 0
              );
            })
            .map((el) => {
              const rect = el.getBoundingClientRect();
              return {
                label:
                  el.getAttribute("aria-label") ?? el.textContent?.trim() ?? "",
                width: rect.width,
                height: rect.height,
              };
            })
        );
      expect(mobileHeaderBoxes.length).toBeGreaterThanOrEqual(3);
      for (const box of mobileHeaderBoxes) {
        expect(
          box.width,
          `Header control "${box.label}" width should be >= 44px`
        ).toBeGreaterThanOrEqual(44);
        expect(
          box.height,
          `Header control "${box.label}" height should be >= 44px`
        ).toBeGreaterThanOrEqual(44);
      }

      const dockButtonBoxes = await mobileDock
        .locator("a, button")
        .evaluateAll((els) =>
          els.map((el) => {
            const rect = el.getBoundingClientRect();
            return {
              label:
                el.getAttribute("aria-label") ?? el.textContent?.trim() ?? "",
              width: rect.width,
              height: rect.height,
            };
          })
        );
      expect(dockButtonBoxes.length).toBe(5);
      for (const box of dockButtonBoxes) {
        expect(
          box.width,
          `Dock button "${box.label}" width should be >= 44px`
        ).toBeGreaterThanOrEqual(44);
        expect(
          box.height,
          `Dock button "${box.label}" height should be >= 44px`
        ).toBeGreaterThanOrEqual(44);
      }
    }

    // Verify Geist Mono CSS variable is loaded and applied to dealCode & masked usernames
    const monoCheck = await fv012Card.evaluate((card) => {
      const monoNodes = card.querySelectorAll(".fv-mono");
      const rootFontVar = getComputedStyle(document.documentElement)
        .getPropertyValue("--font-geist-mono")
        .trim();
      const families = Array.from(monoNodes).map(
        (node) => getComputedStyle(node).fontFamily
      );
      return {
        rootFontVar,
        monoCount: monoNodes.length,
        families,
      };
    });
    expect(monoCheck.rootFontVar.length).toBeGreaterThan(0);
    expect(monoCheck.monoCount).toBeGreaterThanOrEqual(2);
    for (const family of monoCheck.families) {
      expect(family.toLowerCase()).toContain("geist");
    }

    // Explicit username reveal & hide with aria-pressed state
    const revealBtn = page.getByRole("button", {
      name: "Reveal username for FV-012",
    });
    await expect(revealBtn).toHaveAttribute("aria-pressed", "false");
    await revealBtn.click();
    await expect(fv012Card).toContainText("val_kuro92");
    await expect(
      page.getByRole("button", { name: "Hide username for FV-012" })
    ).toHaveAttribute("aria-pressed", "true");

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
    await expect(
      page.getByRole("button", { name: "Hide username for FV-012" })
    ).toHaveAttribute("aria-pressed", "true");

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

    // Two-step Reset Demo restores all 3 seeded active accounts & default Cards layout
    await page
      .locator("header")
      .getByRole("button", { name: "Reset Demo" })
      .click();
    await page
      .locator("header")
      .getByRole("button", { name: "Confirm Reset" })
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
    await expect(page.locator("main")).toContainText("FV-008");
    await expect(page.locator("main")).toContainText("Cost carried");
    await expect(page.locator("main")).toContainText("FV-004");
    await expect(page.locator("main")).toContainText("-₱70");

    // Open a Deal Detail, then tap brand logo -> closes detail and stays in workspace on In Stock
    await page.getByTestId("history-row-FV-010").click();
    await expect(page.getByTestId("deal-detail-FV-010")).toBeVisible();
    const brandHomeButton = isMobileProject
      ? page.locator("header").getByRole("button", { name: "FlipVault Home" })
      : desktopSidebar.getByRole("button", { name: "FlipVault" });
    await brandHomeButton.click();
    await expect(page).toHaveURL(/\/demo$/);
    await expect(page.getByTestId("stock-cards-grid")).toBeVisible();

    // Demo Settings retains an explicit Exit Demo link back to /
    await navScope.getByRole("button", { name: "Settings" }).click();
    await expect(page.getByRole("link", { name: "Exit Demo" })).toHaveAttribute(
      "href",
      "/"
    );

    // Verify prefers-reduced-motion: reduce, prefers-contrast: more, and prefers-reduced-transparency: reduce
    await navScope
      .getByRole("button", { name: isMobileProject ? "Stock" : "In Stock" })
      .click();
    await expect(page.getByTestId("stock-cards-grid")).toBeVisible();

    const defaultTransitionProp = await page
      .locator(".fv-btn-secondary")
      .first()
      .evaluate((el) => getComputedStyle(el).transitionProperty);
    expect(defaultTransitionProp).toContain("transform");

    await page.emulateMedia({
      contrast: "more",
      reducedMotion: "reduce",
    });

    const reducedMotionCheck = await page
      .locator(".fv-btn-secondary")
      .first()
      .evaluate((el) => ({
        matchesReducedMotion: window.matchMedia(
          "(prefers-reduced-motion: reduce)"
        ).matches,
        transitionProperty: getComputedStyle(el).transitionProperty,
        transitionDuration: getComputedStyle(el).transitionDuration,
      }));
    expect(reducedMotionCheck.matchesReducedMotion).toBe(true);
    expect(reducedMotionCheck.transitionProperty).toBe("opacity");
    expect(reducedMotionCheck.transitionProperty).not.toContain("transform");

    const highContrastBorder = await page
      .locator(".fv-surface")
      .first()
      .evaluate((el) => getComputedStyle(el).borderTopWidth);
    expect(parseFloat(highContrastBorder)).toBeGreaterThanOrEqual(2);

    // Emulate prefers-reduced-transparency: reduce via CDP to verify solid badge & dock fallback
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-transparency", value: "reduce" }],
    });
    const reducedTransparencyCheck = await page.evaluate(() => {
      const glassPill = document.querySelector(".fv-glass-pill");
      const rankPill = document.querySelector(".fv-rank-pill");
      const dock = document.querySelector(".fv-dock");
      return {
        matchesReducedTransparency: window.matchMedia(
          "(prefers-reduced-transparency: reduce)"
        ).matches,
        glassBackdrop: glassPill
          ? getComputedStyle(glassPill).backdropFilter
          : null,
        glassBg: glassPill
          ? getComputedStyle(glassPill).backgroundColor
          : null,
        rankBackdrop: rankPill
          ? getComputedStyle(rankPill).backdropFilter
          : null,
        rankBg: rankPill ? getComputedStyle(rankPill).backgroundColor : null,
        dockBackdrop: dock ? getComputedStyle(dock).backdropFilter : null,
        dockBg: dock ? getComputedStyle(dock).backgroundColor : null,
      };
    });
    expect(reducedTransparencyCheck.matchesReducedTransparency).toBe(true);
    expect(reducedTransparencyCheck.glassBackdrop).toBe("none");
    expect(reducedTransparencyCheck.glassBg).toBe("rgb(15, 23, 42)");
    expect(reducedTransparencyCheck.rankBackdrop).toBe("none");
    expect(reducedTransparencyCheck.rankBg).toBe("rgb(255, 255, 255)");
    if (isMobileProject) {
      expect(reducedTransparencyCheck.dockBackdrop).toBe("none");
      expect(reducedTransparencyCheck.dockBg).toBe("rgb(20, 23, 29)");
    }
    await cdp.detach();
  });
});
