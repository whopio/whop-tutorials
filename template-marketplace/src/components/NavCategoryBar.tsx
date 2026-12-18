"use client";

import { FilterList } from "./FilterList";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { CATEGORIES } from "@/constants/categories";

const NAV_CATEGORIES = CATEGORIES.filter((c) => c.value !== "OTHER");

export function NavCategoryBar() {
  const pathname = usePathname();
  const params = useSearchParams();

  // Only show the category bar on the marketplace grid (not on detail pages).
  if (pathname !== "/templates") return null;

  const activeTool = params?.get("tool") ?? null;
  const activeCategory = params?.get("category") ?? null;
  const q = params?.get("q") ?? null;

  const buildHref = (categoryValue: string | null) => {
    const next = new URLSearchParams();
    if (q) next.set("q", q);
    if (activeTool) next.set("tool", activeTool);
    if (categoryValue) next.set("category", categoryValue);
    const qs = next.toString();
    return `/templates${qs ? `?${qs}` : ""}`;
  };

  return (
    <nav aria-label="Browse by category" className="filter-bar categories">
      <FilterList active={activeCategory}>
        <Link href={buildHref(null)} prefetch={false} aria-current={!activeCategory ? "page" : undefined}>
          All categories
        </Link>
        {NAV_CATEGORIES.map((cat) => (
          <Link
            key={cat.value}
            href={buildHref(cat.value)}
            prefetch={false}
            aria-current={activeCategory === cat.value ? "page" : undefined}
          >
            {cat.label}
          </Link>
        ))}
      </FilterList>
    </nav>
  );
}
