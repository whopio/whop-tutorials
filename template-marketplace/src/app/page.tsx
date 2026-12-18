import { Suspense } from "react";
import { DemoArt } from "@/components/DemoArt";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { isAuthenticated } from "@/lib/auth";
import { listPublishedTemplates } from "@/lib/templates";
import { TOOLS } from "@/constants/categories";
import { TemplatesGrid } from "@/components/TemplatesGrid";
import { Pagination } from "@/components/Pagination";
import { HomeHeroSearch } from "@/components/HomeHeroSearch";
import { FeaturedTemplates } from "@/components/FeaturedTemplates";

export default function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  return (
    <main>
      <Suspense fallback={<LatestTemplatesSkeleton />}>
        <LatestTemplatesSection searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={null}>
        <SellCtaIfGuest />
      </Suspense>
    </main>
  );
}

function LatestTemplatesSkeleton() {
  return (
    <div aria-hidden>
      <div className="spotlight">
        <div className="feature"><div className="feature-art aspect-video animate-pulse bg-black/10" /></div>
      </div>
      <div className="wrap template-grid pt-12">
        {[0, 1, 2].map((i) => (
          <div key={i} className="aspect-video animate-pulse rounded-md bg-[var(--color-surface-elevated)]" />
        ))}
      </div>
    </div>
  );
}

async function LatestTemplatesSection({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, parseInt(sp.page ?? "1", 10) || 1);
  const { items, total, pageSize } = await listPublishedTemplates({
    page,
    sort: "recent",
  });

  // The spread uses the covers already returned for this page.
  const featured = items
    .filter((item) => item.thumbnailUrl)
    .slice(0, 5)
    .map(({ title, slug, price, tool, thumbnailUrl, seller }) => ({
      title, slug, price, tool, thumbnailUrl, username: seller.username,
    }));

  return (
    <>
      <FeaturedTemplates key={page} items={featured} />
      <section id="tools" className="wrap collection">
        <div className="collection-heading">
          <h2><Link href="/templates">Browse templates</Link></h2>
          <HomeHeroSearch />
        </div>
        <nav className="filter-bar" aria-label="Templates by tool">
          <div className="no-scrollbar">
            <Link href="/templates" aria-current="page">All</Link>
            {TOOLS.filter((tool) => tool.value !== "OTHER").map((tool) => (
              <Link key={tool.value} href={`/templates?tool=${tool.value}`} prefetch={false}>
                {tool.label}
              </Link>
            ))}
          </div>
        </nav>
        <TemplatesGrid
          templates={items[0] && items[0].slug === featured[0]?.slug ? [...items.slice(1), items[0]] : items}
          emptyTitle="Templates coming soon"
          emptyDescription="Check back soon or become the first seller on Stax."
        />
        <div className="mt-9">
          <Pagination
            basePath="/"
            searchParams={sp}
            page={page}
            pageSize={pageSize}
            total={total}
          />
        </div>
      </section>
    </>
  );
}

async function SellCtaIfGuest() {
  const user = await isAuthenticated();
  if (user) return null;

  return (
    <section className="seller-pitch">
      <div className="wrap">
        <div>
          <h2 className="page-title">Sell your templates</h2>
          <p>Set your price. Whop handles payments and payouts.</p>
          <a href="/api/auth/login?redirect_to=%2Fsell" className="primary">
            Become a seller <ArrowRight size={18} aria-hidden />
          </a>
        </div>
        <div aria-hidden className="pitch-art">
          {["aperture-portfolio-theme-for-photographers", "claude-system-prompt-for-code-review", "block-first-wordpress-starter-theme"].map((slug) => (
            <DemoArt key={slug} src={`/seed-thumbnails/${slug}.webp`} width={400} height={225} />
          ))}
        </div>
      </div>
    </section>
  );
}
