# FlipVault Design Tokens (Wise × DICE × Tiimo Hybrid)

## Color Tokens

### Apple Light Mode (Default)
| Token | Value | Usage |
| :--- | :--- | :--- |
| `--fv-bg` | `#F2F4F7` | Page canvas |
| `--fv-surface` | `#FFFFFF` | Elevated cards, sheets, sidebar (shadow only, no border — no ghost cards) |
| `--fv-subtle` | `#EAECEF` | Input fills, secondary pills, toggle rails |
| `--fv-border` | `rgba(15, 23, 42, 0.08)` | Hairline dividers inside unified surfaces |
| `--fv-fg` | `#0F172A` | Primary text & hero PHP figures |
| `--fv-muted` | `#526071` | Labels, metadata, timestamps (≥ 5.7:1 WCAG AA contrast) |
| `--fv-accent-bg` | `#9FE870` | Wise lime primary pill buttons & active chips |
| `--fv-accent-fg` | `#163300` | High-contrast text/icons on lime accent |
| `--fv-green` / `--fv-green-soft` | `#15803D` / `#DCFCE7` | Profit figures, `<3d` aging, Proof Ready |
| `--fv-amber` / `--fv-amber-soft` | `#9A3412` / `#FFEDD5` | `3–4d` aging warning, Missing Proof/Email (WCAG AA `>= 6.1:1`) |
| `--fv-red` / `--fv-red-soft` | `#B91C1C` / `#FEE2E2` | `5d+` aging urgent, Refunded status, pullback warning (WCAG AA `>= 5.3:1`) |

### Apple Dark Mode (Switchable)
| Token | Value | Usage |
| :--- | :--- | :--- |
| `--fv-bg` | `#0A0B0E` | OLED-friendly canvas |
| `--fv-surface` | `#14171D` | Elevated cards, sheets, sidebar |
| `--fv-subtle` | `#1D212B` | Input fills, secondary pills, fee breakdown box |
| `--fv-border` | `rgba(255, 255, 255, 0.09)` | 1px hairlines |
| `--fv-fg` | `#F8FAFC` | Primary text & hero PHP figures |
| `--fv-muted` | `#9AA6B8` | Labels, metadata, timestamps (≥ 6.8:1 WCAG AA contrast) |
| `--fv-accent-bg` | `#9FE870` | Primary pill buttons & active chips |
| `--fv-accent-fg` | `#0D1F00` | High-contrast text/icons on lime accent |
| `--fv-green` / `--fv-green-soft` | `#4ADE80` / `rgba(74, 222, 128, 0.14)` | Profit, `<3d` aging, Proof Ready |
| `--fv-amber` / `--fv-amber-soft` | `#FBBF24` / `rgba(251, 191, 36, 0.14)` | `3–4d` aging, Missing Proof |
| `--fv-red` / `--fv-red-soft` | `#F87171` / `rgba(248, 113, 113, 0.15)` | `5d+` aging, Refunded, pullback warning |

## Radii & Elevation (Declare Elevation Once)
- **Cards:** `rounded-2xl` (`16px`) — never nested cards; use hairline `divide-y` inside unified surfaces
- **Bottom Sheets:** `rounded-t-[24px]` (`24px`) with `overscroll-behavior: contain`
- **Floating Bottom Dock:** `rounded-[26px]` with `backdrop-filter: blur(20px) saturate(180%)`
- **Inputs & Thumbnails:** `rounded-xl` (`12px`)
- **Buttons, Chips & Badges:** `rounded-full`
- **Light Mode Elevation:** `0 1px 2px rgba(15, 23, 42, 0.05), 0 4px 12px rgba(15, 23, 42, 0.03)` (borderless cards)
- **Dark Mode Elevation:** `1px solid rgba(255, 255, 255, 0.09)` (hairline only, `box-shadow: none`)

## Typography Scale
- **Hero Currency (Dashboard):** `30px`–`34px`, `font-bold`, `tracking-tight`, `tabular-nums`
- **Page Title:** `24px`, `font-bold`, `tracking-tight`
- **Card Headline / Price:** `15px`–`16px`, `font-bold`, `tabular-nums`
- **Body / Controls:** `14px`, `font-medium`
- **Metadata / Pills / Captions:** `12px` minimum (`text-xs`), never smaller except compact thumbnail codes (`10px`)
