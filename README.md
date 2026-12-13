# FlipVault

A mobile-first inventory, P&L ledger, and proof-pack manager for high-turnover gaming asset reselling.

**[Try the Interactive Demo](https://flipvault-beta.vercel.app/demo)** · **[Live App](https://flipvault-beta.vercel.app)** · **[Figma Design System](https://www.figma.com/design/TxUhJqNO9hx5TBUiz3IIbB)** · **[PRD](docs/PRD.md)** · **[Glossary](GLOSSARY.md)**

---

## Product Preview

![FlipVault Desktop In Stock View (Light Mode)](docs/images/desktop-stock-light.png)

<table>
  <tr>
    <td align="center" width="33%">
      <img src="docs/images/mobile-stock-dark.png" alt="FlipVault Mobile Stock View (OLED Dark Mode)" width="260" /><br />
      <sub><strong>Mobile Stock (OLED Dark)</strong><br />Masked handles, aging clocks &amp; 1-tap copy</sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/images/mobile-detail-light.png" alt="FlipVault Deal Detail and Privacy Boundary (Light Mode)" width="260" /><br />
      <sub><strong>Deal Detail &amp; Privacy Boundary</strong><br />Public-safe exports separated from private credentials</sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/images/mobile-overview-light.png" alt="FlipVault Capital Overview Dashboard (Light Mode)" width="260" /><br />
      <sub><strong>Capital Overview</strong><br />Cash tied up, budget cap, realized P&amp;L &amp; attention queue</sub>
    </td>
  </tr>
</table>

---

## Why I Built This

Flipping gaming assets in fast-moving buy/sell groups has a messy operational bottleneck. Most resellers try to track deals in Google Sheets, store proof screenshots in Messenger threads, and draft handover messages in a notepad app—and that setup breaks down quickly:

- **Mobile spreadsheets get abandoned.** Logging buy price, middleman fees, bank transfer fees, ranks, and owner history mid-negotiation on a phone takes too long, so records fall behind and real profit becomes guesswork.
- **Trades and refunds break simple ledgers.** When slow-moving stock gets traded (straight or with cash added) or pulled back after a sale, flat spreadsheets lose track of true cost basis, how long cash has actually been locked up, and net recovery.
- **Proof gets compressed and private data risks leaking.** Re-sending showcase PNGs and receipts through chat apps degrades image quality, while manually copying handover text makes it easy to accidentally paste a login handle or buy price into a public listing.

I built **FlipVault** as an installable mobile-first PWA running on `$0/mo` free-tier infrastructure to fix my own workflow: log an acquisition in under 20 seconds, keep exact P&L across flips, trades, and refunds, monitor working capital at a glance, and share clean, public-safe proof packs in one tap—without ever storing a single password.

---

## Key Features

- **15-Second Mobile Quick-Add:** Draggable bottom sheet with live projected net profit, pre-filled editable middleman/transfer fees, and automatic duplicate or prior-refund history warnings.
- **Inventory, `#N` Search & Multi-FB Captions:** Switch between visual `Cards` and dense `Compact` rows, filter by `Aging 3d+` or `Missing Proof`, search by `#12` / `Account #12` or internal code, and use inline **`Multi FB`** selection to copy a single combined listing caption for multiple accounts in exact tap order.
- **Multi-Hop Trades, Lineage & Refund Accounting:** Carries exact cost basis across trade chains (with cash added in either direction), links multi-hop **Capital Cycle** lineage in Deal Detail, and records post-sale/domino refunds without erasing original pricing or fee history.
- **1-Tap Handover, Saved Middlemen & Lossless Proof Packs:** Separate public-safe exports (**Copy FB Caption**, untouched-PNG **ZIP Pack**, and revocable **24h Proof Links**) from private Clean Provenance handover (**Copy MM Handover** with ordinal owner chain and 1-tap **Acquisition Middleman** chips from Settings **Saved Middlemen**).
- **Capital Overview:** Tracks cash tied up in active inventory, optional budget cap progress, monthly/all-time realized profit, interactive 6-month earnings chart with History drill-down, and average turn time.
- **Privacy by Default:** Zero passwords stored, login handles masked until revealed, single-owner authentication for `/app`, and an open browser-only `/demo` sandbox with synthetic data.

---

## Architecture

```mermaid
flowchart TB
  UI["Next.js App Router UI (WorkspaceApp)"]
  Domain["Shared Pure Domain Layer (src/lib/domain/) — Integer PHP Math, Aging Clocks, Trade Carryover, Privacy Redaction"]

  UI --> Domain

  subgraph DemoMode["/demo Sandbox (Zero Setup)"]
    DemoRepo["DemoWorkspaceRepository"]
    LocalStore["Browser localStorage + Generated SVG/PNG Proofs"]
    DemoRepo --> LocalStore
  end

  subgraph LiveMode["/app Owner Workspace"]
    AuthGuard["requireOwnerSession() — Neon Auth Google OAuth + OWNER_EMAIL"]
    NeonRepo["NeonWorkspaceRepository (Drizzle ORM)"]
    Postgres["Neon Serverless Postgres"]
    S3["Neon Object Storage (Direct Presigned S3 URLs)"]
    AuthGuard --> NeonRepo
    NeonRepo --> Postgres
    NeonRepo --> S3
  end

  subgraph PublicProof["/p/[token] Redacted 24h Proof Link"]
    ProofLoader["loadPublicProofPack() — Explicit Public Column Projection + TTL/Revocation Check"]
    ProofLoader --> Postgres
    ProofLoader --> S3
  end

  UI --> DemoRepo
  UI --> AuthGuard
  Domain --> DemoRepo
  Domain --> NeonRepo
  Domain --> ProofLoader
```

---

## Tech Stack

- **Frontend:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, `motion`, `lucide-react`
- **Backend & Storage:** Neon Serverless Postgres, Drizzle ORM, Neon Auth (Google OAuth), Neon Object Storage (S3 presigned URLs)
- **Testing & Hosting:** Vitest, Playwright (mobile `393×852` + desktop `1440×900`), Vercel (PWA)

---

## Running Locally

### Instant Demo Mode (No Setup Required)

```bash
git clone https://github.com/kxnn02/flipvault.git
cd flipvault
npm install
npm run dev
```

Open [http://localhost:3000/demo](http://localhost:3000/demo) to use the full app with local browser storage.

### Live Workspace (Optional)

1. Copy `.env.example` to `.env.local` and fill in your Neon Postgres, Neon Auth, `OWNER_EMAIL`, and S3 credentials.
2. Push the schema with `DATABASE_URL` set in your shell:
   ```bash
   npx drizzle-kit push
   ```
3. Run `npm run dev` and open [http://localhost:3000/app](http://localhost:3000/app).

### Checks & Tests

```bash
npm run typecheck
npm run lint
npm run test
npm run test:e2e
```
