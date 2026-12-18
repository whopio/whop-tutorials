"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { Checkout, CheckoutElement, WhopElements } from "@whop/elements-react";
import { loadWhop } from "@whop/elements";
import { CheckCircle2, Loader2, ShieldCheck, X } from "lucide-react";

interface CheckoutModalProps {
  /** Our Template ID. The server creates a checkout session for it. */
  templateId: string;
  /** "sandbox" or "production", read from WHOP_SANDBOX on the server. */
  environment: "sandbox" | "production";
  /** Button label, e.g. "Buy for $19". The trigger always renders inline; the modal is a portal. */
  buttonLabel: string;
}

type Session = { sessionId: string; returnUrl: string };

/**
 * Whop Elements checkout in a modal. No sign-in: Whop collects the buyer's
 * email and emails the receipt.
 *
 * Opening the modal asks our server for a checkout session (a checkout
 * configuration for the seller's variant, see /api/templates/[id]/checkout)
 * and mounts the Checkout element from it.
 *
 * When the payment completes, Whop sends the tab to the session's
 * redirect_url on an https site. On http://localhost there is no
 * redirect_url, so onComplete swaps the modal to a confirmation panel that
 * links to /access/[paymentId] instead.
 *
 * The payment.succeeded webhook is still the source of truth for the
 * Purchase row. The receipt page polls our database until that row shows up.
 */
export function CheckoutModal({ templateId, environment, buttonLabel }: CheckoutModalProps) {
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paymentId, setPaymentId] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  // Portal target only exists after hydration.
  useEffect(() => setMounted(true), []);

  // Lock body scroll while modal is open. Restore on close / unmount.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  const handleClose = useCallback(() => {
    setOpen(false);
    // Keep the session and paymentId: reopening shows the same checkout, or
    // the success panel if the buyer already paid.
  }, []);

  // ESC closes. Don't close if we're showing the success state, the buyer
  // should explicitly click through to their downloads.
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !paymentId) handleClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, paymentId, handleClose]);

  async function handleOpen() {
    setOpen(true);
    if (session) return;
    setError(null);
    try {
      const res = await fetch(`/api/templates/${templateId}/checkout`, { method: "POST" });
      const body = (await res.json().catch(() => ({}))) as Partial<Session> & { error?: string };
      if (!res.ok || !body.sessionId || !body.returnUrl) {
        setError(body.error ?? `Couldn't start checkout (${res.status})`);
        return;
      }
      setSession({ sessionId: body.sessionId, returnUrl: body.returnUrl });
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className="block w-full cursor-pointer rounded-full bg-[var(--color-accent)] px-4 py-3 text-center text-sm font-semibold text-white shadow-sm transition hover:bg-[var(--color-accent-hover)]"
      >
        {buttonLabel}
      </button>
      <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-[var(--color-text-secondary)]">
        <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-accent)]" />
        Secure checkout via Whop · No account required
      </p>

      {mounted && open
        ? createPortal(
            <Backdrop onClose={paymentId ? undefined : handleClose}>
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="checkout-modal-title"
                className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <header className="flex items-center justify-between gap-3 border-b border-[var(--color-border)] px-5 py-4">
                  <h2
                    id="checkout-modal-title"
                    className="font-display text-base font-semibold text-[var(--color-text-primary)]"
                  >
                    {paymentId ? "Payment confirmed" : "Checkout"}
                  </h2>
                  {!paymentId && (
                    <button
                      type="button"
                      onClick={handleClose}
                      aria-label="Close checkout"
                      className="grid h-8 w-8 cursor-pointer place-items-center rounded-full text-[var(--color-text-secondary)] transition hover:bg-[var(--color-surface-elevated)] hover:text-[var(--color-text-primary)]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </header>

                {paymentId ? (
                  <SuccessPanel paymentId={paymentId} />
                ) : error ? (
                  <p role="alert" className="px-6 py-10 text-center text-sm text-[var(--color-error)]">
                    {error}
                  </p>
                ) : !session ? (
                  <LoadingPanel />
                ) : (
                  <div className="max-h-[70vh] overflow-y-auto bg-white p-2">
                    <WhopElements elements={loadWhop()} environment={environment}>
                      <Checkout
                        checkoutConfiguration={session.sessionId}
                        returnUrl={session.returnUrl}
                        onComplete={(completion) => {
                          if (completion.result === "payment") setPaymentId(completion.paymentId);
                        }}
                        fallback={<LoadingPanel />}
                      >
                        <CheckoutElement />
                      </Checkout>
                    </WhopElements>
                  </div>
                )}
              </div>
            </Backdrop>,
            document.body,
          )
        : null}
    </>
  );
}

function LoadingPanel() {
  return (
    <div className="grid min-h-[420px] place-items-center text-sm text-[var(--color-text-secondary)]">
      <span className="inline-flex items-center gap-2">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading checkout…
      </span>
    </div>
  );
}

function Backdrop({
  children,
  onClose,
}: {
  children: React.ReactNode;
  /** When omitted, the backdrop is non-dismissable (success state). */
  onClose?: () => void;
}) {
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 grid place-items-center bg-black/60 px-4 backdrop-blur-sm"
    >
      {children}
    </div>
  );
}

function SuccessPanel({ paymentId }: { paymentId: string }) {
  return (
    <div className="px-6 py-8 text-center">
      <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[var(--color-success)]/15 text-[var(--color-success)]">
        <CheckCircle2 className="h-6 w-6" />
      </div>
      <h3 className="mt-4 font-display text-lg font-semibold text-[var(--color-text-primary)]">
        Thanks for your purchase
      </h3>
      <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
        Your downloads are ready. We&rsquo;ve also emailed you the receipt
        link.
      </p>
      <Link
        href={`/access/${paymentId}`}
        prefetch={false}
        className="mt-6 inline-flex w-full items-center justify-center rounded-full bg-[var(--color-accent)] px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[var(--color-accent-hover)]"
      >
        Open your downloads
      </Link>
    </div>
  );
}
