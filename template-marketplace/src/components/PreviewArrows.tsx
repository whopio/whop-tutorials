import { ArrowLeft, ArrowRight } from "lucide-react";

export function PreviewArrows({
  index, count, onChange, label,
}: {
  index: number;
  count: number;
  onChange: (index: number) => void;
  label: string;
}) {
  if (count < 2) return null;
  return (
    <div className="preview-arrows">
      <button
        type="button"
        className="icon-btn"
        onClick={() => onChange((index + count - 1) % count)}
        aria-label={`Previous ${label}`}
      >
        <ArrowLeft size={20} />
      </button>
      <button
        type="button"
        className="icon-btn"
        onClick={() => onChange((index + 1) % count)}
        aria-label={`Next ${label}`}
      >
        <ArrowRight size={20} />
      </button>
    </div>
  );
}
