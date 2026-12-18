import { Suspense } from "react";
import { TemplateCover } from "@/components/TemplateCover";
import Link from "next/link";
import { Plus, Pencil, Tag } from "lucide-react";
import { requireSeller } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { toolByValue } from "@/constants/categories";
import { PayoutsButton } from "@/components/PayoutsButton";

function formatPrice(cents: number): string {
  if (cents === 0) return "Free";
  return `$${(cents / 100).toFixed(2)}`;
}

export default function SellerDashboardPage() {
  return (
    <Suspense fallback={<SellerDashboardSkeleton />}>
      <SellerDashboardContent />
    </Suspense>
  );
}

function SellerDashboardSkeleton() {
  return (
    <main className="page">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-text-secondary)]">
        Seller dashboard
      </p>
      <div className="mt-2 h-10 w-64 animate-pulse rounded-lg bg-[var(--color-surface-elevated)] sm:h-12 lg:h-14" />
      <div className="mt-8 grid gap-4 grid-cols-2 sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-28 animate-pulse rounded-2xl bg-[var(--color-surface-elevated)]" />
        ))}
      </div>
    </main>
  );
}

async function SellerDashboardContent() {
  const { seller } = await requireSeller();

  const templates = await prisma.template.findMany({
    where: { sellerProfileId: seller.id },
    orderBy: { updatedAt: "desc" },
    include: {
      _count: { select: { purchases: true, reviews: true, files: true } },
      purchases: { select: { pricePaid: true } },
      reviews: { select: { stars: true } },
    },
  });

  const totals = templates.reduce(
    (acc, t) => {
      const revenue = t.purchases.reduce((s, p) => s + p.pricePaid, 0);
      acc.revenue += revenue;
      acc.sales += t._count.purchases;
      const ratingSum = t.reviews.reduce((s, r) => s + r.stars, 0);
      if (t.reviews.length > 0) {
        acc.ratingSum += ratingSum;
        acc.ratingCount += t.reviews.length;
      }
      return acc;
    },
    { revenue: 0, sales: 0, ratingSum: 0, ratingCount: 0 },
  );

  const avgRating =
    totals.ratingCount > 0 ? (totals.ratingSum / totals.ratingCount).toFixed(1) : "0.0";

  return (
    <main className="page seller-dashboard">
      <div className="page-heading">
        <div>
          <p className="label mb-3">@{seller.username}</p>
          <h1 className="page-title">Seller dashboard</h1>
          {seller.headline && <p className="muted mt-2">{seller.headline}</p>}
        </div>
        <div className="action-row">
          <PayoutsButton />
          <Link href="/sell/templates/new" className="primary">
            <Plus size={17} /> New template
          </Link>
        </div>
      </div>
      <dl className="metrics">
        <div><dt>Gross earnings</dt><dd>{formatPrice(totals.revenue)}</dd></div>
        <div><dt>Total sales</dt><dd>{totals.sales}</dd></div>
        <div><dt>Templates</dt><dd>{templates.length}</dd></div>
        <div><dt>Avg. rating</dt><dd>{totals.ratingCount ? avgRating : "—"}</dd></div>
      </dl>
      <h2 className="section-title mb-5">Your templates</h2>
      {templates.length === 0 ? (
        <div className="status-panel">
          <h3 className="text-2xl font-semibold">No templates yet</h3>
          <p className="muted mt-2">Publish your first template to start selling.</p>
          <Link href="/sell/templates/new" className="primary mt-5">
            <Plus size={18} /> Create your first template
          </Link>
        </div>
      ) : (
        <table className="sales">
          <caption className="sr-only">Templates, prices and gross sales</caption>
          <thead>
            <tr>
              <th>Template</th>
              <th>Status</th>
              <th>Tool</th>
              <th>Price</th>
              <th>Sales</th>
              <th>Gross</th>
              <th className="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {templates.map((t) => {
              const tool = toolByValue(t.tool);
              const revenue = t.purchases.reduce((s, p) => s + p.pricePaid, 0);
              return (
                <tr key={t.id}>
                  <td className="listing-name">
                    <div>
                      <TemplateCover src={t.thumbnailUrl} label={tool.label} sizes="110px" />
                      <div>
                        <p className="font-semibold">{t.title}</p>
                        <p className="muted text-sm">
                          {t._count.files} {t._count.files === 1 ? "file" : "files"} ·{" "}
                          {t._count.reviews} {t._count.reviews === 1 ? "review" : "reviews"}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="listing-status">
                    <span data-state={t.status}>
                      {t.status === "PUBLISHED" ? "Published" : t.status === "ARCHIVED" ? "Archived" : "Draft"}
                    </span>
                  </td>
                  <td data-label="Tool">{tool.label}</td>
                  <td data-label="Price">{formatPrice(t.price)}</td>
                  <td data-label="Sales">{t._count.purchases}</td>
                  <td data-label="Gross">{formatPrice(revenue)}</td>
                  <td>
                    <div className="listing-actions">
                      {t.status === "PUBLISHED" && (
                        <Link href={`/sell/templates/${t.id}/edit#promo-codes`} className="text-link">
                          <Tag size={16} /> Codes
                        </Link>
                      )}
                      <Link href={`/sell/templates/${t.id}/edit`} className="secondary">
                        <Pencil size={15} /> Edit
                      </Link>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </main>
  );
}
