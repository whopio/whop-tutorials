import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ReviewForm } from "@/components/ReviewForm";

export default function NewReviewPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense fallback={<ReviewSkeleton />}>
      <NewReviewContent params={params} />
    </Suspense>
  );
}

function ReviewSkeleton() {
  return (
    <main className="page narrow">
      <div className="h-4 w-40 animate-pulse rounded bg-[var(--color-surface-elevated)]" />
      <div className="mt-6 h-10 w-2/3 animate-pulse rounded-lg bg-[var(--color-surface-elevated)]" />
      <div className="mt-8 h-64 animate-pulse rounded-2xl bg-[var(--color-surface-elevated)]" />
    </main>
  );
}

async function NewReviewContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const user = await requireAuth();

  const template = await prisma.template.findUnique({
    where: { slug },
    select: {
      id: true,
      title: true,
      slug: true,
      sellerProfile: { select: { username: true, userId: true } },
    },
  });
  if (!template) notFound();

  // Sellers can't review their own template
  if (template.sellerProfile.userId === user.id) {
    redirect(`/templates/${template.slug}`);
  }

  // Must have purchased
  const purchase = await prisma.purchase.findUnique({
    where: { userId_templateId: { userId: user.id, templateId: template.id } },
    select: { id: true },
  });
  if (!purchase) {
    redirect(`/templates/${template.slug}`);
  }

  const existing = await prisma.review.findUnique({
    where: { userId_templateId: { userId: user.id, templateId: template.id } },
    select: { stars: true, title: true, body: true },
  });

  return (
    <main className="page narrow review-page">
      <Link className="back-link" href={`/templates/${template.slug}`}>
        <ArrowLeft size={16} aria-hidden /> Back to template
      </Link>
      <h1 className="page-title">{existing ? "Edit your review" : "Write a review"}</h1>
      <p className="mt-3">
        {template.title} <span className="muted">by</span>{" "}
        <Link className="seller-link underline underline-offset-4" href={`/sellers/${template.sellerProfile.username}`}>
          @{template.sellerProfile.username}
        </Link>
      </p>
      <div className="mt-7 border-t border-[var(--color-border)] pt-6">
        <ReviewForm templateId={template.id} templateSlug={template.slug} existing={existing ?? null} />
      </div>
    </main>
  );
}
