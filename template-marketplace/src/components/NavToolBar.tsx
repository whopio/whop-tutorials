"use client";

import { FilterList } from "./FilterList";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { TOOLS } from "@/constants/categories";
import { useEffect, useRef } from "react";
import { ThemeToggle } from "./ThemeToggle";

const NAV_TOOLS = TOOLS.filter((t) => t.value !== "OTHER");

export function NavToolBar() {
  const pathname = usePathname();
  const params = useSearchParams();
  const onTemplatesPage = pathname?.startsWith("/templates") ?? false;
  const activeTool = onTemplatesPage ? params?.get("tool") : null;

  const buildHref = (toolValue: string | null) => {
    const next = new URLSearchParams();
    const q = params?.get("q");
    if (q) next.set("q", q);
    if (toolValue) next.set("tool", toolValue);
    const qs = next.toString();
    return `/templates${qs ? `?${qs}` : ""}`;
  };

  const menu = useRef<HTMLElement>(null);
  useEffect(() => {
    menu.current?.hidePopover?.();
  }, [pathname, params]);

  const links = (
    <>
      <Link href={buildHref(null)} prefetch={false} aria-current={onTemplatesPage && !activeTool ? "page" : undefined}>
        All templates
      </Link>
      {NAV_TOOLS.map((tool) => (
        <Link
          key={tool.value}
          href={buildHref(tool.value)}
          prefetch={false}
          aria-current={activeTool === tool.value ? "page" : undefined}
        >
          {tool.label}
        </Link>
      ))}
    </>
  );

  return (
    <>
      {pathname === "/templates" && (
        <nav aria-label="Browse by tool" className="filter-bar">
          <FilterList active={activeTool}>{links}</FilterList>
        </nav>
      )}
      <nav
        ref={menu}
        className="menu-panel"
        id="menu"
        popover="auto"
        aria-label="Mobile navigation"
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("a")) e.currentTarget.hidePopover();
        }}
      >
        <div className="flex items-center justify-between">
          <Link href="/sell" className="text-link">Sell on Stax ↗</Link>
          <ThemeToggle />
        </div>
        <div className="menu-links">{links}</div>
      </nav>
    </>
  );
}
