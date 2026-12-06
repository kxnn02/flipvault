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

## Delivery & git workflow

- **Ticket before coding**: Before implementing a feature or user-reported behavioral/UX fix, draft or update `.scratch/<feature-slug>/spec.md` and a numbered ticket (`issues/NN-<slug>.md`, see `.agents/skills/to-tickets/SKILL.md`) and align with the user first.
- **One ticket per session**: Implement one numbered ticket per session on its own feature branch rather than batching multiple tickets, keeping context lean for fresh-session handoffs. Use `.agents/skills/tdd/SKILL.md` for non-trivial logic, run `.agents/skills/deslop/SKILL.md` on the branch diff against `main`, run `typecheck`, `lint`, `test`, `build`, and `test:e2e`, and run `.agents/skills/code-review/SKILL.md` against `main` before reporting done.
- **Agent verifies in a real browser**: Before reporting done, verify UI changes yourself in a real browser (Chrome via `browser` subagent when Chrome remote debugging is enabled, and Playwright E2E across `mobile-poco-m3-pro` + `desktop-1440` against the built app) — never skip runtime browser verification.
- **User verifies locally before pushing `main`**: Stop after local commits and verification — present the branch, diff summary, and test results, and wait for explicit approval before merging into `main`, pushing schema changes to Neon `main`, or running `git push` (which auto-deploys Vercel production).
- **Local environment & Neon `dev` branch**: Windows PowerShell 5.1 (avoid `&&`); never print or commit `.env.local` or `.neon`. Local `.env.local` targets the isolated Neon `dev` branch (`br-proud-paper-bibzk9b4`, bucket `uploads-dev`, `allow_localhost: true`) for local Google Sign-In and S3 testing — keep Neon `main` (`br-cold-rice-bip5ixlr`) locked down.

## Agent skills

### Issue tracker

Issues and specs live as local markdown files under `.scratch/<feature-slug>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five canonical roles (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout (`GLOSSARY.md` + `docs/adr/` at repo root, created lazily when needed). See `docs/agents/domain.md`.
