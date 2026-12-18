"use client";

import { Search } from "lucide-react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useState, type FormEvent } from "react";

export function HeaderSearch() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [value, setValue] = useState(() => params?.get("q") ?? "");

  // Keep the field in sync with back/forward navigation before painting.
  const [previous, setPrevious] = useState({ params, pathname });
  if (previous.params !== params || previous.pathname !== pathname) {
    setPrevious({ params, pathname });
    if (pathname?.startsWith("/templates")) setValue(params?.get("q") ?? "");
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    e.currentTarget.querySelector("input")?.blur();
    const q = value.trim();
    const search = new URLSearchParams();
    if (q) search.set("q", q);
    router.push(`/templates${search.toString() ? `?${search.toString()}` : ""}`);
  }

  return (
    <form onSubmit={onSubmit} role="search" className="mast-search">
      <label>
        <Search size={19} aria-hidden />
        <input
          type="search"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Search templates"
          aria-label="Search templates"
          onKeyDown={(e) => {
            if (e.key === "Escape" && !value) e.currentTarget.blur();
          }}
        />
      </label>
    </form>
  );
}
