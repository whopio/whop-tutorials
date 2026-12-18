import Link from "next/link";
import { Star } from "lucide-react";
import { toolByValue } from "@/constants/categories";
import type { TemplateCardSummary } from "@/lib/templates";
import { TemplateCover } from "./TemplateCover";

function formatPrice(cents: number): string {
  if (cents === 0) return "Free";
  return `$${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
}

export function TemplateCard({ template }: { template: TemplateCardSummary }) {
  const tool = toolByValue(template.tool);
  return (
    <Link href={`/templates/${template.slug}`} className="template-card">
      <TemplateCover
        src={template.thumbnailUrl}
        label={tool.label}
        sizes="(min-width: 1040px) 32vw, (min-width: 640px) 50vw, 100vw"
      />
      <div className="card-caption">
        <h3>{template.title}</h3>
        <strong>{formatPrice(template.price)}</strong>
      </div>
      <div className="card-credit">
        <span>@{template.seller.username} · {tool.label}</span>
        {template.reviewCount > 0 && template.avgRating !== null ? (
          <span className="rating">
            <Star size={14} fill="currentColor" aria-label="Rating" />
            {template.avgRating.toFixed(1)} ({template.reviewCount})
          </span>
        ) : (
          <span>New</span>
        )}
      </div>
      <span className="sr-only">{template.deliveryType === "FILE_DOWNLOAD" ? "Download" : "Share URL"}</span>
    </Link>
  );
}
