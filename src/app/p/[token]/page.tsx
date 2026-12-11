import Link from "next/link";
import { Check, Clock, ShieldOff } from "lucide-react";
import { FlipVaultMark } from "@/components/brand/FlipVaultMark";
import { ThemeToggleButton } from "@/components/theme/ThemeToggleButton";
import { JargonTooltip, type JargonTerm } from "@/components/workspace/JargonTooltip";
import { isDatabaseConfigured } from "@/lib/db";
import {
  formatProofRemainingTime,
  safeExternalHref,
} from "@/lib/domain/format";
import { buildDemoProofArtworkUrl } from "@/lib/domain/demo-proof-svg";
import { createDemoSeedSnapshot } from "@/lib/domain/seed";
import { formatBytes } from "@/lib/domain/storage-validation";
import type { ProofCategory, SkinBannerVariant } from "@/lib/domain/types";
import {
  loadPublicProofPack,
  type PublicProofDbRecord,
} from "@/lib/proof/public-proof";
import { findPublicProofRecordByToken } from "@/lib/repository/neon-repository";
import { getStorageProvider, isS3Configured } from "@/lib/storage/storage-provider";

export const dynamic = "force-dynamic";

const BANNER_CLASS: Record<SkinBannerVariant, string> = {
  "skin-1": "fv-skin-1",
  "skin-2": "fv-skin-2",
  "skin-3": "fv-skin-3",
};

const CATEGORY_LABELS: Record<ProofCategory, string> = {
  skin_image: "Skin Showcase",
  wtr_email: "WTR Email",
  receipt: "Receipt",
  prior_mm_gc: "Prior MM GC",
  other: "Other Proof",
};

async function findDemoProofRecord(
  token: string
): Promise<PublicProofDbRecord | null> {
  const now = new Date();
  if (token === "demo-expired") {
    const seed = createDemoSeedSnapshot(now);
    const deal = seed.deals[0];
    return {
      dealCode: deal.dealCode,
      currentRank: deal.currentRank,
      peakRank: deal.peakRank,
      highlightNote: deal.highlightNote,
      bannerVariant: deal.bannerVariant,
      flags: deal.flags,
      ownerChain: deal.ownerChain,
      proofFiles: [],
      expiresAt: new Date(now.getTime() - 60_000).toISOString(),
      revokedAt: null,
    };
  }
  if (token === "demo-revoked") {
    const seed = createDemoSeedSnapshot(now);
    const deal = seed.deals[0];
    return {
      dealCode: deal.dealCode,
      currentRank: deal.currentRank,
      peakRank: deal.peakRank,
      highlightNote: deal.highlightNote,
      bannerVariant: deal.bannerVariant,
      flags: deal.flags,
      ownerChain: deal.ownerChain,
      proofFiles: [],
      expiresAt: new Date(now.getTime() + 3600_000).toISOString(),
      revokedAt: now.toISOString(),
    };
  }

  if (!token.startsWith("demo-fv-")) {
    return null;
  }

  const seed = createDemoSeedSnapshot(now);
  const code = token.replace("demo-", "").toUpperCase();
  const deal = seed.deals.find((d) => d.dealCode === code);
  if (!deal) return null;

  return {
    dealCode: deal.dealCode,
    currentRank: deal.currentRank,
    peakRank: deal.peakRank,
    highlightNote: deal.highlightNote,
    bannerVariant: deal.bannerVariant,
    flags: deal.flags,
    ownerChain: deal.ownerChain,
    proofFiles: deal.proofFiles.map((file) => ({
      id: file.id,
      category: file.category,
      displayName: file.displayName,
      mimeType: file.mimeType,
      fileSizeBytes: file.fileSizeBytes,
      storageKey: `demo/${deal.dealCode}/${file.displayName}`,
      directUrl: buildDemoProofArtworkUrl(deal.dealCode, file.category),
    })),
    expiresAt: new Date(now.getTime() + 86_400_000).toISOString(),
    revokedAt: null,
  };
}

