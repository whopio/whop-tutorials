"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, MailCheck } from "lucide-react";

/**
 * Webhook race state. The buyer hits this page right after onComplete fires
 * in the checkout modal, but the payment.succeeded webhook can lag the
 * client-side success by a couple seconds (Whop fires it async).
 *
 * We router.refresh() every 2s up to a cap, then degrade to a "check your
 * email" panel. The page is a server component, so a refresh re-runs the
 * Purchase lookup; the moment the row exists the parent renders the
 * download UI instead of this component.
 */
const POLL_MS = 2000;
const MAX_POLLS = 15; // ~30 seconds

export function ProcessingAccess() {
  const router = useRouter();
  const [attempts, setAttempts] = useState(0);
  const [stalled, setStalled] = useState(false);

  useEffect(() => {
    if (stalled) return;
    const id = setTimeout(() => {
      if (attempts + 1 >= MAX_POLLS) {
        setStalled(true);
        return;
      }
      setAttempts((n) => n + 1);
      router.refresh();
    }, POLL_MS);
    return () => clearTimeout(id);
  }, [attempts, stalled, router]);

  return (
    <main className="page narrow">
      <div className="status-panel" role="status">
        {stalled ? (
          <>
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[var(--color-accent-subtle)] text-[var(--color-accent)]">
              <MailCheck className="h-6 w-6" />
            </div>
            <h1 className="page-title mt-6">
              Still working on it
            </h1>
            <p className="muted mx-auto mt-4 max-w-md">
              We haven&rsquo;t found this purchase yet. Check your email for a receipt from Whop
              and use the link there, or try again in a moment.
            </p>
            <button
              type="button"
              onClick={() => {
                setStalled(false);
                setAttempts(0);
                router.refresh();
              }}
              className="primary mt-6"
            >
              Try again
            </button>
          </>
        ) : (
          <>
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[var(--color-accent-subtle)] text-[var(--color-accent)]">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
            <h1 className="page-title mt-6">
              Finalizing your purchase
            </h1>
            <p className="muted mx-auto mt-4 max-w-md">
              Keep this tab open while we confirm your payment.
            </p>
          </>
        )}
      </div>
    </main>
  );
}
