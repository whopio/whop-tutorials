"use client";

import { useRef, useState } from "react";
import { Maximize2, X } from "lucide-react";
import { TemplateCover } from "./TemplateCover";
import { PreviewArrows } from "./PreviewArrows";

export function TemplateGallery({ title, label, images }: {
  title: string;
  label: string;
  images: string[];
}) {
  const [index, setIndex] = useState(0);
  const zoom = useRef<HTMLDialogElement>(null);
  const thumbs = useRef<HTMLDivElement>(null);
  const count = images.length;

  function select(i: number) {
    setIndex(i);
    thumbs.current?.children[i]?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  const arrows = <PreviewArrows index={index} count={count} onChange={select} label="preview" />;
  const cover = (
    <TemplateCover
      label={label}
      src={images[index] ?? null}
      alt={`${title}, preview ${index + 1}`}
      sizes="(min-width: 821px) 57vw, 100vw"
      eager
    />
  );

  return (
    <section
      className="gallery"
      aria-label="Template previews"
      onKeyDown={(event) => {
        if (count < 2 || !["ArrowRight", "ArrowLeft"].includes(event.key)) return;
        event.preventDefault();
        const next = (index + count + (event.key === "ArrowLeft" ? -1 : 1)) % count;
        select(next);
        if (thumbs.current?.contains(event.target as Node)) {
          thumbs.current.querySelectorAll("button")[next]?.focus();
        }
      }}
    >
      <button
        type="button"
        className="gallery-image"
        disabled={!count}
        onClick={() => zoom.current?.showModal()}
        aria-label={count ? "Enlarge preview" : "Preview unavailable"}
      >
        {cover}
        {count > 0 && <Maximize2 size={19} aria-hidden />}
      </button>
      {count > 1 && (
        <div className="gallery-strip">
          <div ref={thumbs} className="thumbs no-scrollbar">
            {images.map((src, i) => (
              <button
                key={i}
                type="button"
                aria-label={`Show preview ${i + 1}`}
                aria-pressed={index === i}
                onClick={() => select(i)}
              >
                <TemplateCover src={src} label={label} sizes="140px" />
              </button>
            ))}
          </div>
          <span className="counter" aria-live="polite">
            {String(index + 1).padStart(2, "0")} / {String(count).padStart(2, "0")}
          </span>
          {arrows}
        </div>
      )}
      <dialog ref={zoom} aria-label={title} className="preview-dialog">
        <div className="flex items-center justify-between gap-4 pb-3">
          {arrows}
          <button type="button" aria-label="Close preview" className="icon-btn ml-auto" onClick={() => zoom.current?.close()}>
            <X size={22} />
          </button>
        </div>
        <TemplateCover src={images[index] ?? null} label={label} alt={title} sizes="100vw" />
      </dialog>
    </section>
  );
}
