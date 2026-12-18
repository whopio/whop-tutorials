import { Suspense } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { TOOLS, CATEGORIES } from "@/constants/categories";
import { TemplatesGrid } from "@/components/TemplatesGrid";
import { Pagination } from "@/components/Pagination";
import { listPublishedTemplates } from "@/lib/templates";
import type { Tool, Category } from "@/generated/prisma/client";

const TOOL_VALUES = TOOLS.map((t) => t.value);
const CATEGORY_VALUES = CATEGORIES.map((c) => c.value);

function parseTool(input: string | undefined): Tool | undefined {
  if (!input) return undefined;
  return TOOL_VALUES.includes(input as Tool) ? (input as Tool) : undefined;
}

function parseCategory(input: string | undefined): Category | undefined {
  if (!input) return undefined;
  return CATEGORY_VALUES.includes(input as Category) ? (input as Category) : undefined;
}

export default function TemplatesPage({
  searchParams,
}: {
  searchParams: Promise<{ tool?: string; category?: string; page?: string; q?: string }>;
}) {
  return (
    <Suspense fallback={<TemplatesPageSkeleton />}>
      <TemplatesPageContent searchParams={searchParams} />
    </Suspense>
  );
}

function TemplatesPageSkeleton() {
  return (
    <main className="page">
      <div className="h-4 w-32 animate-pulse rounded bg-[var(--color-surface-elevated)]" />
      <div className="mt-2 h-10 w-72 animate-pulse rounded-lg bg-[var(--color-surface-elevated)] sm:h-12 lg:h-14" />
      <div className="template-grid mt-8">
        {Array.from({ length: 8 }).map((_, i) => (
          <div
            key={i}
            className="aspect-[16/9] animate-pulse rounded-2xl bg-[var(--color-surface-elevated)]"
          />
        ))}
      </div>
    </main>
  );
}

async function TemplatesPageContent({
  searchParams,
}: {
  searchParams: Promise<{ tool?: string; category?: string; page?: string; q?: string }>;
}) {
  const sp = await searchParams;
  const tool = parseTool(sp.tool);
  const category = parseCategory(sp.category);
  const page = Math.max(1, parseInt(sp.page ?? "1", 10) || 1);
  const q = sp.q?.trim() || undefined;

  const { items, total, pageSize } = await listPublishedTemplates({
    tool,
    category,
    q,
    page,
    sort: "recent",
  });

  const activeToolMeta = tool ? TOOLS.find((t) => t.value === tool) : null;
  const activeCategoryMeta = category ? CATEGORIES.find((c) => c.value === category) : null;

  const title = activeToolMeta
    ? `${activeToolMeta.label} templates`
    : activeCategoryMeta
      ? `${activeCategoryMeta.label} templates`
      : "All templates";

  return (
    <main className="page">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="page-title">{title}</h1>
        <p className="muted pb-1">
          {total} {total === 1 ? "template" : "templates"} · Newest first
        </p>
      </div>
      {(q || (activeToolMeta && activeCategoryMeta)) && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {activeToolMeta && activeCategoryMeta && <span>{activeCategoryMeta.label}</span>}
          {q && (
            <Link
              href={makeHref({ ...sp, q: undefined, page: undefined })}
              prefetch={false}
              className="text-link rounded-md bg-[var(--color-accent-subtle)] px-3"
            >
              <span className="break-all">“{q}”</span>
              <X size={16} aria-hidden />
              <span className="sr-only">Clear search</span>
            </Link>
          )}
        </div>
      )}

      <div className="mt-8">
        <TemplatesGrid
          templates={items}
          emptyTitle={
            q
              ? `No templates match “${q}”`
              : activeToolMeta
                ? `No ${activeToolMeta.label} templates yet`
                : activeCategoryMeta
                  ? `No ${activeCategoryMeta.label} templates yet`
                  : "No templates yet"
          }
          emptyDescription={
            q
              ? "Try a different keyword, or clear the search to browse everything."
              : activeToolMeta
                ? `Be the first seller to publish a ${activeToolMeta.label} template on Stax.`
                : "Templates will appear here as sellers publish them."
          }
        />
      </div>

      <div className="mt-10">
        <Pagination
          basePath="/templates"
          searchParams={sp}
          page={page}
          pageSize={pageSize}
          total={total}
        />
      </div>
    </main>
  );
}

function makeHref(sp: Record<string, string | undefined>): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    if (v) params.set(k, v);
  }
  const qs = params.toString();
  return qs ? `/templates?${qs}` : "/templates";
}
