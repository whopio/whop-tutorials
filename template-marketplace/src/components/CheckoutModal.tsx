"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { Checkout, CheckoutElement, WhopElements } from "@whop/elements-react";
import { loadWhop } from "@whop/elements";
import { CheckCircle2, Loader2, ShieldCheck, LockKeyhole, X } from "lucide-react";

import { useDarkMode } from "./ThemeToggle";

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
  const dark = useDarkMode();
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paymentId, setPaymentId] = useState<string | null>(null);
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
        className="primary w-full"
      >
        <LockKeyhole size={17} aria-hidden />
        {buttonLabel}
      </button>
      <p className="mt-3 flex items-center justify-center gap-1.5 text-[13px] text-[var(--color-text-secondary)]">
        <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-accent)]" />
        Secure checkout by Whop · No account required
      </p>

      {open
        ? createPortal(
            <Backdrop onClose={paymentId ? undefined : handleClose}>
              <div
                className="checkout-window"
                onClick={(e) => e.stopPropagation()}
              >
                <header className="flex items-center justify-between gap-3 border-b border-[var(--color-border)] py-3 pl-6 pr-3">
                  <h2
                    id="checkout-modal-title"
                    className="flex items-center gap-3 text-2xl font-bold"
                  >
                    <LockKeyhole size={20} aria-hidden />
                    {paymentId ? "Payment confirmed" : "Checkout"}
                  </h2>
                  {!paymentId && (
                    <button
                      type="button"
                      onClick={handleClose}
                      aria-label="Close checkout"
                      className="icon-btn"
                    >
                      <X size={21} />
                    </button>
                  )}
                </header>

                {paymentId ? (
                  <SuccessPanel paymentId={paymentId} />
                ) : error ? (
                  <div role="alert" className="p-6 pb-9">
                    <p className="font-semibold text-[var(--color-error)]">{error}</p>
                    <p className="muted mt-3 text-sm">Close this window and try again.</p>
                  </div>
                ) : !session ? (
                  <LoadingPanel />
                ) : (
                  <div className="min-h-0 overflow-y-auto overscroll-contain p-2">
                    <WhopElements
                      elements={loadWhop()}
                      environment={environment}
                      appearance={{ theme: { appearance: dark ? "dark" : "light", accentColor: "lemon", grayColor: "slate" } }}
                    >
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
    <div role="status" className="grid min-h-[min(42dvh,360px)] place-items-center text-sm text-[var(--color-text-secondary)]">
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
  const dialog = useRef<HTMLDialogElement>(null);

  // Native modality keeps Tab inside the checkout, including its iframe.
  useLayoutEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="checkout-dialog"
      aria-labelledby="checkout-modal-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose?.();
      }}
      onClick={onClose}
    >
      {children}
    </dialog>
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
        className="primary mt-6 w-full"
      >
        Open your downloads
      </Link>
    </div>
  );
}
