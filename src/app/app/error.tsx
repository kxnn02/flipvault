"use client";

import { RouteErrorCard } from "@/components/shell/RouteErrorCard";

export default function LiveAppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <RouteErrorCard
      headerLabel="FlipVault"
      title="Workspace Interrupted"
      description="Could not load your FlipVault workspace right now. This usually clears after a quick retry when mobile data or the database wakes up."
      onRetry={reset}
      fallbackLinks={[
        { href: "/demo", label: "Launch demo sandbox" },
        { href: "/", label: "Return home" },
      ]}
      testId="app-error-boundary"
    />
  );
}
