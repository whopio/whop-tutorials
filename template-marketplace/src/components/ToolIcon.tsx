import type { Tool } from "@/generated/prisma/client";

// Simple monochrome symbols for the editor's format picker.
const paths: Record<Tool, string> = {
  NOTION: "M5 3h14v18H5z M8 8h8M8 12h8M8 16h5",
  FIGMA: "M12 4a8 8 0 1 0 8 8h-8z M15 2v7h7a8 8 0 0 0-7-7z",
  WEBFLOW: "M3 5h18v14H3z M3 9h18M10 9v10",
  FRAMER: "M4 4h16v16H4z M4 4l16 16M4 20 20 4",
  WORDPRESS: "M4 3h16v18H4z M8 7h8v5H8zM8 16h8",
  CODE: "m8 6-6 6 6 6m8-12 6 6-6 6M14 4l-4 16",
  DOCX: "M6 2h8l5 5v15H6z M14 2v6h5M9 12h7M9 16h5",
  XLSX: "M3 4h18v16H3z M3 9h18M3 14h18M10 4v16",
  PPTX: "M3 4h18v13H3z M12 17v4M8 21h8M7 12l3-3 3 2 4-4",
  AI_PROMPT: "M3 4h18v13H9l-5 4v-4H3z M7 9h10M7 13h6",
  OTHER: "M3 6h7l2 2h9v12H3z",
};

export function ToolIcon({ tool, className }: { tool: Tool; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={paths[tool]} />
    </svg>
  );
}
