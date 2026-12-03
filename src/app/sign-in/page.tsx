import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ArrowRight, Lock } from "lucide-react";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { ThemeToggleButton } from "@/components/theme/ThemeToggleButton";
import { isNeonAuthConfigured, requireOwnerSession } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export default async function OwnerSignInPage() {
  const guard = await requireOwnerSession();
  if (guard.ok) {
    redirect("/app");
  }

  const configured = isNeonAuthConfigured();

  return (
    <div className="min-h-dvh fv-bg flex flex-col">
      <header className="w-full max-w-lg mx-auto px-5 pt-5 pb-3 flex items-center justify-between">
        <Link
          href="/"
          className="min-h-[44px] px-3 -ml-3 rounded-full inline-flex items-center gap-1.5 text-xs font-semibold fv-muted fv-press"
        >
          <ArrowLeft className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
          <span>Back</span>
        </Link>
        <ThemeToggleButton />
      </header>

      <main className="flex-1 w-full max-w-lg mx-auto px-5 py-10 flex flex-col justify-center">
        <section className="rounded-2xl fv-surface p-6 space-y-5">
          <div className="w-12 h-12 rounded-2xl fv-subtle flex items-center justify-center">
            <Lock className="w-5 h-5" strokeWidth={1.8} aria-hidden="true" />
          </div>

          <div className="space-y-1.5">
            <h1 className="fv-h1 font-bold">Owner Sign In</h1>
            <p className="text-sm fv-muted leading-relaxed">
              Live workspace authentication is locked strictly to the single
              allowlisted owner email via Google Sign-In. Public visitors and
              recruiters can evaluate the full interface safely in the Demo
              Sandbox.
            </p>
          </div>

          <div className="pt-2 border-t fv-divider flex flex-col gap-2.5">
            <GoogleSignInButton configured={configured} />
            <Link
              href="/demo"
              className="min-h-[48px] px-5 rounded-full fv-btn-secondary text-sm font-bold inline-flex items-center justify-center gap-2"
            >
              <span>Launch Demo Sandbox</span>
              <ArrowRight
                className="w-4 h-4"
                strokeWidth={1.8}
                aria-hidden="true"
              />
            </Link>
            <Link
              href="/"
              className="min-h-[44px] px-5 rounded-full text-xs font-semibold fv-muted inline-flex items-center justify-center"
            >
              Return to Entry Screen
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
