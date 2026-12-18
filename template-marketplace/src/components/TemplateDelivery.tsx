import Link from "next/link";
import { CheckCircle2, Download, ExternalLink, FileText, Image as ImageIcon } from "lucide-react";
import type { Template, TemplateFile } from "@/generated/prisma/client";
import { TemplateCover } from "./TemplateCover";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

type Delivery = Pick<Template, "title" | "thumbnailUrl" | "content" | "shareUrl" | "deliveryType"> & {
  sellerProfile: { username: string };
};

export function TemplateDelivery({
  template, tool, files, confirmation, date,
}: {
  template: Delivery;
  tool: string;
  files: TemplateFile[];
  confirmation: string;
  date: Date;
}) {
  return (
    <>
      <div className="delivery-heading">
        <TemplateCover src={template.thumbnailUrl} label={tool} sizes="(max-width: 600px) 100vw, 320px" />
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold text-[var(--color-success)]">
            <CheckCircle2 size={18} aria-hidden />{confirmation}
          </p>
          <h1 className="page-title">{template.title}</h1>
          <div className="meta">
            <Link href={`/sellers/${template.sellerProfile.username}`} className="seller-link">
              @{template.sellerProfile.username}
            </Link>
            <span>·</span>
            {date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
          </div>
        </div>
      </div>
      {template.deliveryType === "SHARE_URL" && template.shareUrl && (
        <section className="delivery-action">
          <div>
            <h2 className="section-title">{tool} share URL</h2>
            <p className="muted mt-2">Open the link to copy the template to your workspace.</p>
          </div>
          <a className="primary" href={template.shareUrl} target="_blank" rel="noreferrer">
            Open template <ExternalLink size={16} aria-hidden />
          </a>
          <code className="muted col-span-full block break-all text-sm">{template.shareUrl}</code>
        </section>
      )}
      {template.deliveryType === "FILE_DOWNLOAD" && files.length > 0 && (
        <section>
          <h2 className="section-title">Download files</h2>
          <ul className="mt-4 divide-y divide-[var(--color-border)]">
            {files.map((file) => (
              <li className="file-line" key={file.id}>
                {file.mimeType.startsWith("image/") ? <ImageIcon size={20} /> : <FileText size={20} />}
                <div>
                  <p className="font-semibold">{file.fileName}</p>
                  <p className="muted text-sm">{formatBytes(file.fileSize)}</p>
                </div>
                <a className="primary" href={file.fileUrl} download={file.fileName}>
                  <Download size={17} aria-hidden /> Download
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      {template.content && (
        <section>
          <h2 className="section-title">Setup notes</h2>
          <p className="muted mt-3 whitespace-pre-wrap leading-relaxed">{template.content}</p>
        </section>
      )}
    </>
  );
}
