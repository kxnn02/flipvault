import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { LiveWorkspace } from "@/components/app/LiveWorkspace";
import { requireOwnerSession } from "@/lib/auth/server";
import { isDatabaseConfigured } from "@/lib/db";
import { loadNeonSnapshot } from "@/lib/repository/neon-repository";

export const dynamic = "force-dynamic";

export default async function LiveAppPage() {
  const guard = await requireOwnerSession();

  if (!guard.ok) {
    if (guard.reason === "unauthenticated" || guard.reason === "unconfigured") {
      redirect("/sign-in");
    }

    return (
      <main className="min-h-dvh fv-bg flex items-center justify-center p-5">
        <section className="max-w-md w-full rounded-2xl fv-surface p-6 space-y-4">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center"
            style={{
              backgroundColor: "var(--fv-red-soft)",
              color: "var(--fv-red)",
            }}
          >
            <ShieldAlert
              className="w-5 h-5"
              strokeWidth={1.8}
              aria-hidden="true"
            />
          </div>
          <h1 className="fv-h1 font-bold">Owner Access Only</h1>
          <p className="text-sm fv-muted leading-relaxed">
            Signed in as <span className="font-semibold">{guard.email}</span>,
            which is not the configured workspace owner. You can explore every
            feature safely in the Demo Sandbox.
          </p>
          <div className="flex flex-col gap-2 pt-2">
            <Link
              href="/demo"
              className="min-h-[48px] px-5 rounded-full fv-btn-primary text-sm font-bold inline-flex items-center justify-center"
            >
              Launch demo sandbox
            </Link>
            <Link
              href="/sign-in"
              className="min-h-[44px] px-5 rounded-full fv-btn-secondary text-xs font-semibold inline-flex items-center justify-center"
            >
              Switch account
            </Link>
          </div>
        </section>
      </main>
    );
  }

  if (!isDatabaseConfigured()) {
    redirect("/sign-in");
  }

  const snapshot = await loadNeonSnapshot(guard.email);
  return <LiveWorkspace initialSnapshot={snapshot} ownerEmail={guard.email} />;
}
