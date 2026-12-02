# FlipVault

Mobile-first gaming asset flip & proof-pack tracker (Next.js App Router, TypeScript, Tailwind CSS, Drizzle ORM, Neon Postgres/Auth/S3).

## Context pointers

- **Requirements & formulas**: Read `docs/PRD.md` before changing financial math, trade/refund flows, privacy visibility, or database schema.
- **UI & motion**: Load `.agents/skills/flipvault-design/SKILL.md` (Wise × DICE × Tiimo, Apple Light default + OLED Dark switch) before building or editing any UI component or screen. Figma source: `https://www.figma.com/design/TxUhJqNO9hx5TBUiz3IIbB`.

## Non-negotiable invariants

- **Zero passwords**: Store login usernames only; keep account passwords outside FlipVault. Render `login_username` masked (`va••••92`) by default until explicitly revealed.
- **Field-visibility boundary**: Public outputs (`Copy FB Caption`, ZIP `summary.txt`, `/p/[token]` 24h proof links) expose only ranks, 3 flags, highlights, owner chain, and proof media — enforce via explicit column selection and unit tests. `Copy MM Handover` includes username, bound email, and owner chain while omitting buy price, fees, and profit.
- **Integer PHP math**: Store and compute all Philippine Peso amounts as integers; keep `/demo` (`localStorage`) and `/app` (Neon) on the single pure domain layer (`src/lib/domain/`).
- **Untouched media**: Upload and download Canva PNG skin images and proof files via direct S3 presigned URLs behind `StorageProvider` without re-encoding; delete the S3 object whenever its DB record is removed.
- **Owner-only live auth**: Guard every `/app` route and Server Action with `requireOwnerSession()` checking `OWNER_EMAIL`; pass absolute `callbackURL` values to Neon Auth social sign-in.

## Environment gotchas

- **Windows PowerShell**: Run `npm.cmd` and `npx.cmd` instead of `npm`/`npx` (`.ps1` scripts are blocked by execution policy).

## Agent skills

### Issue tracker

Issues and specs live as local markdown files under `.scratch/<feature-slug>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five canonical roles (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout (`GLOSSARY.md` + `docs/adr/` at repo root, created lazily when needed). See `docs/agents/domain.md`.
