---
name: flipvault-design
description: >-
  Enforces FlipVault's Apple HIG × Wise × DICE × Tiimo design system, anti-AI-slop rules,
  polish critique pass, and accessibility audit. Use whenever designing, building, or refining
  any UI screen, component, Figma frame, or interactive prototype for FlipVault.
---

# FlipVault Frontend Design Skill

Applies the 4-stage frontend craft pipeline (aesthetic commitment, locked tokens, visual critique pass, and technical UI audit) tailored specifically for **FlipVault** on mobile (Android Poco M3 Pro 5G, 360–393px) and desktop.

## 1. Aesthetic Direction (Never Generic AI Slop)

Commit strictly to the **Wise × DICE × Tiimo Hybrid** in **Apple Light Mode by default**, with a full **OLED Dark Mode switch**:

- **Wise (Fintech Shell & Math):** Crisp white surfaces on soft neutral grey canvas, bold `tabular-nums` PHP figures, circular quick-action buttons (`FB Post`, `MM Text`, `ZIP Pack`, `24h Link`), vertical fee-to-profit breakdown ladders, and high-contrast `#9FE870` lime primary pills.
- **DICE (Visual Media):** Full-bleed edge-to-edge Canva skin showcase banners on Visual Cards and the Account Detail hero, with crisp floating glass rank/aging pills over artwork. Never compress or blur downloaded Canva PNGs.
- **Tiimo (Calm UX):** Generous Apple radii (`16px`–`28px`), soft tinted semantic badges for aging (`3d` amber, `5d+` red) and missing proof, calm Budget Cap progress bar, and a 15-second Quick-Add bottom sheet that prevents data-entry fatigue.

### Strict Ban List
- No generic blue/purple SaaS gradients or neon "esports gamer" glow effects.
- No "glass on glass" (never stack translucent blurred panels on top of each other; reserve `backdrop-filter: blur` strictly for floating navigation docks and pills floating over skin banners).
- No heavy drop shadows — use delicate `1px` hairlines and subtle elevation.
- No dense multi-column spreadsheets on mobile viewports.

## 2. Design System & Tokens

Load [references/tokens.md](./references/tokens.md) before writing CSS/Tailwind tokens or creating Figma variables. Key non-negotiables:

- **Typography:** Tight display tracking (`tracking-tight`) on headings and hero balances; `font-variant-numeric: tabular-nums` on every `₱` currency figure, percentage, fee, and day counter; minimum `12px` text everywhere.
- **Touch Ergonomics:** Minimum `44×44px` tap targets on all mobile buttons, bottom-dock tabs, toggles, and chips.
- **Inventory Dual View:** The `In Stock` view MUST provide a segmented toggle between **Cards** (DICE full-bleed skin banners) and **Compact** (Wise tight scannable rows).
- **Motion & Fluid Physics (Emil Kowalski `apple-design` + Motion + Vaul):**
  - **Response on pointer-down:** instant `scale(0.97)` press feedback (`100ms ease-out`), zero artificial debounce on primary taps.
  - **Critically damped springs by default:** `type: "spring", bounce: 0, duration: 0.35` for UI transitions; reserve slight bounce (`bounce: 0.2`) *only* after momentum-driven gestures (flicking/dragging sheets).
  - **Direct manipulation for sheets:** Use **Vaul** (or Pointer Events with `setPointerCapture`) for the Quick-Add and Mark Sold drawers — 1:1 drag tracking, rubber-banding at boundaries, Apple momentum projection on flick, interruptible mid-flight, and subtle background depth scaling.
  - **Multimodal harmony:** Optional subtle Android Vibration API pulse (`navigator.vibrate(8)`) fired on the exact frame of meaningful commits (Copy FB Caption, Save Deal).
  - **Three accessibility media queries:** Honor `prefers-reduced-motion: reduce` (gentle opacity cross-fade instead of slides), `prefers-reduced-transparency: reduce` (solid dock fallback), and `prefers-contrast: more` (defined contrasting borders).
  - **Optical typography:** Size-specific tracking (`-0.025em` on hero PHP figures, `-0.02em` on headings, `0` on body, `+0.01em` on `12px` labels) with `font-optical-sizing: auto`.

## 3. Mandatory Polish Pass (After Building Any Screen)

Before considering any screen complete, run this 6-point critique and fix issues immediately:

1. **Whitespace & Rhythm:** Check 4pt/8pt spacing consistency and generous breathing room around hero numbers.
2. **Light & Dark Parity:** Verify contrast, hairline borders, and tinted status pills in BOTH Apple Light Mode and Dark Mode.
3. **Mobile Thumb Reach:** Confirm primary actions (`+ Quick Add`, `Copy FB Caption`, `Save Deal`) sit comfortably within thumb reach on a `390px` screen with zero horizontal overflow.
4. **Real States:** Implement crisp empty states, skeleton loading states, and inline validation (including the loud red warning banner for previously `Refunded` Riot usernames).
5. **Privacy By Default:** Verify Riot login usernames render masked (`va••••92`) until explicitly toggled, and verify public `Copy FB Caption` / `24h Proof Link` views never leak usernames, bound emails, buy prices, or profits.
6. **Zero Redundant Chrome:** Remove any label, divider, or card wrapper that repeats information already visible nearby.

## 4. Technical & Accessibility Audit (Before Shipping)

- WCAG AA contrast (`>= 4.5:1` for body text, `>= 3:1` for large text and UI icons) across Light and Dark modes.
- Semantic HTML (`<main>`, `<nav>`, `<article>`, `<button>` vs `<a>`), visible keyboard focus rings (`focus-visible:ring-2`), and explicit `aria-label` on icon-only buttons.
- Numeric inputs use `inputMode="decimal"` / `inputMode="numeric"` so Android opens the number pad cleanly during Quick-Add.
- Respect `env(safe-area-inset-bottom)` on the floating mobile bottom dock and Quick-Add sheet.
