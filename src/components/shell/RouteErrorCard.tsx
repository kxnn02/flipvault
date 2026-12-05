"use client";

import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { ThemeToggleButton } from "@/components/theme/ThemeToggleButton";

interface FallbackLink {
  href: string;
  label: string;
}

interface RouteErrorCardProps {
  headerLabel: string;
  title: string;
  description: string;
  onRetry: () => void;
  fallbackLinks: FallbackLink[];
  testId?: string;
}

export function RouteErrorCard({
  headerLabel,
  title,
  description,
  onRetry,
  fallbackLinks,
  testId,
}: RouteErrorCardProps) {
  return (
    <div className="min-h-dvh fv-bg flex flex-col">
      <header className="w-full max-w-2xl mx-auto px-5 pt-5 pb-3 flex items-center justify-between">
        <span className="text-sm font-bold tracking-tight" translate="no">
          {headerLabel}
        </span>
        <ThemeToggleButton />
      </header>

      <main className="flex-1 w-full max-w-2xl mx-auto px-5 py-10 flex items-center justify-center">
        <section
          data-testid={testId}
          className="max-w-md w-full rounded-2xl fv-surface p-6 space-y-4"
        >
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center"
            style={{
              backgroundColor: "var(--fv-red-soft)",
              color: "var(--fv-red)",
            }}
          >
            <AlertTriangle
              className="w-5 h-5"
              strokeWidth={1.8}
              aria-hidden="true"
            />
          </div>

          <h1 className="fv-h1 font-bold">{title}</h1>
          <p className="text-sm fv-muted leading-relaxed">{description}</p>

          <div className="flex flex-col gap-2 pt-2">
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[48px] px-5 rounded-full fv-btn-primary text-sm font-bold inline-flex items-center justify-center gap-2"
            >
              <RotateCcw
                className="w-4 h-4"
                strokeWidth={2}
                aria-hidden="true"
              />
              <span>Retry</span>
            </button>

            {fallbackLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="min-h-[44px] px-5 rounded-full fv-btn-secondary text-xs font-semibold inline-flex items-center justify-center"
              >
                {link.label}
              </Link>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
