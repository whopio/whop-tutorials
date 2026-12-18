"use client";

import Image from "next/image";
import { useState } from "react";

interface CoverProps {
  src: string | null;
  label: string;
  alt?: string;
  sizes: string;
  eager?: boolean;
}

export function TemplateCover({ src, label, alt = "", sizes, eager }: CoverProps) {
  const [failedUrl, setFailedUrl] = useState<string>();
  return (
    <span className="template-cover">
      {src && src !== failedUrl ? (
        <Image
          src={src}
          alt={alt}
          sizes={sizes}
          unoptimized={src.startsWith("/seed-thumbnails/") && src.endsWith(".webp")}
          fill
          loading={eager ? "eager" : "lazy"}
          onError={() => setFailedUrl(src)}
        />
      ) : (
        <span className="cover-placeholder">
          <span>{label}</span>
          <span>Preview unavailable</span>
        </span>
      )}
    </span>
  );
}
