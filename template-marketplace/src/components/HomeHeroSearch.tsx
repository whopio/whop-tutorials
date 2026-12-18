"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export function HomeHeroSearch() {
  const router = useRouter();
  const [value, setValue] = useState("");

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const q = value.trim();
    const search = new URLSearchParams();
    if (q) search.set("q", q);
    router.push(`/templates${search.toString() ? `?${search.toString()}` : ""}`);
  }

  return (
    <form onSubmit={onSubmit} role="search" className="collection-search">
      <input
        type="search"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Find a template"
        aria-label="Search templates"
      />
      <button type="submit" className="icon-btn" aria-label="Search">
        <Search size={18} aria-hidden />
      </button>
    </form>
  );
}
