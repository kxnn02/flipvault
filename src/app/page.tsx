import Link from "next/link";
import { ArrowRight, Calculator, ExternalLink, Layers, Lock, ShieldCheck } from "lucide-react";
import { FlipVaultMark } from "@/components/brand/FlipVaultMark";
import { ThemeToggleButton } from "@/components/theme/ThemeToggleButton";
import { redirectIfAuthenticatedOwner } from "@/lib/auth/server";

const GITHUB_REPO_URL = "https://github.com/kxnn02/flipvault";

export const dynamic = "force-dynamic";

export default async function EntryPage() {
  await redirectIfAuthenticatedOwner();

  return (
    <div className="min-h-dvh fv-bg flex flex-col">
      <header className="w-full max-w-2xl mx-auto px-5 pt-5 pb-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <FlipVaultMark className="w-9 h-9" />
          <span className="text-base font-bold tracking-tight" translate="no">
            FlipVault
          </span>
        </div>
        <ThemeToggleButton />
      </header>

      <main className="flex-1 w-full max-w-2xl mx-auto px-5 py-8 sm:py-14 flex flex-col justify-center gap-8">
        <section className="space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full fv-surface text-xs font-semibold fv-muted">
            <span
              className="w-2 h-2 rounded-full"
              aria-hidden="true"
              style={{ backgroundColor: "var(--fv-green)" }}
            />
            <span>Mobile-first PHP flip &amp; proof-pack tracker</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight leading-[1.12]">
            Track every flip, fee, and proof pack in one vault.
          </h1>

          <p className="text-sm sm:text-base fv-muted leading-relaxed max-w-xl">
            Built for fast mobile bookkeeping with whole-peso P&amp;L math,
            dual trade aging clocks, masked login handles, and untouched Canva
            skin showcases.
          </p>

          <div className="pt-2 flex flex-col sm:flex-row sm:flex-wrap gap-3">
            <Link
              href="/demo"
              className="min-h-[48px] px-6 rounded-full fv-btn-primary text-sm font-bold inline-flex items-center justify-center gap-2"
            >
              <span>Launch demo sandbox</span>
              <ArrowRight
                className="w-4 h-4 shrink-0"
                strokeWidth={1.8}
                aria-hidden="true"
              />
            </Link>

            <Link
              href="/sign-in"
              className="min-h-[48px] px-6 rounded-full fv-btn-secondary text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              <Lock
                className="w-4 h-4 shrink-0"
                strokeWidth={1.8}
                aria-hidden="true"
              />
              <span>Owner sign in</span>
            </Link>

            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="entry-github-link"
              className="min-h-[48px] px-5 rounded-full fv-btn-secondary text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              <span>GitHub</span>
              <ExternalLink
                className="w-4 h-4 shrink-0"
                strokeWidth={1.8}
                aria-hidden="true"
              />
            </a>
          </div>
        </section>

        <section
          aria-label="Key capabilities"
          className="rounded-2xl fv-surface fv-divide-y overflow-hidden"
        >
          <div className="p-4 flex items-start gap-3.5">
            <span className="w-10 h-10 rounded-xl fv-subtle shrink-0 flex items-center justify-center">
              <ShieldCheck
                className="w-5 h-5"
                strokeWidth={1.8}
                aria-hidden="true"
              />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-bold tracking-tight">
                Zero passwords stored
              </h2>
              <p className="text-xs fv-muted mt-0.5 leading-relaxed">
                Login usernames render masked (<span className="fv-mono">va••••92</span>) by default until explicitly revealed. Account passwords never enter FlipVault.
              </p>
            </div>
          </div>

          <div className="p-4 flex items-start gap-3.5">
            <span className="w-10 h-10 rounded-xl fv-subtle shrink-0 flex items-center justify-center">
              <Calculator
                className="w-5 h-5"
                strokeWidth={1.8}
                aria-hidden="true"
              />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-bold tracking-tight">
                Integer PHP deal math
              </h2>
              <p className="text-xs fv-muted mt-0.5 leading-relaxed">
                Whole-peso buy cost, middleman fees, transfer fees, and projected net margins formatted in tabular PHP numerals.
              </p>
            </div>
          </div>

          <div className="p-4 flex items-start gap-3.5">
            <span className="w-10 h-10 rounded-xl fv-subtle shrink-0 flex items-center justify-center">
              <Layers
                className="w-5 h-5"
                strokeWidth={1.8}
                aria-hidden="true"
              />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-bold tracking-tight">
                Interactive browser sandbox
              </h2>
              <p className="text-xs fv-muted mt-0.5 leading-relaxed">
                Explore pre-seeded synthetic accounts locally with Cards and Compact views, OLED Dark Mode, and 1-click Reset Demo.
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
