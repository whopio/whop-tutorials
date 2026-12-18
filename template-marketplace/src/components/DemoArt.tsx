"use client";

import Image from "next/image";
import { useState } from "react";

interface DemoArtProps {
  /** A file in public/seed-thumbnails. The repo ships no images, so it may be missing. */
  src: string;
  width: number;
  height: number;
  eager?: boolean;
  unoptimized?: boolean;
}

/**
 * Decorative artwork for the home and sell pages. If the image isn't in
 * public/seed-thumbnails, we show the striped cover placeholder instead of a
 * broken image.
 */
export function DemoArt({ src, width, height, eager, unoptimized }: DemoArtProps) {
  const [missing, setMissing] = useState(false);

  if (missing) return <span className="art-placeholder" />;

  return (
    <Image
      src={src}
      alt=""
      width={width}
      height={height}
      unoptimized={unoptimized}
      loading={eager ? "eager" : "lazy"}
      onError={() => setMissing(true)}
    />
  );
}