export default async function PublicProofPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  const isDemoToken = token.startsWith("demo-");
  const result = await loadPublicProofPack(token, {
    findByToken: isDemoToken
      ? findDemoProofRecord
      : isDatabaseConfigured()
        ? (t) => findPublicProofRecordByToken(t)
        : async () => null,
    storageProvider: isS3Configured()
      ? getStorageProvider()
      : {
          async createPresignedGetUrl(key) {
            return `/icons/icon-512.png?key=${encodeURIComponent(key)}`;
          },
        },
  });

  if (!result.ok) {
    return (
      <div className="min-h-dvh fv-bg flex flex-col">
        <header className="w-full max-w-2xl mx-auto px-5 pt-5 pb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FlipVaultMark className="w-7 h-7" />
            <span className="text-sm font-bold tracking-tight" translate="no">
              FlipVault Proof
            </span>
          </div>
          <ThemeToggleButton />
        </header>

        <main className="flex-1 w-full max-w-2xl mx-auto px-5 py-12 flex items-center justify-center">
          <section
            data-testid="public-proof-unavailable"
            className="w-full rounded-2xl fv-surface p-6 text-center space-y-4"
          >
            <div
              className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center"
              style={{
                backgroundColor: "var(--fv-red-soft)",
                color: "var(--fv-red)",
              }}
            >
              <ShieldOff
                className="w-5 h-5"
                strokeWidth={1.8}
                aria-hidden="true"
              />
            </div>
            <h1 className="fv-h1 font-bold">Proof Link Unavailable</h1>
            <p className="text-sm fv-muted">
              {result.reason === "expired"
                ? "This 24-hour HD proof link has expired."
                : result.reason === "revoked"
                  ? "The seller has revoked this proof link."
                  : "This proof link does not exist or is no longer active."}
            </p>
            <Link
              href="/"
              className="min-h-[44px] px-5 rounded-full fv-btn-secondary text-xs font-semibold inline-flex items-center justify-center"
            >
              Return home
            </Link>
          </section>
        </main>
      </div>
    );
  }

  const { payload } = result;
  const skinProof = payload.proofFiles.find((f) => f.category === "skin_image");

  return (
    <div className="min-h-dvh fv-bg flex flex-col">
      <header className="w-full max-w-2xl mx-auto px-4 sm:px-5 pt-5 pb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FlipVaultMark className="w-8 h-8" />
          <div className="text-xs">
            <div className="font-bold" translate="no">
              {payload.dealCode} HD Proof Pack
            </div>
            <div
              data-testid="public-proof-expiry"
              className="fv-muted inline-flex items-center gap-1 fv-tabular"
            >
              <Clock className="w-3 h-3" strokeWidth={1.8} aria-hidden="true" />
              <span>{formatProofRemainingTime(payload.expiresAt)}</span>
            </div>
          </div>
        </div>
        <ThemeToggleButton />
      </header>

      <main
        data-testid="public-proof-page"
        className="w-full max-w-2xl mx-auto px-4 sm:px-5 pb-12 space-y-5"
      >
        {/* DICE Full-Bleed Showcase */}
        <section className="rounded-2xl fv-surface overflow-hidden">
          <div
            className={`relative min-h-56 sm:min-h-64 w-full ${BANNER_CLASS[payload.bannerVariant]} p-5 flex flex-col justify-between gap-4 overflow-hidden`}
          >
            {skinProof?.url && (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element -- untouched original media */}
                <img
                  src={skinProof.url}
                  alt={`${payload.dealCode} skin showcase`}
                  className="absolute inset-0 w-full h-full object-cover fv-proof-outline"
                />
                <div
                  className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/35"
                  aria-hidden="true"
                />
              </>
            )}

            <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold px-3 py-1 rounded-full fv-rank-pill max-w-full break-words">
                {payload.currentRank}
              </span>
              <span className="text-xs font-semibold px-3 py-1 rounded-full fv-glass-pill fv-mono">
                {payload.dealCode}
              </span>
            </div>

            <div className="relative z-10 min-w-0">
              <div className="text-xs text-white/80 font-medium">
                Peak {payload.peakRank}
              </div>
              <h1 className="text-xl font-bold text-white tracking-tight mt-0.5 break-words">
                {payload.highlightNote || "Valorant Account Showcase"}
              </h1>
            </div>
          </div>

          <div className="p-4 flex flex-wrap gap-2 text-xs">
            {[
              { label: "WTR", active: payload.flags.wtr, tooltip: "wtr" as JargonTerm, align: "left" as const },
              { label: "Receipts", active: payload.flags.receipts, tooltip: null, align: "left" as const },
              {
                label: "Clean Premier",
                active: payload.flags.cleanPremier,
                tooltip: "cleanPremier" as JargonTerm,
                align: "right" as const,
              },
            ].map((flag) => (
              <span
                key={flag.label}
                className="inline-flex items-center gap-1"
              >
                <span
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full font-semibold"
                  style={
                    flag.active
                      ? {
                          backgroundColor: "var(--fv-green-soft)",
                          color: "var(--fv-green)",
                        }
                      : {
                          backgroundColor: "var(--fv-subtle)",
                          color: "var(--fv-muted)",
                        }
                  }
                >
                  {flag.active && (
                    <Check
                      className="w-3.5 h-3.5"
                      strokeWidth={1.8}
                      aria-hidden="true"
                    />
                  )}
                  <span>{flag.label}</span>
                </span>
                {flag.tooltip && (
                  <JargonTooltip term={flag.tooltip} align={flag.align} />
                )}
              </span>
            ))}
          </div>
        </section>

        {/* Owner Chain */}
        <section className="rounded-2xl fv-surface fv-divide-y overflow-hidden">
          <h2 className="px-4 py-3 text-sm font-bold">
            Owner Chain (1st Owner → Current)
          </h2>
          {payload.ownerChain.length === 0 ? (
            <div className="px-4 py-3 text-xs fv-muted">
              No owner chain entries listed.
            </div>
          ) : (
            payload.ownerChain.map((entry, idx) => {
              const safeHref = safeExternalHref(entry.fbProfileUrl);
              return (
                <div key={entry.id} className="px-4 py-3 text-xs space-y-0.5">
                  <div className="font-bold break-words">
                    {idx + 1}. {entry.ownerName || `Owner ${idx + 1}`}
                  </div>
                  {safeHref ? (
                    <a
                      href={safeHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="fv-muted underline underline-offset-2 break-words max-w-full inline-block hover:opacity-80"
                    >
                      {entry.fbProfileUrl}
                    </a>
                  ) : (
                    <div className="fv-muted break-words">
                      {entry.fbProfileUrl}
                    </div>
                  )}
                  {entry.note && <div className="fv-muted break-words">{entry.note}</div>}
                </div>
              );
            })
          )}
        </section>

        {/* Full-Resolution Proof Files */}
        <section className="rounded-2xl fv-surface fv-divide-y overflow-hidden">
          <h2 className="px-4 py-3 text-sm font-bold">
            Attached HD Proof Files
          </h2>
          {payload.proofFiles.length === 0 ? (
            <div className="px-4 py-3 text-xs fv-muted">
              No proof files attached.
            </div>
          ) : (
            payload.proofFiles.map((file) => (
              <div key={file.id} className="p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="font-bold break-words">{file.displayName}</div>
                    <div className="fv-muted">
                      {CATEGORY_LABELS[file.category]} ·{" "}
                      {formatBytes(file.fileSizeBytes)}
                    </div>
                  </div>
                  <a
                    href={file.url}
                    target="_blank"
                    rel="noreferrer"
                    className="min-h-[44px] px-3.5 rounded-full fv-btn-secondary font-semibold inline-flex items-center shrink-0 whitespace-nowrap"
                  >
                    Open original
                  </a>
                </div>
                {file.mimeType.startsWith("image/") && (
                  /* eslint-disable-next-line @next/next/no-img-element -- untouched original media */
                  <img
                    src={file.url}
                    alt={file.displayName}
                    className="w-full rounded-xl object-contain max-h-96 fv-subtle fv-proof-outline"
                  />
                )}
              </div>
            ))
          )}
        </section>
      </main>
    </div>
  );
}
