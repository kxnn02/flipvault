# FlipVault — Product Requirements Document (PRD)

| Field | Value |
| :--- | :--- |
| **Product** | FlipVault — Gaming Asset Flip & Proof-Pack Tracker |
| **Version** | `1.0` (Phase 1 MVP) |
| **Owner** | Kenneth Fernandez (`kxnn02`) |
| **Target Devices** | Mobile-first Android PWA (Poco M3 Pro 5G, `393px`) & Desktop (`1440px`) |
| **Figma Design System** | [FlipVault — Design System & Screens](https://www.figma.com/design/TxUhJqNO9hx5TBUiz3IIbB) |
| **Design Rules & Tokens** | [flipvault-design/SKILL.md](../.agents/skills/flipvault-design/SKILL.md) |
| **Repository** | [github.com/kxnn02/flipvault](https://github.com/kxnn02/flipvault) |

---

## 1. Executive Summary & Problem Statement

### Business Context
FlipVault is built for a solo gaming-account reselling operation sourcing underpriced listings in Philippine Facebook buy/sell groups and flipping them at a margin:

- **Marketplace & Asset Scope:** Facebook buy/sell groups and Valorant accounts only (Phase 1).
- **Deal Economics:** Margin floor of `₱300–₱400` per flip (`₱1,000+` on exceptional buys), with a target turnover under `5 days`. Deals go through a group-admin middleman (`₱50–₱100+`, variable per transaction) and Maribank transfers (`₱10` outgoing / `₱10` incoming, editable per deal). Every purchase is negotiated, resale targets come from group comps, and slow-moving stock is sometimes traded (straight or with cash added in either direction). Rare pullbacks or disputes follow a domino or split refund across prior owners.
- **Asset & Record Model:** Key invariant identifier is the Riot login username (treated as sensitive, never changed like Riot ID). One compiled Canva skin image per account covers skin details; only current rank, peak rank, holding bound email, 3 trust flags (`WTR`, `Receipts`, `Clean Premier`), ordered owner chain (1st owner → current FB links), and proof screenshots (`WTR`, receipts, prior MM GC) are tracked.

### Problems Addressed

| Priority | Problem | Phase 1 Resolution |
| :--- | :--- | :--- |
| **P2** | **No deal, fee, profit, or aging tracking** (Google Sheets abandoned mid-fill due to heavy mobile entry) | 15-second mobile Quick-Add sheet with pre-filled editable fees, auto net profit, dual aging clocks, and trade/refund accounting. |
| **P3** | **Proof records & handover text scattered across Messenger GCs & Notepad** (compression & data-loss risk) | Private Neon Object Storage preserving untouched Canva PNGs + sharp receipts, ordered Owner Chain, 1-tap `Copy FB Caption`, `Copy MM Handover`, ZIP export, and 24h HD Proof Link. |
| **P4** | **Low working capital visibility** (risk of over-buying and holding stagnant stock) | Zero-bookkeeping Overview showing live `Cash Tied Up in Stock`, optional `Budget Cap` bar, and aging alerts. |

### Explicit Non-Goals (Out of Scope)

- **P1 — Facebook Sourcing Speed / Scraping / Auto-DM:** Explicitly excluded. FlipVault will never scrape Facebook groups, automate DMs, or auto-post listings due to platform ToS and account-ban risks.
- **Password Storage:** FlipVault stores **zero account passwords** (passwords remain strictly in a dedicated password manager such as Bitwarden).
- **Multi-User Registration & Partner Workspaces:** Only the single owner logs in; no registration flows or team accounts for middlemen/partners.
- **Buyer-Facing Storefront / Public Catalog:** Phase 1 is internal-only (aside from per-deal unauthenticated `/p/[token]` 24h proof links).
- **Direct Google Drive API OAuth Sync:** Deferred; Phase 1 uses native Neon S3 Object Storage plus an optional per-deal Google Drive backup URL field.

---

## 2. Goals & Success Criteria

### Operational Goals
- **Fast Field Entry:** Log a new acquisition in `< 20 seconds` on mobile (`Poco M3 Pro 5G`) without data-entry fatigue.
- **Zero-Notepad Handovers:** Replace manual Notepad editing with 1-tap Messenger/Facebook copy buttons and 1-click proof packs.
- **Exact P&L Integrity:** Keep cash tied up and net profit accurate across standard flips, multi-hop trades, and post-sale domino/split refunds.
- **Facebook Image Clarity:** Store and download original Canva PNG exports untouched (zero lossy compression).
- **Zero Recurring Cost:** Run completely on free tiers (`Vercel` + `Neon` + `GitHub`) at `₱0/month`.

### Portfolio Goals
- **Recruiter-Safe SaaS Framing:** Presented cleanly as *FlipVault — Gaming Asset Flip Tracker* with zero real Riot usernames, FB links, or credentials exposed.
- **Zero-Friction Interactive Showcase:** Provide a browser-only `/demo` sandbox pre-seeded with realistic synthetic accounts so recruiters can add, trade, refund, copy, and export ZIPs without signing up or touching live data.
- **Engineering Craft:** End-to-end TypeScript (`Next.js App Router` + `Drizzle ORM` + `Neon Auth` + `S3 presigned URLs`), modular `StorageProvider` abstraction, unit-tested domain logic, and a documented Figma + code design system.

---

## 3. Users, Roles & Access Model

| Actor | Route / Surface | Authentication | Capabilities |
| :--- | :--- | :--- | :--- |
| **Owner** | `/app` | Neon Auth (1-tap Google Sign-In) + strict `OWNER_EMAIL` server allowlist | Full CRUD on deals, trades, refunds, owner chains, S3 proof uploads/deletions, 24h link creation/revocation, settings, and JSON/CSV exports. |
| **Portfolio Visitor / Recruiter** | `/demo` | Unauthenticated (browser `localStorage` sandbox) | Full interactive testing of Quick-Add, Trades, Refunds, Dual Views, Copy buttons, ZIP download (with generated PNGs), and 1-click Reset Demo. Zero Neon DB access. |
| **Buyer / Middleman** | `/p/[token]` (or Messenger / ZIP) | Unauthenticated, per-deal expiring token (`24h`, revocable) | View-only HD skin showcase, ranks, 3 flags, ordered owner chain, and proof screenshots. Zero sensitive credentials or pricing visible. |

---

## 4. Functional Requirements & Acceptance Criteria

### FR-1 — 15-Second Mobile Quick-Add (`DraggableSheet`)
- Collects essentials only:
  - `Riot Login Username` (required, `spellCheck={false}`, never stores passwords).
  - Live case-insensitive duplicate check: **blocks** creation if another deal with the same username is currently `In Stock`; displays a non-blocking **History Warning Banner** (loud red if previously `Refunded`, neutral info if previously `Sold`/`Traded`) when re-buying closed accounts.
  - `Buy Price` and `Target Sell Price` (`inputMode="numeric"`).
  - Pre-filled, editable per-deal fees (`MM Fee Buy`, `Out Fee` default `₱10`, `In Fee` default `₱10`).
  - `Current Rank` and `Peak Rank` (`Unchecked`, `Unranked`, `Iron 1` through `Radiant`).
  - 3 verification toggle pills: `WTR`, `Receipts`, `Clean Premier` (covers both Clean Premier and Phone-not-attached).
  - Optional `Canva Skin Image` picker + optional `Highlight Note`.
- Sticky footer displays live `Projected Net Profit` before saving.
- Supports 1:1 pointer drag-to-dismiss with rubber-banding and momentum flick projection.

### FR-2 — Inventory Management & Dual Views (`In Stock`)
- **4 Statuses Only:** `In Stock`, `Sold`, `Traded`, `Refunded`.
- **Dual Layout Toggle:** Segmented switch between:
  - **Cards View** (DICE-inspired full-bleed Canva skin banner, rank & aging floating pills, masked username, proof-readiness badge, `Cost` / `Target` / `Est. net`, and 1-tap `Copy FB Caption` + `Open`).
  - **Compact View** (Wise-inspired scannable rows with thumbnail, rank, aging pill, cost-to-target, `Est. net`, and `Copy FB`).
- **Search, Filters & Multi-FB Selection:**
  - Instant search across deal code (`FV-012`), **Public Account Number** (`#12`, `Account #12`), rank, highlight, username, bound email, and owner chain, plus `All`, `Aging 3d+`, and `Missing Proof` filter pills.
  - **`Multi FB` Inline Selection Mode:** Shown when 2 or more deals are `In Stock` across both `Cards` and `Compact` views. Tap deals in order to assign numbered badges (`1`, `2`, `3`, …), use `Select all` / `Clear` / `Cancel` alongside active search/filters/sort, and copy one combined Facebook caption from the floating `Copy FB (N)` action bar.
- **Privacy Masking & Bound Email Autocomplete:**
  - Riot usernames render masked by default (`va••••92`) with an explicit eye toggle to reveal.
  - Cards show a compact missing-setup pill (e.g., `Missing Bound email`) until `Bound Email`, `Owner Chain`, and a `Skin Image` are attached.
  - `Bound Email` input offers autocomplete suggestions from previously used holding emails in the workspace.

### FR-3 — Zero-Bookkeeping Capital Dashboard (`Overview`)
- Computes all metrics automatically from deal records (no manual cash deposit/withdrawal ledger required):
  - `Cash Tied Up in Stock` (sum of total cost for all `In Stock` deals).
  - Optional `Budget Cap` progress bar showing remaining room (`Budget Cap - Cash Tied Up`).
  - `This Month Net Profit`, `All-Time Net Profit`, `Average Turn Time` (in days), and an interactive **6-Month Earnings Chart** (PHT) with click-through drill-down into `History` by month.
  - `Needs Attention` unified hairline list surfacing `In Stock` accounts aged `>= 3 days` / `>= 5 days` and accounts missing `Bound Email`, `Owner Chain`, or a `Skin Image`.

### FR-4 — Multi-Hop Account Trading & Dual Aging Clocks
- Supports 1-for-1 trades out of the box, modeled with `trades` + `trade_legs` so 2-for-1 or 1-for-2 trades require zero schema changes later.
- Supports `Straight Trade` (`₱0`), `You Added Cash`, and `They Added Cash`, plus separate editable `Trade MM Fee` and `Trade Transfer Fee`.
- Executes atomically: marks outgoing deal as `Traded`, creates incoming deal as `In Stock`, links both via `trade_legs`, carries over exact cost basis (`max(0, rawBasis)` with any excess cash received credited immediately as `realizedSurplus`), and preserves `capital_origin_at` from the outgoing deal.
- **Dual Aging Display & Trade Lineage:** Traded-in accounts display `"Held Xd, locked Yd"` and trigger `3d` amber / `5d+` red aging alerts based on **Total Cash Locked Days** (`Y`), ensuring slow capital cannot be hidden by trading. Deal Detail surfaces a clickable multi-hop **Capital Cycle** lineage linking traded deals in order.

### FR-5 — Post-Sale & Domino/Split Refunds
- Any deal (`In Stock`, `Sold`, or `Traded`) can be marked `Refunded`.
- Preserves `prior_status` and all original buy, sell, and fee numbers intact, recording:
  - `Amount Paid Back` (to buyer or split share)
  - `Amount Recovered` (from prior owner in domino chain)
  - `Refund Transfer Fee`
  - `Refund Note` (e.g., `"Domino refund settled"` or `"4-way split"`)
- Recalculates net profit/loss accurately across all historical metrics.

### FR-6 — Proof Pack Vault & Owner Chain
- **Owner Chain & Acquisition Middleman:**
  - Ordered list of prior owners (`1st Owner` → `Current`), each storing `FB Profile URL` + optional `Owner Name` and `Note`.
  - Optional **Acquisition Middleman** (`acquisition_mm_fb_url`) inside the **Owner Chain** section with 1-tap quick-pick chips from **Saved Middlemen** plus a free-paste `https://` URL fallback (leaving it blank for direct buys or OG accounts never triggers a `Missing` badge or `Needs Attention` alert).
- **File Uploads (`StorageProvider` → Neon S3 Object Storage):**
  - Categories: `skin_image`, `wtr_email`, `receipt`, `prior_mm_gc`, `other`.
  - Accepts `PNG`, `JPEG`, `WebP`, and `PDF` (up to `10 MB` per file).
  - Uploads directly from browser to Neon S3 via presigned `PUT` URLs (bypassing Vercel serverless payload limits) and renders via short-lived presigned `GET` URLs.
  - **Untouched Quality:** Zero client-side re-compression on uploaded Canva skin images and proof screenshots so FB uploads and tiny receipt text stay razor-sharp.
  - **Lifecycle Cleanup:** Deleting a proof file or deleting a deal removes the underlying S3 object immediately.
  - **Optional Consolidated Proofs Link:** Each deal includes an optional owner-only `Consolidated Proofs Link (Google Drive)` field with a clickable `Open Drive` action when a valid `https://` URL is saved.

### FR-7 — 1-Tap Messenger & Facebook Handover
Every deal provides a 4-action handover bar:
1. **`Copy FB Caption` (Single & `Multi FB`)** — Public-safe minimal buyer-facing listing copy using the derived **Public Account Number** (`Account #12` from `FV-012`), `FS ₱<target> / FT`, emoji trust flags (`WTR`, `RECEIPTS`, `CLEAN PREMIER`), and `Via Group Admin MIDMAN Only`. In `Multi FB` mode (2+ selected deals), emits `FS / FT`, ordered `Account #N — ₱<target>` + emoji flag blocks, and a single shared footer.
2. **`Copy MM Handover`** — Clean Provenance Messenger GC block containing blank-line-separated `username: <riot username>`, ordinal **Owner Chain** links (`1st owner:`, `2nd owner:`, … auto-appending the configured Settings `Current Owner FB URL` deduplicated), and `mm used: <url>` when an **Acquisition Middleman** is recorded (strictly omitting flags, Deal Code, Bound Email, ranks, pricing, fees, profit, Drive links, owner names, and notes).
3. **`Download Proof Pack ZIP`** — Client-bundled `.zip` (`<DEAL_CODE>_proof.zip`) containing untouched original images/PDFs + `summary.txt`.
4. **`24h HD Proof Link`** — Generates a revocable `/p/[token]` web link expiring automatically in `24 hours`, allowing buyers/MMs to inspect full-resolution screenshots without Messenger compression.

### FR-8 — History, Settings & Data Portability
- **History:** Filterable (`All`, `Sold`, `Traded`, `Refunded`) archive showing deal code, rank, status pill, turn days, trade/refund note, and realized net profit/loss.
- **Settings:** Edit default `MM Fee Buy`, `Transfer Fee Out`, `Transfer Fee In`, `Budget Cap`, `Aging Warning / Urgent` thresholds (`3d` / `5d`), `Current Owner FB URL`, and the **Saved Middlemen** directory (`Name` + `https://` Facebook profile URL for 1-tap reuse on Deals); view live Neon storage meter (`used / 5 GB`); trigger 1-click **Export Full JSON** and **Export CSV** backups.

### FR-9 — Interactive Demo Sandbox (`/demo`)
- Shares 100% of UI components and domain calculation modules with `/app`.
- Pre-seeded with synthetic deals matching the Figma screens (`FV-012`, `FV-013`, `FV-011`, plus closed history `FV-010` Sold, `FV-008` Traded, `FV-004` Refunded) and client-generated high-res PNG showcase images so **Save PNG** and **Download Proof Pack ZIP** work out of the box.
- Persists changes to `localStorage` with a 1-click **Reset Demo** control.

---

## 5. Financial & Aging Formula Specification

All monetary amounts are stored as **integers in Philippine Pesos (`PHP`)** to avoid floating-point rounding errors.

- **Total Cost (Cash Out):**
  `totalCost = buyPrice + mmFeeBuy + transferFeeOut + otherFees`
- **Sell-Side Fees:**
  `sellFees = mmFeeSell + transferFeeIn`
- **Projected Net Profit (`In Stock`):**
  `projectedProfit = targetSellPrice - totalCost - sellFees`
- **Trade Cost Basis & Surplus:**
  `rawBasis = outgoingTotalCost + (addedByMe ? cashAmount : 0) - (receivedFromOther ? cashAmount : 0) + tradeMmFee + tradeTransferFee`
  `incomingBuyPrice = max(0, rawBasis)`
  `realizedTradeSurplus = max(0, -rawBasis)`
- **Realized Net Profit / Loss:**
  - If `status === 'sold'`: `actualSellPrice - totalCost - sellFees`
  - If `status === 'traded'`: `realizedTradeSurplus`
  - If `status === 'refunded'`:
    `saleInflow = (priorStatus === 'sold') ? (actualSellPrice - sellFees) : 0`
    `realizedProfit = (saleInflow + refundRecovered) - (totalCost + refundPaidBack + refundTransferFee)`
- **Cash Tied Up in Stock:**
  Sum of `totalCost` across all deals where `status === 'in_stock'`.
- **Dual Aging Clocks (`In Stock`):**
  `heldDays = floor((now - acquiredAt) / 86_400_000)`
  `cashLockedDays = floor((now - capitalOriginAt) / 86_400_000)`
  Severity: `'urgent'` if `cashLockedDays >= agingUrgentDays` (`5`), `'warn'` if `>= agingWarnDays` (`3`), else `'fresh'`.

---

## 6. Security, Privacy & Field-Visibility Matrix

| Data Field | Owner App UI (`/app`) | `Copy FB Caption` | `Copy MM Handover` | ZIP `summary.txt` | `24h HD Proof Link` (`/p/[token]`) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Riot Password** | **Not Stored** | Never | Never | Never | Never |
| **Riot Login Username** | Masked (`va••••92`), click to reveal | **Never** | Visible | **Never** | **Never** |
| **Bound Email** | Visible (with autocomplete) | **Never** | **Never** | **Never** | **Never** |
| **Buy Price / Fees / Profit** | Visible | **Never** | **Never** | **Never** | **Never** |
| **Target Sell Price** | Visible | Visible | **Never** | **Never** | **Never** |
| **Internal Notes & Drive URL** | Visible | **Never** | **Never** | **Never** | **Never** |
| **Acquisition Middleman URL** | Visible | **Never** | Visible (when recorded) | **Never** | **Never** |
| **Owner Chain FB Links** | Visible | **Never** | Visible (ordinal, links only) | Visible (numbered) | Visible (numbered) |
| **3 Trust Flags** | Visible | Visible (emoji) | **Never** | Visible | Visible |
| **Ranks & Highlight** | Visible | **Never** | **Never** | Visible | Visible |
| **Skin Image & Proof Files** | Visible (presigned URLs) | Attached manually by user | Attached manually by user | Included in ZIP | Visible (presigned URLs) |

---

## 7. Design System & UX Requirements

Derived from [flipvault-design/SKILL.md](../.agents/skills/flipvault-design/SKILL.md) and the locked [Figma Design System](https://www.figma.com/design/TxUhJqNO9hx5TBUiz3IIbB):

- **Visual Hybrid:** **Wise** (crisp white light-mode fintech shell, bold `tabular-nums` currency, `#9FE870` lime primary pills, 4-circle handover row, vertical fee-to-profit ladder) × **DICE** (full-bleed Canva skin showcase banners with floating dark glass pills) × **Tiimo** (calm semantic status pills, budget cap progress bar, friction-free Quick-Add drawer).
- **Theming & Single-Elevation Rule:** Apple Light Mode default (`#F2F4F7` canvas, `#FFFFFF` surface, `#526071` muted text at `>= 5.7:1` contrast) with 1-tap OLED Dark Mode switch (`#0A0B0E` canvas, `#14171D` surface, `#9AA6B8` muted text at `>= 6.8:1` contrast). Light cards use subtle shadow only; Dark cards use `1px` hairline border only (no ghost cards, no nested cards).
- **Typography & Iconography:** Platform sans (`SF Pro` / system-ui) with optical size-specific tracking (`-0.025em` hero figures, `-0.02em` headings, `0` body) and `Geist Mono` for deal codes and masked usernames. Consistent `1.8px` Lucide SVG icons only (zero emojis or raw unicode glyphs).
- **Mobile Ergonomics & Fluid Motion:** `44–48px` minimum tap targets, floating translucent bottom dock respecting `env(safe-area-inset-bottom)`, custom `DraggableSheet` 1:1 draggable sheets, critically damped `motion/react` springs (`bounce: 0` default), and `navigator.vibrate(8)` haptic feedback aligned with primary copy/save actions.
- **Accessibility Floor:** WCAG AA contrast across both themes, `:focus-visible` rings, semantic `<button>` / `<nav>` / `<main>` elements, `aria-live="polite"` toasts, and support for `prefers-reduced-motion`, `prefers-reduced-transparency`, and `prefers-contrast`.

---

## 8. Technical Architecture & Data Model

### System Architecture

```mermaid
flowchart LR
  User["Browser / Android PWA"] --> Landing["/ Entry Page"]
  Landing --> Demo["/demo Sandbox"]
  Landing --> App["/app Owner Workspace"]
  PublicBuyer["Buyer / Middleman"] --> Share["/p/[token] 24h HD Proof"]

  Demo --> DemoRepo["DemoRepository (localStorage)"]
  App --> AuthGuard["Neon Auth + OWNER_EMAIL Check"]
  AuthGuard --> NeonRepo["NeonRepository (Server Actions)"]
  NeonRepo --> Drizzle["Drizzle ORM -> Neon Postgres"]
  NeonRepo --> Storage["StorageProvider -> Neon S3 Presigned URLs"]
  Share --> Drizzle
  Share --> Storage
```

### Entity-Relationship Diagram

```mermaid
erDiagram
  workspace_settings {
    uuid id PK
    text owner_email UK
    int budget_cap
    int default_mm_fee_buy
    int default_transfer_fee_out
    int default_transfer_fee_in
    int aging_warn_days
    int aging_urgent_days
    int next_deal_seq
    text stock_view_mode
    text current_owner_fb_url
    jsonb saved_middlemen
  }
  deals {
    uuid id PK
    text deal_code UK
    text login_username
    text bound_email
    text current_rank
    text peak_rank
    text status
    text prior_status
    int buy_price
    int target_sell_price
    int actual_sell_price
    int mm_fee_buy
    int mm_fee_sell
    int transfer_fee_out
    int transfer_fee_in
    int other_fees
    int refund_paid_back
    int refund_recovered
    int refund_transfer_fee
    text drive_backup_url
    text acquisition_mm_fb_url
    boolean has_wtr
    boolean has_receipts
    boolean clean_premier
    timestamp acquired_at
    timestamp capital_origin_at
    timestamp closed_at
  }
  trades {
    uuid id PK
    text cash_direction
    int cash_amount
    int trade_mm_fee
    int trade_transfer_fee
    int realized_surplus
    timestamp traded_at
  }
  trade_legs {
    uuid id PK
    uuid trade_id FK
    uuid deal_id FK
    text direction
  }
  owner_chain_entries {
    uuid id PK
    uuid deal_id FK
    int position
    text owner_name
    text fb_profile_url
  }
  proof_files {
    uuid id PK
    uuid deal_id FK
    text category
    text storage_key
    text display_name
    int file_size_bytes
  }
  share_links {
    uuid id PK
    uuid deal_id FK
    text token UK
    timestamp expires_at
    timestamp revoked_at
  }

  deals ||--o{ owner_chain_entries : has
  deals ||--o{ proof_files : stores
  deals ||--o{ share_links : shares
  trades ||--|{ trade_legs : connects
  deals ||--o{ trade_legs : participates
```

### Stack Rationale
- **Neon over Supabase (Free Tier):** `1 GB` Postgres + `5 GB` S3-compatible Object Storage + `Neon Auth` (Better Auth) + instant scale-to-zero auto-wake (recruiter portfolio demos never break from 7-day inactivity pauses).
- **Direct S3 Presigned `PUT` Uploads:** Prevents hitting Vercel's serverless request body limit (`4.5 MB`) when uploading untouched Canva PNGs and multiple proof screenshots.
- **`StorageProvider` Abstraction:** Keeps Neon S3 behind a clean interface so optional Google Drive sync can be added later without touching UI or business logic.

---

## 9. Phased Roadmap

### Phase 1 — Core MVP (Current Scope)
- Next.js App Router scaffold + Apple Light/Dark token system + installable Android PWA manifest
- Pure domain engine (`calculations`, `templates`, `duplicate-check`) with Vitest test suite
- Interactive `/demo` sandbox (`localStorage` + generated PNG assets)
- Drizzle ORM schema + Neon Auth (`OWNER_EMAIL` allowlist) + Neon S3 `StorageProvider`
- Full mobile & desktop screens (`Overview`, `In Stock` Cards/Compact, `Deal Detail`, `History`, `Settings`, `Quick-Add`, `Mark Sold`, `Record Trade`, `Mark Refunded`, `/p/[token]` 24h HD Proof Link)

### Phase 2 — Post-MVP Enhancements
- Offline entry queue & background sync (Service Worker / IndexedDB) for spotty mobile data
- Android Web Push notifications (or webhook alerts) when `cashLockedDays >= 5`
- Optional Google Drive `StorageProvider` adapter for automated cold archiving
- Multi-account (`2-for-1` / `1-for-2`) trade UI leveraging existing `trades` + `trade_legs` schema

---

## 10. Risks & Mitigations

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| **Neon scale-to-zero wake latency (~500ms–1s)** | Slight delay on first request after idle | Use `/demo` as the zero-latency portfolio showcase and render crisp skeleton states on `/app` server loads. |
| **Vercel serverless payload limit (`4.5 MB`)** | Failed uploads of crisp Canva PNGs | Upload directly from browser to Neon S3 using short-lived presigned `PUT` URLs (`@aws-sdk/s3-request-presigner`). |
| **Facebook image re-compression** | Blurry skin showcase posts | Store and download Canva PNGs untouched without client/server re-encoding. |
| **Accidental leakage of Riot usernames, prices, or notes** | Account risk or awkward buyer negotiation | Strict field-visibility matrix enforced in server DTO projections, template builders, and automated Vitest assertions. |
| **Riot Terms of Service exposure on public resume/GitHub** | Recruiter concern | Neutral SaaS framing (*FlipVault — Gaming Asset Flip Tracker*), synthetic demo data only, zero passwords stored, and real workspace gated behind `OWNER_EMAIL`. |
