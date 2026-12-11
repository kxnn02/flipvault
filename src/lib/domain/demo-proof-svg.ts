import type {
  ProofCategory,
  SkinBannerVariant,
  VerificationFlags,
} from "./types";

export const VALID_PROOF_CATEGORIES: readonly ProofCategory[] = [
  "skin_image",
  "wtr_email",
  "receipt",
  "prior_mm_gc",
  "other",
] as const;

const VALID_PROOF_CATEGORY_SET = new Set<string>(VALID_PROOF_CATEGORIES);

export function isValidProofCategory(value: string): value is ProofCategory {
  return VALID_PROOF_CATEGORY_SET.has(value);
}

export interface PublicDemoProofDeal {
  dealCode: string;
  currentRank: string;
  peakRank: string;
  highlightNote: string;
  bannerVariant: SkinBannerVariant;
  flags: VerificationFlags;
  ownerChainCount: number;
}

export function buildDemoProofArtworkUrl(
  dealCode: string,
  category: ProofCategory
): string {
  return `/api/demo-proof-artwork/${encodeURIComponent(dealCode)}/${encodeURIComponent(category)}`;
}

export function escapeXml(input: string): string {
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function truncateText(input: string, maxLength: number): string {
  const trimmed = input.trim();
  if (trimmed.length <= maxLength) return trimmed;
  return `${trimmed.slice(0, maxLength - 1).trimEnd()}…`;
}

const SKIN_PALETTES: Record<
  SkinBannerVariant,
  { start: string; mid: string; end: string; glow: string; accent: string }
> = {
  "skin-1": {
    start: "#0F172A",
    mid: "#1E1B4B",
    end: "#090D16",
    glow: "#6366F1",
    accent: "#9FE870",
  },
  "skin-2": {
    start: "#1A101E",
    mid: "#2B1712",
    end: "#0D0B10",
    glow: "#F59E0B",
    accent: "#FCD34D",
  },
  "skin-3": {
    start: "#0B1928",
    mid: "#1D1538",
    end: "#090B12",
    glow: "#0EA5E9",
    accent: "#7DD3FC",
  },
};

function renderFlagPill(
  x: number,
  y: number,
  width: number,
  label: string,
  active: boolean,
  darkSurface: boolean
): string {
  const bg = active
    ? darkSurface
      ? "rgba(159, 232, 112, 0.16)"
      : "#E9F8DF"
    : darkSurface
      ? "rgba(255, 255, 255, 0.08)"
      : "#F1F5F9";
  const stroke = active
    ? darkSurface
      ? "rgba(159, 232, 112, 0.45)"
      : "#B7E69C"
    : darkSurface
      ? "rgba(255, 255, 255, 0.16)"
      : "#CBD5E1";
  const textColor = active
    ? darkSurface
      ? "#9FE870"
      : "#163300"
    : darkSurface
      ? "#94A3B8"
      : "#64748B";
  const prefix = active ? "✓ " : "— ";

  return `<g transform="translate(${x}, ${y})">
    <rect width="${width}" height="40" rx="20" fill="${bg}" stroke="${stroke}" stroke-width="1.5"/>
    <text x="${width / 2}" y="25" text-anchor="middle" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="16" font-weight="700" fill="${textColor}">${escapeXml(prefix + label)}</text>
  </g>`;
}

function renderSkinShowcaseSvg(deal: PublicDemoProofDeal): string {
  const palette = SKIN_PALETTES[deal.bannerVariant] ?? SKIN_PALETTES["skin-1"];
  const code = escapeXml(deal.dealCode);
  const rank = escapeXml(truncateText(deal.currentRank || "Unchecked", 28));
  const peak = escapeXml(
    truncateText(deal.peakRank || "Unchecked", 28).toUpperCase()
  );
  const highlight = escapeXml(
    truncateText(deal.highlightNote || "Valorant Account Showcase", 54)
  );

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 675" width="1200" height="675" role="img" aria-label="${code} Skin Showcase">
  <title>${code} Skin Showcase — FlipVault Demo Proof</title>
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${palette.start}"/>
      <stop offset="55%" stop-color="${palette.mid}"/>
      <stop offset="100%" stop-color="${palette.end}"/>
    </linearGradient>
    <radialGradient id="glow" cx="22%" cy="28%" r="55%">
      <stop offset="0%" stop-color="${palette.glow}" stop-opacity="0.48"/>
      <stop offset="100%" stop-color="${palette.glow}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="675" fill="url(#bg)"/>
  <rect width="1200" height="675" fill="url(#glow)"/>
  <rect x="44" y="44" width="1112" height="587" rx="28" fill="rgba(255,255,255,0.04)" stroke="rgba(255,255,255,0.12)" stroke-width="1.5"/>

  <g transform="translate(84, 88)">
    <rect width="236" height="40" rx="20" fill="rgba(159,232,112,0.16)" stroke="rgba(159,232,112,0.45)" stroke-width="1.5"/>
    <text x="118" y="25" text-anchor="middle" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="16" font-weight="700" fill="${palette.accent}">${rank}</text>
  </g>
  <g transform="translate(972, 88)">
    <rect width="144" height="40" rx="20" fill="rgba(255,255,255,0.10)" stroke="rgba(255,255,255,0.20)" stroke-width="1.5"/>
    <text x="72" y="25" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="16" font-weight="700" fill="#FFFFFF">${code}</text>
  </g>

  <text x="84" y="216" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="22" font-weight="600" fill="rgba(255,255,255,0.72)">SKIN SHOWCASE  ·  PEAK ${peak}</text>
  <text x="84" y="294" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="56" font-weight="800" fill="#FFFFFF">${rank}</text>
  <text x="84" y="366" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="30" font-weight="600" fill="rgba(255,255,255,0.92)">${highlight}</text>

  <line x1="84" y1="436" x2="1116" y2="436" stroke="rgba(255,255,255,0.12)" stroke-width="1.5"/>

  ${renderFlagPill(84, 468, 138, "WTR", deal.flags.wtr, true)}
  ${renderFlagPill(238, 468, 168, "Receipts", deal.flags.receipts, true)}
  ${renderFlagPill(422, 468, 212, "Clean Premier", deal.flags.cleanPremier, true)}

  <text x="84" y="582" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="18" font-weight="600" fill="rgba(255,255,255,0.58)">FlipVault Public Proof Pack  ·  Demo Artwork (No Private Credentials or Pricing)</text>
</svg>`;
}

function renderWtrEmailSvg(deal: PublicDemoProofDeal): string {
  const code = escapeXml(deal.dealCode);
  const statusLabel = deal.flags.wtr ? "WTR Verified" : "WTR Unverified";
  const statusBg = deal.flags.wtr ? "#E9F8DF" : "#F1F5F9";
  const statusColor = deal.flags.wtr ? "#163300" : "#475569";

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 675" width="1200" height="675" role="img" aria-label="${code} WTR Email Proof">
  <title>${code} WTR Email Verification — FlipVault Demo Proof</title>
  <rect width="1200" height="675" fill="#F2F5F7"/>
  <rect x="96" y="56" width="1008" height="563" rx="28" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="2"/>

  <rect x="96" y="56" width="1008" height="84" rx="28" fill="#0F172A"/>
  <rect x="96" y="112" width="1008" height="28" fill="#0F172A"/>
  <circle cx="144" cy="98" r="16" fill="#9FE870"/>
  <text x="144" y="104" text-anchor="middle" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="18" font-weight="800" fill="#163300">✓</text>
  <text x="178" y="105" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="22" font-weight="700" fill="#FFFFFF">Welcome to Riot (WTR) — Creation Email Proof</text>
  <text x="1056" y="105" text-anchor="end" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="18" font-weight="700" fill="#9FE870">${code}</text>

  <g transform="translate(144, 176)">
    <text x="0" y="24" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="16" font-weight="700" fill="#64748B">FROM</text>
    <text x="140" y="24" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="18" font-weight="600" fill="#0F172A">Riot Games Account Services (Demo Verification)</text>
    <text x="0" y="62" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="16" font-weight="700" fill="#64748B">SUBJECT</text>
    <text x="140" y="62" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="18" font-weight="700" fill="#0F172A">Welcome to Riot Games — Account Created</text>
    <text x="0" y="100" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="16" font-weight="700" fill="#64748B">RECIPIENT</text>
    <text x="140" y="100" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="17" font-weight="600" fill="#475569">[Redacted for Public Proof]</text>
  </g>

  <line x1="144" y1="308" x2="1056" y2="308" stroke="#E2E8F0" stroke-width="1.5"/>

  <rect x="144" y="340" width="912" height="172" rx="20" fill="#F8FAFC" stroke="#E2E8F0" stroke-width="1.5"/>
  <g transform="translate(176, 372)">
    <rect width="184" height="36" rx="18" fill="${statusBg}"/>
    <text x="92" y="23" text-anchor="middle" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="15" font-weight="700" fill="${statusColor}">${escapeXml(statusLabel)}</text>
  </g>
  <text x="176" y="446" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="22" font-weight="700" fill="#0F172A">Original creation email verified on file</text>
  <text x="176" y="482" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="17" font-weight="500" fill="#475569">Bound email address and login username are strictly withheld from public proof links.</text>

  <text x="144" y="574" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="16" font-weight="600" fill="#64748B">FlipVault Public Proof Pack  ·  Field-Visibility Boundary Enforced</text>
</svg>`;
}

function renderReceiptSvg(deal: PublicDemoProofDeal): string {
  const code = escapeXml(deal.dealCode);
  const statusLabel = deal.flags.receipts ? "Receipts Verified" : "Receipt Attached";

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 675" width="1200" height="675" role="img" aria-label="${code} Payment Receipt Proof">
  <title>${code} Purchase Receipt — FlipVault Demo Proof</title>
  <rect width="1200" height="675" fill="#EFF4F8"/>
  <rect x="210" y="48" width="780" height="579" rx="28" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="2"/>

  <rect x="210" y="48" width="780" height="108" rx="28" fill="#163300"/>
  <rect x="210" y="124" width="780" height="32" fill="#163300"/>
  <text x="258" y="102" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="26" font-weight="800" fill="#9FE870">Purchase Receipt Proof</text>
  <text x="258" y="132" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="16" font-weight="600" fill="rgba(255,255,255,0.78)">Riot Points / VP Top-Up History  ·  Demo Slip</text>
  <text x="942" y="110" text-anchor="end" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="20" font-weight="700" fill="#FFFFFF">${code}</text>

  <g transform="translate(258, 194)">
    <rect width="196" height="38" rx="19" fill="#E9F8DF"/>
    <text x="98" y="24" text-anchor="middle" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="15" font-weight="700" fill="#163300">✓ ${escapeXml(statusLabel)}</text>
  </g>

  <g transform="translate(258, 272)" font-family="system-ui, -apple-system, Segoe UI, sans-serif">
    <text x="0" y="0" font-size="16" font-weight="600" fill="#64748B">MERCHANT</text>
    <text x="684" y="0" text-anchor="end" font-size="18" font-weight="700" fill="#0F172A">Riot Games / Authorized Top-Up</text>
    <line x1="0" y1="22" x2="684" y2="22" stroke="#E2E8F0" stroke-width="1.5"/>

    <text x="0" y="58" font-size="16" font-weight="600" fill="#64748B">REFERENCE ID</text>
    <text x="684" y="58" text-anchor="end" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="18" font-weight="700" fill="#0F172A">DEMO-RCPT-••••</text>
    <line x1="0" y1="80" x2="684" y2="80" stroke="#E2E8F0" stroke-width="1.5"/>

    <text x="0" y="116" font-size="16" font-weight="600" fill="#64748B">STATUS</text>
    <text x="684" y="116" text-anchor="end" font-size="18" font-weight="700" fill="#15803D">Confirmed</text>
    <line x1="0" y1="138" x2="684" y2="138" stroke="#E2E8F0" stroke-width="1.5"/>

    <text x="0" y="174" font-size="16" font-weight="600" fill="#64748B">DEAL PRICING &amp; FEES</text>
    <text x="684" y="174" text-anchor="end" font-size="17" font-weight="600" fill="#475569">[Redacted in Public Proof]</text>
  </g>

  <rect x="258" y="498" width="684" height="72" rx="16" fill="#F8FAFC" stroke="#E2E8F0" stroke-width="1.5"/>
  <text x="600" y="540" text-anchor="middle" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="16" font-weight="600" fill="#475569">FlipVault Public Proof Pack  ·  Zero Buy Price, Fees, or Profit Exposed</text>
</svg>`;
}

function renderPriorMmGcSvg(deal: PublicDemoProofDeal): string {
  const code = escapeXml(deal.dealCode);
  const chainText = `${deal.ownerChainCount} owner${deal.ownerChainCount === 1 ? "" : "s"} recorded`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 675" width="1200" height="675" role="img" aria-label="${code} Prior MM GC Escrow Proof">
  <title>${code} Prior MM GC Escrow Confirmation — FlipVault Demo Proof</title>
  <rect width="1200" height="675" fill="#0B1220"/>
  <rect x="96" y="52" width="1008" height="571" rx="28" fill="#111827" stroke="rgba(255,255,255,0.12)" stroke-width="1.5"/>

  <rect x="96" y="52" width="1008" height="84" rx="28" fill="#1E293B"/>
  <rect x="96" y="108" width="1008" height="28" fill="#1E293B"/>
  <circle cx="144" cy="94" r="16" fill="#38BDF8"/>
  <text x="144" y="100" text-anchor="middle" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="16" font-weight="800" fill="#082F49">MM</text>
  <text x="178" y="101" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="22" font-weight="700" fill="#FFFFFF">Prior Middleman (MM) Escrow GC</text>
  <text x="1056" y="101" text-anchor="end" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="18" font-weight="700" fill="#9FE870">${code}</text>

  <g transform="translate(144, 174)">
    <rect width="580" height="84" rx="20" fill="#1F2937" stroke="rgba(255,255,255,0.10)" stroke-width="1.5"/>
    <text x="24" y="34" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="14" font-weight="700" fill="#38BDF8">Verified Middleman (Demo)</text>
    <text x="24" y="62" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="18" font-weight="600" fill="#F8FAFC">Account details verified and secured for handover.</text>
  </g>

  <g transform="translate(476, 282)">
    <rect width="580" height="84" rx="20" fill="#163300" stroke="rgba(159,232,112,0.35)" stroke-width="1.5"/>
    <text x="24" y="34" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="14" font-weight="700" fill="#9FE870">Buyer / Current Holder</text>
    <text x="24" y="62" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="18" font-weight="600" fill="#FFFFFF">Confirmed access &amp; owner chain (${escapeXml(chainText)}).</text>
  </g>

  <g transform="translate(144, 390)">
    <rect width="640" height="84" rx="20" fill="#1F2937" stroke="rgba(255,255,255,0.10)" stroke-width="1.5"/>
    <text x="24" y="34" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="14" font-weight="700" fill="#38BDF8">Verified Middleman (Demo)</text>
    <text x="24" y="62" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="18" font-weight="600" fill="#F8FAFC">Escrow closed cleanly. Thank you both!</text>
  </g>

  <line x1="144" y1="518" x2="1056" y2="518" stroke="rgba(255,255,255,0.10)" stroke-width="1.5"/>
  <text x="144" y="566" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="16" font-weight="600" fill="#94A3B8">FlipVault Public Proof Pack  ·  Credentials, Emails &amp; Pricing Never Included</text>
</svg>`;
}

function renderOtherProofSvg(deal: PublicDemoProofDeal): string {
  const code = escapeXml(deal.dealCode);
  const rank = escapeXml(truncateText(deal.currentRank || "Unchecked", 28));

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 675" width="1200" height="675" role="img" aria-label="${code} Other Proof Attachment">
  <title>${code} Additional Proof — FlipVault Demo Proof</title>
  <rect width="1200" height="675" fill="#F2F5F7"/>
  <rect x="96" y="64" width="1008" height="547" rx="28" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="2"/>
  <text x="144" y="144" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="20" font-weight="700" fill="#163300">${code}</text>
  <text x="144" y="216" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="40" font-weight="800" fill="#0F172A">Verified Proof Attachment</text>
  <text x="144" y="266" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="22" font-weight="600" fill="#475569">Rank: ${rank}</text>

  ${renderFlagPill(144, 326, 138, "WTR", deal.flags.wtr, false)}
  ${renderFlagPill(298, 326, 168, "Receipts", deal.flags.receipts, false)}
  ${renderFlagPill(482, 326, 212, "Clean Premier", deal.flags.cleanPremier, false)}

  <line x1="144" y1="448" x2="1056" y2="448" stroke="#E2E8F0" stroke-width="1.5"/>
  <text x="144" y="512" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="18" font-weight="600" fill="#64748B">FlipVault Public Proof Pack  ·  Demo Verification Artwork</text>
</svg>`;
}

export function renderDemoProofSvg(
  deal: PublicDemoProofDeal,
  category: ProofCategory
): string {
  switch (category) {
    case "skin_image":
      return renderSkinShowcaseSvg(deal);
    case "wtr_email":
      return renderWtrEmailSvg(deal);
    case "receipt":
      return renderReceiptSvg(deal);
    case "prior_mm_gc":
      return renderPriorMmGcSvg(deal);
    case "other":
      return renderOtherProofSvg(deal);
  }
}
