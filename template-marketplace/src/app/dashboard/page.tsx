import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, Package } from "lucide-react";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { TemplateCover } from "@/components/TemplateCover";
import { toolByValue } from "@/constants/categories";
import type { TemplateCardSummary } from "@/lib/templates";

function formatPrice(cents: number): string {
  if (cents === 0) return "Free";
  return `$${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
}

export default function BuyerDashboardPage() {
  // Dashboard is entirely session-specific — no static prerender to gain.
  // The Suspense boundary is there because Cache Components requires every
  // uncached read (cookies, DB lookups keyed on userId) to live inside one.
  // Buyers see the page chrome immediately and the purchase grid streams in.
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent />
    </Suspense>
  );
}

function DashboardSkeleton() {
  return (
    <main className="page">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-text-secondary)]">
        Your library
      </p>
      <div className="mt-2 h-10 w-72 animate-pulse rounded-lg bg-[var(--color-surface-elevated)] sm:h-12 lg:h-14" />
      <h2 className="mt-12 font-display text-lg font-semibold tracking-tight text-[var(--color-text-primary)]">
        Purchased templates
      </h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="aspect-[16/9] animate-pulse rounded-2xl bg-[var(--color-surface-elevated)]"
          />
        ))}
      </div>
    </main>
  );
}

async function DashboardContent() {
  const user = await requireAuth();

  const purchases = await prisma.purchase.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    include: {
      template: {
        include: {
          sellerProfile: {
            select: {
              username: true,
              headline: true,
              user: { select: { avatar: true } },
            },
          },
          _count: { select: { files: true, reviews: true } },
          reviews: { select: { stars: true } },
        },
      },
    },
  });

  const purchasedSummaries: Array<TemplateCardSummary & { purchasedAt: Date; pricePaid: number }> =
    purchases.map((p) => {
      const ratingSum = p.template.reviews.reduce((s, r) => s + r.stars, 0);
      const avgRating =
        p.template.reviews.length > 0 ? ratingSum / p.template.reviews.length : null;
      return {
        id: p.template.id,
        slug: p.template.slug,
        title: p.template.title,
        description: p.template.description,
        price: p.template.price,
        tool: p.template.tool,
        category: p.template.category,
        thumbnailUrl: p.template.thumbnailUrl,
        deliveryType: p.template.deliveryType,
        fileCount: p.template._count.files,
        reviewCount: p.template._count.reviews,
        avgRating,
        seller: {
          username: p.template.sellerProfile.username,
          headline: p.template.sellerProfile.headline,
          avatarUrl: p.template.sellerProfile.user.avatar,
        },
        purchasedAt: p.createdAt,
        pricePaid: p.pricePaid,
      };
    });

  return (
    <main className="page">
      <div className="page-heading">
        <div>
          <p className="label mb-3">Welcome back, {user.name?.split(" ")[0] ?? user.email.split("@")[0]}</p>
          <h1 className="page-title">Your library</h1>
        </div>
        <Link href="/templates" className="text-link">Browse the marketplace <ArrowRight size={17} /></Link>
      </div>
      {purchasedSummaries.length === 0 ? (
        <div className="status-panel">
          <Package className="mx-auto mb-4" />
          <h2 className="section-title">Your library is empty</h2>
          <p className="muted mt-3">Templates you buy will appear here.</p>
          <Link className="primary mt-6" href="/templates">
            Browse marketplace <ArrowRight size={17} />
          </Link>
        </div>
      ) : (
        <div className="template-grid">
          {purchasedSummaries.map((p) => (
            <article key={p.id} className="library-item">
              <Link className="template-card" href={`/templates/${p.slug}`}>
                <TemplateCover src={p.thumbnailUrl} label={toolByValue(p.tool).label} sizes="(min-width:1040px) 32vw, 100vw" />
                <div className="card-caption"><h3>{p.title}</h3></div>
                <div className="card-credit">@{p.seller.username} · {toolByValue(p.tool).label}</div>
              </Link>
              <div className="library-actions">
                <p className="muted text-sm">
                  {p.purchasedAt.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
                  {" · "}{formatPrice(p.pricePaid)}
                </p>
                <Link href={`/templates/${p.slug}/access`} className="text-link">
                  Open template <ArrowRight size={16} />
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
