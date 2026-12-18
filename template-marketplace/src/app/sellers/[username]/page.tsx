import { Suspense } from "react";
import Image from "next/image";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { TemplatesGrid } from "@/components/TemplatesGrid";
import { Pagination } from "@/components/Pagination";
import { listPublishedTemplates } from "@/lib/templates";

export default function SellerProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ username: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  return (
    <Suspense fallback={<SellerProfileSkeleton />}>
      <SellerProfileContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

function SellerProfileSkeleton() {
  return (
    <main className="page">
      <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center">
        <div className="h-24 w-24 animate-pulse rounded-full bg-[var(--color-surface-elevated)]" />
        <div className="flex-1 space-y-3">
          <div className="h-4 w-20 animate-pulse rounded bg-[var(--color-surface-elevated)]" />
          <div className="h-10 w-64 animate-pulse rounded-lg bg-[var(--color-surface-elevated)]" />
        </div>
      </div>
      <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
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

async function SellerProfileContent({
  params,
  searchParams,
}: {
  params: Promise<{ username: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { username } = await params;
  const sp = await searchParams;
  const page = Math.max(1, parseInt(sp.page ?? "1", 10) || 1);

  const seller = await prisma.sellerProfile.findUnique({
    where: { username },
    include: {
      user: { select: { name: true, avatar: true } },
      _count: { select: { templates: { where: { status: "PUBLISHED" } } } },
    },
  });
  if (!seller) notFound();

  const { items, total, pageSize } = await listPublishedTemplates({
    sellerProfileId: seller.id,
    page,
    sort: "recent",
  });

  // Aggregate sales across the seller's templates
  const salesAgg = await prisma.purchase.aggregate({
    where: { template: { sellerProfileId: seller.id } },
    _count: true,
  });

  const initial = (seller.user.name ?? seller.username).slice(0, 1).toUpperCase();

  return (
    <main className="page">
      <div className="profile">
        {seller.user.avatar ? (
          <Image src={seller.user.avatar} alt="" width={104} height={104} className="profile-image" loading="eager" />
        ) : (
          <div className="profile-image">{initial}</div>
        )}
        <div>
          <h1 className="page-title">{seller.user.name ?? seller.username}</h1>
          <p className="muted mt-2">@{seller.username}</p>
        </div>
        <dl>
          <div><dt>Templates</dt><dd>{seller._count.templates}</dd></div>
          <div><dt>Sales</dt><dd>{salesAgg._count}</dd></div>
        </dl>
      </div>
      <div className="my-7 max-w-2xl">
        {seller.headline && <p className="text-xl font-semibold tracking-tight">{seller.headline}</p>}
        {seller.bio && <p className="muted mt-2 whitespace-pre-wrap leading-relaxed">{seller.bio}</p>}
      </div>
      <h2 className="section-title mb-6 border-t border-[var(--color-border)] pt-7">Templates</h2>
      <TemplatesGrid
        templates={items}
        emptyTitle="Nothing published yet"
        emptyDescription={`@${seller.username} hasn't published a template yet.`}
      />
      <div className="mt-9">
        <Pagination basePath={`/sellers/${seller.username}`} searchParams={sp} page={page} pageSize={pageSize} total={total} />
      </div>
    </main>
  );
}
