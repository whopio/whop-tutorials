import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { TemplateDelivery } from "@/components/TemplateDelivery";
import { prisma } from "@/lib/prisma";
import { toolByValue } from "@/constants/categories";
import { ProcessingAccess } from "./ProcessingAccess";

/**
 * Receipt-keyed download page. Public, no auth.
 *
 * Reachable two ways:
 *  1. Right after checkout, via the CheckoutModal success panel
 *     (`onComplete(planId, receiptId)` hands us the receipt).
 *  2. From Whop's automatic receipt email, hours or days later.
 *
 * Identity check: we look up the Purchase by `whopPaymentId`. The
 * `payment.succeeded` webhook creates that row (and upserts a User keyed
 * by `whopUserId` for anonymous buyers), so possession of the receipt ID
 * is sufficient — the actual verification happened webhook-side, signed
 * by Whop. Same security model as Stripe receipts or Gumroad download
 * links.
 *
 * Webhook can race the success redirect by a couple seconds. When the
 * Purchase row isn't there yet we render <ProcessingAccess>, which
 * router.refresh()es every 2s until the row appears.
 */
export default function ReceiptAccessPage({
  params,
}: {
  params: Promise<{ receiptId: string }>;
}) {
  return (
    <Suspense fallback={<AccessSkeleton />}>
      <ReceiptAccessContent params={params} />
    </Suspense>
  );
}

function AccessSkeleton() {
  return (
    <main className="page narrow">
      <div className="h-4 w-40 animate-pulse rounded bg-[var(--color-surface-elevated)]" />
      <div className="mt-6 h-10 w-2/3 animate-pulse rounded-lg bg-[var(--color-surface-elevated)]" />
      <div className="mt-8 h-40 animate-pulse rounded-2xl bg-[var(--color-surface-elevated)]" />
    </main>
  );
}

async function ReceiptAccessContent({
  params,
}: {
  params: Promise<{ receiptId: string }>;
}) {
  const { receiptId } = await params;
  // Whop payment IDs are of the shape `pay_XXXXXXX`. Reject obvious garbage
  // up front so we don't even hit the DB on bot traffic.
  if (!/^[A-Za-z0-9_]{6,64}$/.test(receiptId)) notFound();

  const purchase = await prisma.purchase.findFirst({
    where: { whopPaymentId: receiptId },
    include: {
      template: {
        include: {
          sellerProfile: { select: { username: true } },
          files: { orderBy: { displayOrder: "asc" } },
        },
      },
    },
  });

  if (!purchase) {
    // Either the webhook hasn't fired yet (most likely) or this receipt
    // never existed. ProcessingAccess polls; if it's still gone after
    // ~30s it shows a "check your email / contact support" fallback.
    return <ProcessingAccess />;
  }

  const template = purchase.template;
  const tool = toolByValue(template.tool);
  const downloadFiles = template.files.filter((f) => f.kind === "DOWNLOAD");

  return (
    <main className="page medium delivery">
      <Link className="back-link" href={`/templates/${template.slug}`} prefetch={false}>
        <ArrowLeft size={16} aria-hidden /> Back to template
      </Link>
      <TemplateDelivery
        template={template}
        tool={tool.label}
        files={downloadFiles}
        date={purchase.createdAt}
        confirmation="Purchase confirmed"
      />
      <section className="delivery-help">
        <h2 className="section-title">Keep your receipt</h2>
        <p className="muted mt-2">
          Bookmark this page or save the receipt email to come back later.{" "}
          <Link href="/api/auth/login" className="font-semibold underline underline-offset-4">Sign in with Whop</Link>{" "}
          to see purchases linked to your email.
        </p>
      </section>
    </main>
  );
}
