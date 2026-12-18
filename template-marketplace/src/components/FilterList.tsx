import { useEffect, useRef, type ReactNode } from "react";

export function FilterList({ active, children }: {
  active: string | null | undefined;
  children: ReactNode;
}) {
  const row = useRef<HTMLDivElement>(null);

  // Move just the filter strip. Vertical page position belongs to the router.
  useEffect(() => {
    const el = row.current;
    const link = el?.querySelector<HTMLElement>("[aria-current]");
    if (!el || !link) return;
    const { left, right } = link.getBoundingClientRect();
    const bounds = el.getBoundingClientRect();
    if (left < bounds.left + 12 || right > bounds.right - 24) {
      el.scrollLeft += left - bounds.left - (el.clientWidth - link.offsetWidth) / 2;
    }
  }, [active]);

  return <div ref={row} className="wrap no-scrollbar">{children}</div>;
}
