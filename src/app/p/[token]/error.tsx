"use client";

import { RouteErrorCard } from "@/components/shell/RouteErrorCard";

export default function PublicProofError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <RouteErrorCard
      headerLabel="FlipVault Proof"
      title="Could Not Load Proof Pack"
      description="A temporary connection issue interrupted loading this 24-hour proof pack. Check your connection and select Retry."
      onRetry={reset}
      fallbackLinks={[{ href: "/", label: "Return home" }]}
      testId="public-proof-error-boundary"
    />
  );
}
