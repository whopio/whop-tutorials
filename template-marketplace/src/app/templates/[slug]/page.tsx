import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FileText, Link2, Star } from "lucide-react";
import { isAuthenticated } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getTemplateBySlug } from "@/lib/templates";
import { whopEnvironment } from "@/lib/whop";
import { toolByValue, categoryByValue } from "@/constants/categories";
import { TemplateGallery } from "@/components/TemplateGallery";
import { CheckoutModal } from "@/components/CheckoutModal";

function formatPrice(cents: number): string {
  if (cents === 0) return "Free";
  return `$${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function TemplateDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense fallback={<TemplateDetailSkeleton />}>
      <TemplateDetailContent params={params} />
    </Suspense>
  );
}

function TemplateDetailSkeleton() {
  return (
    <main className="wrap py-10" aria-busy="true">
      <div className="product-spread animate-pulse">
        <div className="aspect-video rounded-lg bg-[var(--color-surface-elevated)]" />
        <div className="h-48 rounded-lg bg-[var(--color-surface-elevated)]" />
      </div>
    </main>
  );
}

async function TemplateDetailContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const template = await getTemplateBySlug(slug);
  if (!template || template.status !== "PUBLISHED") notFound();

  const tool = toolByValue(template.tool);
  const category = categoryByValue(template.category);
  const previews = template.files.filter((f) => f.kind === "PREVIEW");
  const downloadFiles = template.files.filter((f) => f.kind === "DOWNLOAD");
  const ratingSum = template.reviews.reduce((s, r) => s + r.stars, 0);
  const avgRating = template.reviews.length > 0 ? ratingSum / template.reviews.length : null;

  const me = await isAuthenticated();
  const purchase = me
    ? await prisma.purchase.findUnique({
        where: { userId_templateId: { userId: me.id, templateId: template.id } },
      })
    : null;
  const isOwner = me?.id === template.sellerProfile.userId;

  const [name, ...rest] = template.title.split(" — ");
  const subtitle = rest.join(" — ");

  return (
    <main className="wrap product">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link href="/templates"><ArrowLeft size={16} aria-hidden />All templates</Link>
        <span aria-hidden>/</span>
        <Link href={`/templates?tool=${template.tool}`}>{tool.label}</Link>
        <span aria-hidden>/</span>
        <span>{category.label}</span>
      </nav>
      <div className="product-spread">
        <TemplateGallery
          title={template.title}
          label={tool.label}
          images={previews.length ? previews.map((file) => file.fileUrl) : template.thumbnailUrl ? [template.thumbnailUrl] : []}
        />
        <aside className="purchase">
          <h1 className={`display-title ${name.length > 13 ? "long" : ""}`}>
            {name}{subtitle && <span> {subtitle}</span>}
          </h1>
          <div className="byline">
            <Link className="seller-link" href={`/sellers/${template.sellerProfile.username}`}>
              {template.sellerProfile.user.avatar ? (
                <Image
                  src={template.sellerProfile.user.avatar}
                  alt=""
                  width={28}
                  height={28}
                  className="size-7 rounded-full"
                />
              ) : (
                <span aria-hidden className="initial">{template.sellerProfile.username.charAt(0).toUpperCase()}</span>
              )}
              @{template.sellerProfile.username}
            </Link>
            {avgRating !== null && (
              <a className="rating" href="#reviews">
                <Star size={15} fill="currentColor" aria-label="Rating" />
                {avgRating.toFixed(1)}
                <span className="muted">
                  ({template.reviews.length} {template.reviews.length === 1 ? "review" : "reviews"})
                </span>
              </a>
            )}
          </div>
          <div className="product-cost">
            <p>{formatPrice(template.price)}</p>
            <span>{template.price === 0 ? "Free template" : "One-time purchase"}</span>
          </div>
          <div className="purchase-actions">
            {isOwner ? (
              <Link
                href={`/sell/templates/${template.id}/edit`}
                className="primary w-full"
              >
                Edit your template
              </Link>
            ) : purchase ? (
              <Link
                href={`/templates/${template.slug}/access`}
                className="primary w-full"
              >
                Open template
              </Link>
            ) : template.price === 0 ? (
              // Free templates still need a Stax account so we can attribute
              // the download — no Whop checkout means no buyer identity
              // unless they sign in first.
              !me ? (
                <a
                  href="/api/auth/login"
                  className="primary w-full"
                >
                  Sign in to claim
                </a>
              ) : (
                <FreeBuyForm templateId={template.id} />
              )
            ) : template.whopPlanId ? (
              // Paid templates open the embedded checkout in a modal.
              // No auth gate — Whop handles guest checkout and the
              // payment.succeeded webhook upserts a User by whopUserId.
              <CheckoutModal
                templateId={template.id}
                environment={whopEnvironment}
                buttonLabel={`Get for ${formatPrice(template.price)}`}
              />
            ) : null}
          </div>
          <dl className="specs">
            <div><dt>Made for</dt><dd>{tool.label}</dd></div>
            <div>
              <dt>Delivery</dt>
              <dd>
                {template.deliveryType === "FILE_DOWNLOAD"
                  ? `${downloadFiles.length} ${downloadFiles.length === 1 ? "file" : "files"}`
                  : "Share URL"}
              </dd>
            </div>
            <div>
              <dt>Updated</dt>
              <dd>{template.updatedAt.toLocaleDateString(undefined, {
                month: "short", day: "numeric", year: "numeric",
              })}</dd>
            </div>
          </dl>
        </aside>
      </div>
      <div className="product-notes">
        {/* About */}
        <section>
          <h2 className="section-title">
            About this template
          </h2>
          <p className="mt-3 whitespace-pre-wrap text-base leading-relaxed text-[var(--color-text-secondary)]">
            {template.description || "No description provided."}
          </p>
        </section>

        {/* What's included */}
        <section>
          <h2 className="section-title">
            What&rsquo;s included
          </h2>
          <div className="mt-3 overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]">
            {template.deliveryType === "FILE_DOWNLOAD" ? (
              <ul className="divide-y divide-[var(--color-border)]">
                {downloadFiles.map((f) => (
                  <li key={f.id} className="flex items-center gap-3 px-4 py-3">
                    <FileText className="h-4 w-4 flex-shrink-0 text-[var(--color-text-secondary)]" />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-[var(--color-text-primary)]">
                      {f.fileName}
                    </span>
                    <span className="flex-shrink-0 text-xs text-[var(--color-text-secondary)]">
                      {formatBytes(f.fileSize)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="flex items-center gap-3 px-4 py-3">
                <Link2 className="h-4 w-4 flex-shrink-0 text-[var(--color-text-secondary)]" />
                <span className="text-sm text-[var(--color-text-primary)]">
                  {tool.label} share URL
                </span>
                <span className="ml-auto text-xs text-[var(--color-text-secondary)]">
                  Revealed after purchase
                </span>
              </div>
            )}
          </div>
        </section>

        {/* Reviews */}
        <section id="reviews">
          <div className="flex items-center justify-between gap-3">
            <h2 className="section-title">
              Reviews
            </h2>
            {purchase && !isOwner && (
              <Link
                href={`/templates/${template.slug}/review/new`}
                className="secondary"
              >
                <Star className="h-3 w-3" />
                {template.reviews.some((r) => r.userId === me?.id)
                  ? "Edit your review"
                  : "Write a review"}
              </Link>
            )}
          </div>

          {template.reviews.length === 0 ? (
            <p className="mt-3 text-sm text-[var(--color-text-secondary)]">
              No reviews yet.{" "}
              {purchase && !isOwner ? "Be the first." : "Buyers can leave reviews after purchase."}
            </p>
          ) : (
            <div className="mt-3">
              {template.reviews.slice(0, 10).map((r) => {
                const name = r.user.name ?? "Buyer";
                const initial = name.charAt(0).toUpperCase();
                return (
                  <div
                    key={r.id}
                    className="border-t border-[var(--color-border)] py-5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent-subtle)] text-xs font-bold uppercase text-[var(--color-accent)]"
                          aria-hidden
                        >
                          {initial}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[var(--color-text-primary)]">
                            {name}
                            {r.userId === me?.id && (
                              <span className="ml-2 rounded bg-[var(--color-accent-subtle)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-accent)]">
                                You
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-[var(--color-text-secondary)]">
                            {r.createdAt.toLocaleDateString(undefined, {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-0.5">
                        {Array.from({ length: 5 }).map((_, idx) => (
                          <Star
                            key={idx}
                            className={`h-3.5 w-3.5 ${
                              idx < r.stars
                                ? "fill-[var(--color-rating)] text-[var(--color-rating)]"
                                : "text-[var(--color-field)]"
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                    {r.title && (
                      <p className="mt-3 font-semibold text-[var(--color-text-primary)]">
                        {r.title}
                      </p>
                    )}
                    {r.body && (
                      <p className="mt-1 text-sm leading-relaxed text-[var(--color-text-secondary)]">
                        {r.body}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

      </div>
    </main>
  );
}

function FreeBuyForm({ templateId }: { templateId: string }) {
  return (
    <form action={`/api/templates/${templateId}/purchase`} method="post">
      <button
        type="submit"
        className="primary w-full"
      >
        Get for free
      </button>
    </form>
  );
}
