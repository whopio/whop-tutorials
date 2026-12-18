import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { TemplateDelivery } from "@/components/TemplateDelivery";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { toolByValue } from "@/constants/categories";

export default function TemplateAccessPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  // Entirely purchase-gated; no static prerender. Suspense satisfies the
  // Cache Components constraint and gives the buyer a placeholder while
  // the purchase lookup resolves.
  return (
    <Suspense fallback={<AccessSkeleton />}>
      <AccessContent params={params} />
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

async function AccessContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const user = await requireAuth();

  const template = await prisma.template.findUnique({
    where: { slug },
    include: {
      sellerProfile: { select: { username: true, headline: true } },
      files: { orderBy: { displayOrder: "asc" } },
    },
  });
  if (!template) notFound();

  // Buyers retain access to PUBLISHED and ARCHIVED templates they own. DRAFTs
  // never have purchases, so the check below catches them.
  const purchase = await prisma.purchase.findUnique({
    where: { userId_templateId: { userId: user.id, templateId: template.id } },
  });
  if (!purchase) {
    // Redirect to the public sales page when it's still browseable; otherwise
    // 404 since there's nothing for the visitor to see here.
    if (template.status === "PUBLISHED") {
      redirect(`/templates/${template.slug}`);
    }
    notFound();
  }

  const existingReview = await prisma.review.findUnique({
    where: { userId_templateId: { userId: user.id, templateId: template.id } },
    select: { stars: true },
  });

  const tool = toolByValue(template.tool);
  const downloadFiles = template.files.filter((f) => f.kind === "DOWNLOAD");

  return (
    <main className="page medium delivery">
      <Link className="back-link" href="/dashboard">
        <ArrowLeft size={16} aria-hidden /> Back to your library
      </Link>
      <TemplateDelivery
        template={template}
        tool={tool.label}
        files={downloadFiles}
        date={purchase.createdAt}
        confirmation="You own this template"
      />
      <section className="delivery-action">
        <div>
          <h2 className="section-title">{existingReview ? "Update your review" : "Help other buyers"}</h2>
          <p className="muted mt-2">
            {existingReview
              ? `You rated this ${existingReview.stars}/5. You can edit your review anytime.`
              : "Share what worked for you. Your review will appear on the template page."}
          </p>
        </div>
        <Link className="secondary" href={`/templates/${template.slug}/review/new`}>
          {existingReview ? "Edit review" : "Write a review"}
        </Link>
      </section>
    </main>
  );
}
