# FlipVault

A mobile-first gaming asset reselling inventory, P&L ledger, and proof-pack manager — designed with an Apple Light/Dark hybrid aesthetic (Wise × DICE × Tiimo) and backed by a zero-cost serverless Postgres stack.

**Live App:** [flipvault-beta.vercel.app](https://flipvault-beta.vercel.app) · **Interactive Demo Sandbox:** [flipvault-beta.vercel.app/demo](https://flipvault-beta.vercel.app/demo)

> **Portfolio & Security Note:** Live deployments include an interactive browser-only **Demo Sandbox** with synthetic sample listings so anyone can explore Quick-Add, Trades, Refunds, and Exports safely. Real workspace data is locked behind single-owner authentication, login handles are masked by default, and **zero account passwords are ever stored**.

---

## Product Docs & Design System

- **Product Requirements Document (PRD):** [docs/PRD.md](docs/PRD.md)
- **Figma Design System & Screens (Light + Dark Variable Modes):** [View on Figma](https://www.figma.com/design/TxUhJqNO9hx5TBUiz3IIbB)
- **Design Rules & Tokens:** [.agents/skills/flipvault-design/SKILL.md](.agents/skills/flipvault-design/SKILL.md)

---

## Core Features (Phase 1 MVP)

- **15-Second Mobile Quick-Add:** Custom draggable Apple-style bottom sheet (`DraggableSheet` with `motion` springs and 1:1 pointer drag-to-dismiss), live projected net profit calculation, editable per-deal middleman & bank transfer fees, and automatic duplicate / prior-refund history warnings.
- **Inventory Views (`Cards` & `Compact`):** Switch between full-bleed skin showcase cards and dense scannable rows, with `Aging 3d+` and `Missing Proof` filters.
- **Multi-Hop Trade Cost Carryover:** Links traded-out deals to incoming deals (straight trade or cash added in either direction), preserves exact cost basis across trade chains, and tracks both **Held Days** and **Total Cash Locked Days**.
- **Post-Sale & Domino Refund Accounting:** Marks any deal (`In Stock`, `Sold`, or `Traded`) as `Refunded` while preserving original pricing/fees and recording paid-back & recovered amounts for exact net P&L.
- **1-Tap Handover & Proof Packs:**
  - **Copy FB Caption** (public-safe listing copy — zero username or buy price)
  - **Copy MM Handover** (structured middleman text with numbered owner chain)
  - **Download Proof Pack ZIP** (untouched original PNGs + receipts + `summary.txt`)
  - **24h Read-Only HD Proof Link** (expiring web link stripping all private/financial fields)
- **Zero-Bookkeeping Capital Dashboard:** Tracks cash tied up in active inventory, optional budget cap progress bar, monthly & all-time net profit, and average turn time.

---

## Tech Stack

- **Framework:** Next.js (App Router), React, TypeScript, Tailwind CSS
- **UI & Motion:** `motion` (Apple critically damped springs & custom `DraggableSheet` bottom drawers), `lucide-react`
- **Database, Auth & Storage:** Neon Serverless Postgres + Drizzle ORM + Neon Auth + Neon Object Storage (abstracted behind a `StorageProvider` interface)
- **Deployment:** Vercel (Installable Android PWA)

---

## Roadmap

- [x] Product discovery, edge-case audit (`/grill-me`), and data model specification
- [x] Interactive UI/UX prototype & custom design system skill (`flipvault-design`)
- [x] Figma Design System (Light/Dark variable modes) & Mobile/Desktop screens
- [x] Phase 1 MVP: Next.js + Demo Sandbox + Drizzle ORM + Neon Auth & Object Storage
- [ ] Phase 2: Offline entry queue & Android aging push notifications
