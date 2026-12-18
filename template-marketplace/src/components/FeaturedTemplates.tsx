"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { useState } from "react";
import type { TemplateCardSummary } from "@/lib/templates";
import { toolByValue } from "@/constants/categories";
import { TemplateCover } from "./TemplateCover";
import { PreviewArrows } from "./PreviewArrows";

type Feature = Pick<TemplateCardSummary, "title" | "slug" | "price" | "tool" | "thumbnailUrl"> & {
  username: string;
};

export function FeaturedTemplates({ items }: { items: Feature[] }) {
  const [index, setIndex] = useState(0);
  const item = items[index] ?? items[0];
  if (!item) return null;

  const href = `/templates/${item.slug}`;
  const tool = toolByValue(item.tool);
  const [name, ...rest] = item.title.split(" — ");
  const subtitle = rest.join(" — ");
  const size = name.length > 21 ? "long" : name.length > 10 ? "medium" : "short";
  const price = item.price ? `$${(item.price / 100).toFixed(item.price % 100 ? 2 : 0)}` : "Free";

  return (
    <section className="spotlight" aria-label="Featured templates" aria-roledescription="carousel">
      <div className="feature">
        <Link href={href} className="feature-art" aria-label={`View ${item.title}`}>
          <TemplateCover
            src={item.thumbnailUrl}
            label={tool.label}
            sizes="(min-width: 821px) 58vw, 100vw"
            eager
          />
        </Link>
        <div className="feature-copy">
          <span className="label">Featured template</span>
          <div aria-live="polite" aria-atomic="true">
            <h1 className={`display-title ${size}`}><Link href={href}>{name}</Link></h1>
            <p>
              {subtitle ? `${subtitle} for ${tool.label}` : `${tool.label} template`}
              <br />by <Link href={`/sellers/${item.username}`}>@{item.username}</Link>
            </p>
          </div>
          <div className="feature-bottom">
            <Link className="primary" href={href}>
              View template <span>{price}</span><ArrowUpRight size={19} aria-hidden />
            </Link>
            <PreviewArrows index={index} count={items.length} onChange={setIndex} label="template" />
          </div>
        </div>
      </div>
    </section>
  );
}
