import { expect, test, type Page } from "@playwright/test";

async function expectNoHorizontalOverflow(page: Page, label: string) {
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth
  );
  expect(overflow, `${label} horizontal overflow`).toBe(false);
}

test.describe("Active Backlog #03: 320px/200% zoom reflow, unwrapped History notes & mobile dock clearance", () => {
  test("grows hero banners for multi-line highlight notes at 200% text zoom and wraps In Stock header & History notes without overflow", async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name.includes("mobile");
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    if (isMobile) {
      await page.setViewportSize({ width: 320, height: 640 });
    }

    await page.goto("/demo");
    await expect(page.getByRole("heading", { name: "In Stock" })).toBeVisible();
    await page.waitForFunction(() =>
      Boolean(window.localStorage.getItem("flipvault:demo:workspace:v1"))
    );

    // Seed a long multi-line highlight note on FV-012 and a long tradeNote on FV-008
    const seeded = await page.evaluate(() => {
      const key = "flipvault:demo:workspace:v1";
      const raw = window.localStorage.getItem(key);
      if (!raw) return false;
      const snap = JSON.parse(raw) as {
        deals: Array<{
          dealCode: string;
          highlightNote: string;
          tradeNote?: string | null;
          refundNote?: string | null;
        }>;
      };
      for (const deal of snap.deals) {
        if (deal.dealCode === "FV-012") {
          deal.highlightNote =
            "Kuronami Vandal + Prelude to Chaos Operator + Xenohunter Knife + Champions 2024 Phantom + 6 Battlepasses";
        }
        if (deal.dealCode === "FV-004") {
          deal.refundNote =
            "Domino refund settled after full prior-owner recovery confirmation (-₱70 non-refundable MM and transfer fees across two prior-owner hops, verified GCash settlement receipt, and original ticket closure confirmation)";
        }
        if (deal.dealCode === "FV-008") {
          deal.tradeNote =
            "Traded for FV-012 + ₱400 cash top-up via verified group admin midman with full WTR email handover, original Codashop receipt archive, complete prior owner Facebook profile verification, and clean Premier history confirmation";
        }
      }
      window.localStorage.setItem(key, JSON.stringify(snap));
      return true;
    });
    expect(seeded).toBe(true);
    await page.reload();

    // 1. In Stock at 100% & 200% text scaling: zero horizontal overflow and zero hero/pill overlap
    const card012 = page.getByTestId("deal-card-FV-012");
    await expect(card012).toBeVisible();

    const checkInStockLayout = async (label: string) => {
      await expectNoHorizontalOverflow(page, label);

      const headerGroupBox = await page
        .getByRole("group", { name: "Inventory view layout" })
        .boundingBox();
      expect(headerGroupBox, `${label} view toggle box`).not.toBeNull();
      const viewportWidth = page.viewportSize()?.width ?? 1440;
      expect(headerGroupBox!.x + headerGroupBox!.width).toBeLessThanOrEqual(
        viewportWidth + 1
      );

      const heroBtn = card012.getByRole("button", { name: "Open FV-012" });
      const metrics = await heroBtn.evaluate((btn) => {
        const spans = btn.querySelectorAll(":scope > span");
        const topRow = spans[0]?.getBoundingClientRect();
        const bottomBlock = spans[1]?.getBoundingClientRect();
        const highlightEl = spans[1]?.querySelector("span:last-child");
        const highlightStyle = highlightEl ? getComputedStyle(highlightEl) : null;
        return {
          heroHeight: btn.getBoundingClientRect().height,
          topBottom: topRow?.bottom ?? 0,
          bottomTop: bottomBlock?.top ?? 0,
          textOverflow: highlightStyle?.textOverflow ?? "",
          whiteSpace: highlightStyle?.whiteSpace ?? "",
          clippedH: btn.scrollWidth > btn.clientWidth + 1,
          clippedV: btn.scrollHeight > btn.clientHeight + 1,
        };
      });
      expect(metrics.heroHeight).toBeGreaterThanOrEqual(160);
      expect(metrics.topBottom).toBeLessThanOrEqual(metrics.bottomTop + 1);
      expect(metrics.textOverflow).not.toBe("ellipsis");
      expect(metrics.whiteSpace).not.toBe("nowrap");
      expect(metrics.clippedH, `${label} hero horizontal clip`).toBe(false);
      expect(metrics.clippedV, `${label} hero vertical clip`).toBe(false);
    };

    await checkInStockLayout("100% zoom");

    // Simulate 200% browser text scaling
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    await checkInStockLayout("200% text zoom");

    // Reset zoom for subsequent checks
    await page.reload();

    // 2. Deal Detail hero grows for multi-line highlight at 100% and 200% text zoom
    await page.getByRole("button", { name: "Open FV-012" }).click();
    const detail012 = page.getByTestId("deal-detail-FV-012");
    await expect(detail012).toBeVisible();

    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    await expectNoHorizontalOverflow(page, "Deal Detail 200%");

    const detailHeroCheck = await detail012.locator("section").first().evaluate((sec) => {
      const hero = sec.firstElementChild as HTMLElement;
      const kids = Array.from(hero.children).filter(
        (el) => getComputedStyle(el).position !== "absolute"
      );
      const topRect = kids[0]?.getBoundingClientRect();
      const bottomRect = kids[1]?.getBoundingClientRect();
      return {
        topBottom: topRect?.bottom ?? 0,
        bottomTop: bottomRect?.top ?? 0,
        clippedV: hero.scrollHeight > hero.clientHeight + 1,
      };
    });
    expect(detailHeroCheck.topBottom).toBeLessThanOrEqual(
      detailHeroCheck.bottomTop + 1
    );
    expect(detailHeroCheck.clippedV).toBe(false);

    await page.reload();

    // 3. History tradeNote & refundNote wrap cleanly across lines on mobile & desktop
    const navScope = isMobile
      ? page.getByTestId("mobile-dock")
      : page.getByTestId("desktop-sidebar");
    await navScope.getByRole("button", { name: "History" }).click();
    for (const [dealCode, noteRegex] of [
      ["FV-008", /Traded for FV-012 \+ ₱400 cash top-up/],
      ["FV-004", /Domino refund settled after full prior-owner recovery/],
    ] as const) {
      const row = page.getByTestId(`history-row-${dealCode}`);
      await expect(row).toBeVisible();
      const noteCheck = await row.getByText(noteRegex).evaluate((el) => {
        const style = getComputedStyle(el);
        return {
          textOverflow: style.textOverflow,
          whiteSpace: style.whiteSpace,
          overflowWrap: style.overflowWrap,
          clippedH: el.scrollWidth > el.clientWidth + 1,
          height: el.getBoundingClientRect().height,
        };
      });
      expect(noteCheck.textOverflow).not.toBe("ellipsis");
      expect(noteCheck.whiteSpace).not.toBe("nowrap");
      expect(noteCheck.overflowWrap).toBe("break-word");
      expect(noteCheck.clippedH).toBe(false);
      expect(noteCheck.height).toBeGreaterThan(20);
    }

    // 4. Quick Add expanded extra-fee inputs stack 1-col at 320px and 3-col on desktop (>= sm)
    if (isMobile) {
      await navScope.getByRole("button", { name: "Add new deal" }).click();
    } else {
      await navScope.getByRole("button", { name: "Add Deal" }).click();
    }
    const quickAdd = page.getByTestId("quick-add-sheet");
    await expect(quickAdd).toBeVisible();
    await quickAdd.getByTestId("quick-add-more-toggle").click();

    const mmBox = await quickAdd.locator("#qa-mm-buy").boundingBox();
    const outBox = await quickAdd.locator("#qa-fee-out").boundingBox();
    const inBox = await quickAdd.locator("#qa-fee-in").boundingBox();
    expect(mmBox && outBox && inBox).toBeTruthy();

    if (isMobile) {
      expect(Math.abs(mmBox!.x - outBox!.x)).toBeLessThanOrEqual(2);
      expect(outBox!.y).toBeGreaterThan(mmBox!.y + mmBox!.height - 1);
      expect(inBox!.y).toBeGreaterThan(outBox!.y + outBox!.height - 1);
      expect(mmBox!.width).toBeGreaterThan(200);
    } else {
      expect(Math.abs(mmBox!.y - outBox!.y)).toBeLessThanOrEqual(2);
      expect(outBox!.x).toBeGreaterThan(mmBox!.x + mmBox!.width - 1);
      expect(inBox!.x).toBeGreaterThan(outBox!.x + outBox!.width - 1);
    }

    // 5. Public Proof /p/demo-fv-012: hero growth, break-words owner URL, shrink-safe attached row
    await page.goto("/p/demo-fv-012");
    const proofPage = page.getByTestId("public-proof-page");
    await expect(proofPage).toBeVisible();

    const ownerLinkStyle = await proofPage
      .locator('a[href^="https://"]')
      .first()
      .evaluate((el) => {
        const s = getComputedStyle(el);
        return { wordBreak: s.wordBreak, overflowWrap: s.overflowWrap };
      });
    expect(ownerLinkStyle.wordBreak).not.toBe("break-all");
    expect(ownerLinkStyle.overflowWrap).toBe("break-word");

    // Inject a very long unbroken filename & highlight note to verify 320px/200% resilience
    await page.evaluate(() => {
      const nameEl = document.querySelector(
        '[data-testid="public-proof-page"] section:last-of-type .font-bold'
      );
      if (nameEl) {
        nameEl.textContent =
          "valorant_canva_prime_reaver_oni_showcase_banner_uncompressed_2026_final_v2.png";
      }
      const h1 = document.querySelector('[data-testid="public-proof-page"] h1');
      if (h1) {
        h1.textContent =
          "Kuronami Vandal + Prelude to Chaos Operator + Xenohunter Knife + Champions 2024 Phantom";
      }
    });

    await expectNoHorizontalOverflow(page, "Public Proof 100%");

    // Also verify Public Proof hero & attached rows at 200% text scaling
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    await expectNoHorizontalOverflow(page, "Public Proof 200%");

    const proofHeroCheck = await proofPage.locator("section").first().evaluate((sec) => {
      const hero = sec.firstElementChild as HTMLElement;
      const kids = Array.from(hero.children).filter(
        (el) => getComputedStyle(el).position !== "absolute"
      );
      const topRect = kids[0]?.getBoundingClientRect();
      const bottomRect = kids[1]?.getBoundingClientRect();
      return {
        topBottom: topRect?.bottom ?? 0,
        bottomTop: bottomRect?.top ?? 0,
        clippedV: hero.scrollHeight > hero.clientHeight + 1,
      };
    });
    expect(proofHeroCheck.topBottom).toBeLessThanOrEqual(
      proofHeroCheck.bottomTop + 1
    );
    expect(proofHeroCheck.clippedV).toBe(false);

    const openOriginalBtn = proofPage
      .getByRole("link", { name: "Open original" })
      .first();
    const openOriginalBox = await openOriginalBtn.boundingBox();
    expect(openOriginalBox).not.toBeNull();
    expect(openOriginalBox!.height).toBeGreaterThanOrEqual(44);
    expect(openOriginalBox!.width).toBeGreaterThanOrEqual(90);

    expect(consoleErrors).toEqual([]);
  });

  test("sets mobile scroll-padding-block-end and keeps keyboard-focused Deal Detail actions clear of the bottom dock", async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name.includes("mobile");
    test.skip(!isMobile, "Mobile bottom dock clearance check");

    await page.setViewportSize({ width: 393, height: 852 });
    await page.goto("/demo");
    await page.getByRole("button", { name: "Open FV-012" }).click();
    const detail = page.getByTestId("deal-detail-FV-012");
    await expect(detail).toBeVisible();

    const scrollPadBottom = await page.evaluate(() =>
      parseFloat(getComputedStyle(document.documentElement).scrollPaddingBottom)
    );
    expect(scrollPadBottom).toBeGreaterThanOrEqual(96);

    // Tab downward through interactive controls inside #workspace-main and verify none land behind mobile dock
    const dockBox = await page.getByTestId("mobile-dock").boundingBox();
    expect(dockBox).not.toBeNull();

    await detail.getByRole("button", { name: "Back" }).focus();
    for (let i = 0; i < 16; i += 1) {
      await page.keyboard.press("Tab");
      const check = await page.evaluate(() => {
        const active = document.activeElement as HTMLElement | null;
        if (!active) return null;
        const inMain = Boolean(active.closest("#workspace-main"));
        const rect = active.getBoundingClientRect();
        return {
          inMain,
          text: active.textContent?.trim() || "",
          bottom: rect.bottom,
          top: rect.top,
        };
      });
      if (check?.inMain && check.top >= 0) {
        expect(
          check.bottom,
          `Focused element "${check.text}" overlapped mobile dock`
        ).toBeLessThanOrEqual(dockBox!.y + 2);
      }
    }
  });
});
