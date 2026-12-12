import { expect, test } from "@playwright/test";

test.describe("FlipVault MVP Workflows (Tickets 02–08, 10)", () => {
  test("Quick-Add pullback warning + live P&L, In Stock search/filters, Deal Detail handover + ZIP, Trade, Sold, Refund, Settings & Public Proof", async ({
    page,
    context,
  }, testInfo) => {
    const isMobile = testInfo.project.name.includes("mobile");

    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/demo");

    // Ensure clean state
    await page.locator("header").getByRole("button", { name: "Reset Demo" }).click();
    await page.locator("header").getByRole("button", { name: "Confirm Reset" }).click();
    await expect(page.getByTestId("deal-card-FV-012")).toBeVisible();

    // Ticket #03: URL sync + browser Back closes Deal Detail + tap-to-view proof preview
    await page.getByRole("button", { name: "Open FV-012" }).click();
    const detail012 = page.getByTestId("deal-detail-FV-012");
    await expect(detail012).toBeVisible();
    await expect(page).toHaveURL(/\/demo\?tab=stock&deal=fv-012/);

    // Upload a tiny valid PNG proof -> tap thumbnail -> full-resolution preview modal opens & closes
    await detail012.getByRole("button", { name: /Proof Pack Vault/i }).click();
    const tinyPng = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7+X3cAAAAASUVORK5CYII=",
      "base64"
    );
    await detail012.locator('input[type="file"]').setInputFiles({
      name: "e2e-proof.png",
      mimeType: "image/png",
      buffer: tinyPng,
    });
    await detail012
      .getByRole("button", { name: "Preview e2e-proof.png" })
      .click();
    await expect(page.getByTestId("proof-preview-modal")).toBeVisible();
    await page.getByRole("button", { name: "Close proof preview" }).click();
    await expect(page.getByTestId("proof-preview-modal")).toBeHidden();

    // Browser Back closes Deal Detail cleanly without leaving /demo
    await page.goBack();
    await expect(detail012).toBeHidden();
    await expect(page.getByTestId("deal-card-FV-012")).toBeVisible();
    await expect(page).toHaveURL(/\/demo$/);

    const navScope = isMobile
      ? page.getByTestId("mobile-dock")
      : page.getByTestId("desktop-sidebar");

    // ------------------------------------------------------------------
    // Ticket 02: Quick-Add sheet, duplicate blocking, pullback warning, live P&L
    // ------------------------------------------------------------------
    const addBtn = isMobile
      ? navScope.getByRole("button", { name: "Add new deal" })
      : navScope.getByRole("button", { name: "Add Deal" });
    await addBtn.click();

    const quickAdd = page.getByTestId("quick-add-sheet");
    await expect(quickAdd).toBeVisible();

    // Ticket #02: Buy Price & Target Sell start empty; flags default to opt-in false
    await expect(quickAdd.getByLabel(/Buy Price/i)).toHaveValue("");
    await expect(quickAdd.getByLabel(/Target Sell/i)).toHaveValue("");
    await expect(quickAdd.getByRole("button", { name: "WTR" })).toHaveAttribute(
      "aria-pressed",
      "false"
    );
    await expect(
      quickAdd.getByRole("button", { name: "Receipts" })
    ).toHaveAttribute("aria-pressed", "false");
    await expect(
      quickAdd.getByRole("button", { name: "Clean Premier" })
    ).toHaveAttribute("aria-pressed", "false");

    // Active duplicate blocks submission
    await quickAdd.getByLabel(/Riot Login Username/i).fill("VAL_KURO92");
    await expect(page.getByTestId("quick-add-duplicate-error")).toBeVisible();

    // Prior refunded triggers red pullback warning while allowing save
    await quickAdd.getByLabel(/Riot Login Username/i).fill("fv004_old");
    await expect(page.getByTestId("quick-add-pullback-warning")).toBeVisible();

    // Missing Buy Price blocks submit with inline alert
    await quickAdd.getByRole("button", { name: "Save Deal" }).click();
    await expect(
      quickAdd.getByRole("alert").filter({ hasText: /buy price/i })
    ).toBeVisible();
    await expect(quickAdd).toBeVisible();

    // Update buy/target prices -> live integer PHP profit updates
    await quickAdd.getByLabel(/Buy Price/i).fill("900");
    await quickAdd.getByLabel(/Target Sell/i).fill("1500");
    // 1500 - (900 + 50 + 10) - 10 = +530
    await expect(page.getByTestId("quick-add-projected-profit")).toHaveText(
      "+₱530"
    );

    await quickAdd.getByTestId("quick-add-more-toggle").click();
    await quickAdd.getByLabel(/Highlight Note/i).fill("E2E Rebuy Bundle");
    await quickAdd.getByRole("button", { name: "Save Deal" }).click();

    await expect(quickAdd).toBeHidden();
    const fv014Card = page.getByTestId("deal-card-FV-014");
    await expect(fv014Card).toBeVisible();
    await expect(fv014Card).toContainText("fv••••ld");
    await expect(fv014Card).toContainText("+₱530");

    await fv014Card.getByRole("button", { name: "Copy FB" }).click();
    const cardFbClip = (
      await page.evaluate(() => navigator.clipboard.readText())
    ).replace(/\r\n/g, "\n");
    expect(cardFbClip).toBe(
      [
        "Account #14",
        "FS ₱1,500 / FT",
        "",
        "WTR: ❌ | RECEIPTS: ❌ | CLEAN PREMIER: ❌",
        "",
        "Via Group Admin MIDMAN Only",
      ].join("\n")
    );

    // Zero horizontal overflow on mobile
    const overflowAfterAdd = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(overflowAfterAdd).toBe(false);

    // ------------------------------------------------------------------
    // Ticket 03: In Stock search & filter pills + Overview rollups
    // ------------------------------------------------------------------
    await page.getByRole("button", { name: /Aging 3d\+/i }).click();
    await expect(page.getByTestId("deal-card-FV-012")).toBeVisible();
    await expect(page.getByTestId("deal-card-FV-014")).toHaveCount(0);

    await page.getByRole("button", { name: /Missing Proof/i }).click();
    await expect(page.getByTestId("deal-card-FV-013")).toBeVisible();

    await page.getByRole("button", { name: /^All\b/i }).click();
    await page.getByLabel("Search active stock").fill("E2E Rebuy");
    await expect(page.getByTestId("deal-card-FV-014")).toBeVisible();
    await expect(page.getByTestId("deal-card-FV-012")).toHaveCount(0);

    await page.getByLabel("Search active stock").fill("no-such-skin-xyz");
    await expect(page.getByTestId("stock-filter-empty")).toBeVisible();
    await page.getByRole("button", { name: "Reset filters" }).click();
    await expect(page.getByTestId("deal-card-FV-012")).toBeVisible();

    // Overview reflects FV-014 cash tied up (3530 + 960 = 4490) & profit rollups
    await navScope.getByRole("button", { name: "Overview" }).click();
    await expect(page.locator("main")).toContainText("₱4,490");
    await expect(page.getByTestId("overview-alltime-profit")).toContainText(
      "+₱2,670"
    );

    // ------------------------------------------------------------------
    // Ticket 04: Deal Detail, Bound Email autocomplete, Owner Chain, Handover & ZIP
    // ------------------------------------------------------------------
    await navScope
      .getByRole("button", { name: isMobile ? "Stock" : "In Stock" })
      .click();
    await page.getByRole("button", { name: "Open FV-014" }).click();

    const detail014 = page.getByTestId("deal-detail-FV-014");
    await expect(detail014).toBeVisible();

    // Bound email quick-pick & save
    await detail014
      .getByRole("button", { name: /Credentials & Listing Details/i })
      .click();
    await detail014.getByRole("button", { name: "ken.hold03@gmail.com" }).click();

    // Ticket #05: Optional Consolidated Proofs Link (Google Drive) + clickable Open Drive link
    const driveInput = detail014.getByLabel(
      "Consolidated Proofs Link (Google Drive)"
    );
    await expect(detail014.getByRole("link", { name: "Open Drive" })).toHaveCount(0);
    await driveInput.fill("http://drive.google.com/unsafe");
    await expect(detail014.getByRole("link", { name: "Open Drive" })).toHaveCount(0);
    await driveInput.fill("https://drive.google.com/drive/folders/fv014-proofs");
    const openDriveLink = detail014.getByRole("link", { name: "Open Drive" });
    await expect(openDriveLink).toBeVisible();
    await expect(openDriveLink).toHaveAttribute(
      "href",
      "https://drive.google.com/drive/folders/fv014-proofs"
    );
    await expect(openDriveLink).toHaveAttribute("target", "_blank");
    await expect(openDriveLink).toHaveAttribute("rel", "noopener noreferrer");

    await detail014.getByRole("button", { name: "Save Details" }).click();
    await expect(page.getByRole("status")).toContainText("Deal details saved");

    // Ticket #02: Expandable acquisition cost edit updates breakdown cleanly
    await detail014
      .getByRole("button", { name: /Edit username, costs & fees/i })
      .click();
    const costEditor = detail014.getByTestId("deal-cost-editor");
    await expect(costEditor).toBeVisible();
    await costEditor.getByLabel(/Buy Price/i).fill("950");
    await detail014.getByRole("button", { name: "Save Details" }).click();
    await expect(detail014).toContainText("₱1,010");
    // Restore to 900 so downstream trade math stays deterministic
    await detail014
      .getByRole("button", { name: /Edit username, costs & fees/i })
      .click();
    await detail014.getByTestId("deal-cost-editor").getByLabel(/Buy Price/i).fill("900");
    await detail014.getByRole("button", { name: "Save Details" }).click();
    await expect(detail014).toContainText("₱960");

    // Add Owner Chain entry
    await detail014.getByRole("button", { name: /Owner Chain/i }).click();
    await detail014.getByLabel("Owner name").fill("OG Seller");
    await detail014
      .getByLabel("Facebook profile URL")
      .fill("https://fb.com/og.seller.e2e");
    await detail014.getByRole("button", { name: "Add", exact: true }).click();
    await expect(detail014).toContainText("1. OG Seller");

    // Copy FB Caption & MM Handover and verify field-visibility privacy
    await detail014.getByRole("button", { name: "FB Post" }).click();
    const fbClip = (
      await page.evaluate(() => navigator.clipboard.readText())
    ).replace(/\r\n/g, "\n");
    expect(fbClip).toBe(
      [
        "Account #14",
        "FS ₱1,500 / FT",
        "",
        "WTR: ❌ | RECEIPTS: ❌ | CLEAN PREMIER: ❌",
        "",
        "Via Group Admin MIDMAN Only",
      ].join("\n")
    );
    expect(fbClip).not.toContain("fv004_old");
    expect(fbClip).not.toContain("ken.hold03@gmail.com");
    expect(fbClip).not.toContain("E2E Rebuy Bundle");
    expect(fbClip).not.toContain("og.seller.e2e");
    expect(fbClip).not.toContain("₱900");
    expect(fbClip).not.toContain("₱960");

    await detail014.getByRole("button", { name: "MM Text" }).click();
    const mmClip = (
      await page.evaluate(() => navigator.clipboard.readText())
    ).replace(/\r\n/g, "\n");
    expect(mmClip).toBe(
      [
        "username: fv004_old",
        "1st owner: https://fb.com/og.seller.e2e",
        "2nd owner: https://fb.com/seller.demo",
      ].join("\n\n")
    );
    expect(mmClip).not.toContain("WTR:");
    expect(mmClip).not.toContain("List of owners");
    expect(mmClip).not.toContain("(current)");
    expect(mmClip).not.toContain("mm used:");
    expect(mmClip).not.toContain("FV-014");
    expect(mmClip).not.toContain("ken.hold03@gmail.com");
    expect(mmClip).not.toContain("OG Seller");
    expect(mmClip).not.toContain("drive.google.com");
    expect(mmClip).not.toContain("₱1,500");
    expect(mmClip).not.toContain("₱900");

    // Download Proof Pack ZIP
    const zipDownloadPromise = page.waitForEvent("download");
    await detail014.getByRole("button", { name: "ZIP Pack" }).click();
    const zipDownload = await zipDownloadPromise;
    expect(zipDownload.suggestedFilename()).toBe("FV-014_proof.zip");

    // ------------------------------------------------------------------
    // Ticket 06: Record Trade from Deal Detail -> FV-015 in Stock + FV-014 in History
    // ------------------------------------------------------------------
    await detail014.getByRole("button", { name: "Record Trade" }).click();
    const tradeSheet = page.getByTestId("record-trade-sheet");
    await expect(tradeSheet).toBeVisible();

    await tradeSheet.getByRole("button", { name: "They Added" }).click();
    await tradeSheet.getByLabel(/Cash \(₱\)/i).fill("200");
    await tradeSheet.getByTestId("record-trade-more-toggle").click();
    await tradeSheet.getByLabel(/Trade MM/i).fill("50");
    await tradeSheet.getByLabel(/Transfer/i).fill("10");
    // 960 - 200 + 50 + 10 = 820
    await expect(page.getByTestId("trade-carried-basis")).toHaveText("₱820");

    await tradeSheet
      .getByLabel(/Incoming Riot Username/i)
      .fill("traded_e2e_15");
    await tradeSheet.getByRole("button", { name: "Confirm Trade" }).click();

    const detail015 = page.getByTestId("deal-detail-FV-015");
    await expect(detail015).toBeVisible();
    await expect(detail015).toContainText("Traded from FV-014");

    // Return to In Stock -> verify dual aging clock on FV-015
    await detail015.getByRole("button", { name: "Back" }).click();
    await expect(page.getByTestId("deal-card-FV-015")).toContainText(
      "Held 0d, locked 0d"
    );

    // ------------------------------------------------------------------
    // Ticket 05: Mark FV-015 Sold -> History & Overview profit update
    // ------------------------------------------------------------------
    await page.getByRole("button", { name: "Open FV-015" }).click();
    await page
      .getByTestId("deal-detail-FV-015")
      .getByRole("button", { name: "Mark Sold" })
      .click();
    const soldSheet = page.getByTestId("mark-sold-sheet");
    await expect(soldSheet).toBeVisible();
    await soldSheet.getByLabel(/Actual Sell Price/i).fill("1400");
    await soldSheet.getByLabel(/Sell MM Fee/i).fill("50");
    // 1400 - 820 - 50 - 10 = +520
    await expect(page.getByTestId("mark-sold-realized-preview")).toHaveText(
      "+₱520"
    );
    await soldSheet.getByRole("button", { name: "Confirm Sale" }).click();

    await expect(page.getByTestId("history-row-FV-015")).toBeVisible();
    await expect(page.getByTestId("history-row-FV-015")).toContainText("+₱520");

    // ------------------------------------------------------------------
    // Ticket 07: Mark Sold FV-015 Refunded -> Overview & Quick-Add pullback
    // ------------------------------------------------------------------
    await page.getByTestId("history-row-FV-015").click();
    await page
      .getByTestId("deal-detail-FV-015")
      .getByRole("button", { name: "Mark Refunded" })
      .click();
    const refundSheet = page.getByTestId("mark-refunded-sheet");
    await expect(refundSheet).toBeVisible();
    await refundSheet.getByLabel(/Paid Back to Buyer/i).fill("1400");
    await refundSheet.getByLabel(/Recovered from Owner/i).fill("820");
    await refundSheet.getByLabel(/Refund Transfer Fee/i).fill("0");
    await refundSheet.getByLabel(/Refund Note/i).fill("E2E Domino Refund");
    // (1340 + 820) - (820 + 1400 + 0) = -60
    await expect(page.getByTestId("refund-net-preview")).toHaveText("-₱60");
    await refundSheet.getByRole("button", { name: "Confirm Refund" }).click();

    await navScope.getByRole("button", { name: "History" }).click();
    await page.getByRole("button", { name: /^Refunded\b/i }).click();
    await expect(page.getByTestId("history-row-FV-015")).toContainText("-₱60");

    // Ticket #02: History instant search + clear + zero mobile overflow
    await page.getByLabel("Search history").fill("E2E Domino");
    await expect(page.getByTestId("history-row-FV-015")).toBeVisible();
    const overflowHistory = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(overflowHistory).toBe(false);
    await page.getByRole("button", { name: "Clear history search" }).click();
    await expect(page.getByLabel("Search history")).toHaveValue("");

    // ------------------------------------------------------------------
    // Ticket 08: Settings Budget Cap, Default Fees & JSON/CSV export
    // ------------------------------------------------------------------
    await navScope.getByRole("button", { name: "Settings" }).click();
    await page.getByLabel(/Budget Cap/i).fill("8000");
    await page.getByLabel(/Default Buy MM Fee/i).fill("75");
    await page.getByRole("button", { name: "Save Settings" }).click();
    await expect(page.getByRole("status")).toContainText("Settings saved");

    const jsonDownloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export JSON" }).click();
    const jsonDownload = await jsonDownloadPromise;
    expect(jsonDownload.suggestedFilename()).toBe("flipvault-backup.json");

    const csvDownloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export CSV" }).click();
    const csvDownload = await csvDownloadPromise;
    expect(csvDownload.suggestedFilename()).toBe("flipvault-deals.csv");

    await navScope.getByRole("button", { name: "Overview" }).click();
    await expect(page.locator("main")).toContainText("Budget cap (₱8,000)");

    // Quick-Add reflects updated default MM Fee (75)
    await addBtn.click();
    await page.getByTestId("quick-add-more-toggle").click();
    await expect(page.getByLabel(/MM Buy/i)).toHaveValue("75");
    await page.keyboard.press("Escape");

    // ------------------------------------------------------------------
    // Ticket 10: Public 24h HD Proof Link (/p/demo-fv-012 & /p/demo-expired)
    // ------------------------------------------------------------------
    await page.goto("/p/demo-fv-012");
    const proofPage = page.getByTestId("public-proof-page");
    await expect(proofPage).toBeVisible();
    await expect(proofPage).toContainText("FV-012");
    await expect(proofPage).toContainText("Ascendant 1");
    await expect(proofPage).toContainText("First Owner (Demo)");
    await expect(page.getByTestId("public-proof-expiry")).toHaveText(
      /Expires in \d+h|<1h left/
    );
    const ownerLink = proofPage.locator('a[href^="https://"]').first();
    await expect(ownerLink).toHaveAttribute("target", "_blank");
    await expect(ownerLink).toHaveAttribute("rel", "noopener noreferrer");

    // Privacy invariant: never leak username, bound email, buy price, or profit
    const publicText = await proofPage.textContent();
    expect(publicText).not.toContain("val_kuro92");
    expect(publicText).not.toContain("ken.hold03@gmail.com");
    expect(publicText).not.toContain("1,560");
    expect(publicText).not.toContain("2,150");

    await page.goto("/p/demo-expired");
    await expect(page.getByTestId("public-proof-unavailable")).toBeVisible();
    await expect(page.locator("main")).toContainText(/expired/i);
  });

  test("Ticket #02: supports Unchecked rank across Quick Add, Record Trade, Deal Detail, Stock views, History, and reload", async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name.includes("mobile");

    await page.goto("/demo");
    await page.locator("header").getByRole("button", { name: "Reset Demo" }).click();
    await page.locator("header").getByRole("button", { name: "Confirm Reset" }).click();
    await expect(page.getByTestId("deal-card-FV-012")).toBeVisible();

    const navScope = isMobile
      ? page.getByTestId("mobile-dock")
      : page.getByTestId("desktop-sidebar");
    const addBtn = isMobile
      ? navScope.getByRole("button", { name: "Add new deal" })
      : navScope.getByRole("button", { name: "Add Deal" });
    await addBtn.click();

    const quickAdd = page.getByTestId("quick-add-sheet");
    await expect(quickAdd).toBeVisible();

    const qaCurrentRank = quickAdd.getByLabel("Current Rank");
    await expect(qaCurrentRank.locator('option[value="Unchecked"]')).toHaveCount(1);
    await qaCurrentRank.selectOption("Unchecked");

    await quickAdd.getByTestId("quick-add-more-toggle").click();
    const qaPeakRank = quickAdd.getByLabel("Peak Rank");
    await expect(qaPeakRank.locator('option[value="Unchecked"]')).toHaveCount(1);
    await qaPeakRank.selectOption("Unchecked");

    await quickAdd.getByLabel(/Riot Login Username/i).fill("unchecked_e2e_01");
    await quickAdd.getByLabel(/Buy Price/i).fill("900");
    await quickAdd.getByLabel(/Target Sell/i).fill("1400");
    await quickAdd.getByRole("button", { name: "Save Deal" }).click();
    await expect(quickAdd).toBeHidden();

    // Card view displays Unchecked for both Current Rank and Peak Rank
    const card014 = page.getByTestId("deal-card-FV-014");
    await expect(card014).toBeVisible();
    await expect(card014).toContainText("Unchecked");
    await expect(card014).toContainText("Peak Unchecked");
    await expect(card014).toContainText("FV-014 · Unchecked");

    // Compact row displays Unchecked cleanly
    await page.getByRole("button", { name: "Compact" }).click();
    const compact014 = page.getByTestId("deal-compact-FV-014");
    await expect(compact014).toBeVisible();
    await expect(compact014).toContainText("Unchecked");
    await expect(compact014).toContainText("FV-014 · Unchecked");

    // Persists across reload
    await page.reload();
    await page.getByRole("button", { name: "Cards" }).click();
    await expect(page.getByTestId("deal-card-FV-014")).toContainText("Peak Unchecked");

    // Deal Detail hero & editors support Unchecked
    await page.getByRole("button", { name: "Open FV-014" }).click();
    const detail014 = page.getByTestId("deal-detail-FV-014");
    await expect(detail014).toBeVisible();
    await expect(detail014).toContainText("Unchecked");
    await expect(detail014).toContainText("Peak Unchecked");

    await detail014
      .getByRole("button", { name: /Credentials & Listing Details/i })
      .click();
    const ddCurrentRank = detail014.getByLabel("Current Rank");
    const ddPeakRank = detail014.getByLabel("Peak Rank");
    await expect(ddCurrentRank).toHaveValue("Unchecked");
    await expect(ddPeakRank).toHaveValue("Unchecked");

    await ddCurrentRank.selectOption("Gold 2");
    await detail014.getByRole("button", { name: "Save Details" }).click();
    await expect(page.getByRole("status")).toContainText("Deal details saved");
    await expect(detail014).toContainText("Gold 2");
    await expect(detail014).toContainText("Peak Unchecked");

    await ddCurrentRank.selectOption("Unchecked");
    await detail014.getByRole("button", { name: "Save Details" }).click();
    await expect(page.getByRole("status")).toContainText("Deal details saved");
    await expect(detail014).toContainText("Unchecked");

    // Record Trade dropdowns support Unchecked for both incoming Current & Peak Rank
    await detail014.getByRole("button", { name: "Record Trade" }).click();
    const tradeSheet = page.getByTestId("record-trade-sheet");
    await expect(tradeSheet).toBeVisible();

    const rtCurrentRank = tradeSheet.getByLabel("Current Rank");
    await expect(rtCurrentRank.locator('option[value="Unchecked"]')).toHaveCount(1);
    await rtCurrentRank.selectOption("Unchecked");

    await tradeSheet.getByTestId("record-trade-more-toggle").click();
    const rtPeakRank = tradeSheet.getByLabel("Peak Rank");
    await expect(rtPeakRank.locator('option[value="Unchecked"]')).toHaveCount(1);
    await rtPeakRank.selectOption("Unchecked");

    await tradeSheet
      .getByLabel(/Incoming Riot Username/i)
      .fill("unchecked_trade_02");
    await tradeSheet.getByRole("button", { name: "Confirm Trade" }).click();

    const detail015 = page.getByTestId("deal-detail-FV-015");
    await expect(detail015).toBeVisible();
    await expect(detail015).toContainText("Unchecked");
    await expect(detail015).toContainText("Peak Unchecked");

    // History row displays Unchecked cleanly for traded-out FV-014
    await detail015.getByRole("button", { name: "Back" }).click();
    await navScope.getByRole("button", { name: "History" }).click();
    await expect(page.getByTestId("history-row-FV-014")).toContainText(
      "FV-014 — Unchecked"
    );
  });
});
