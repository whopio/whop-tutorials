import { Suspense } from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { requireSeller } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { TemplateForm, type TemplateFormState } from "@/components/TemplateForm";
import { TemplateFileUploader } from "@/components/TemplateFileUploader";
import { PublishButton } from "@/components/PublishButton";
import { ArchiveButton } from "@/components/ArchiveButton";
import { DeleteButton } from "@/components/DeleteButton";
import { PromoCodesPanel } from "@/components/PromoCodesPanel";

function statusLabel(status: "DRAFT" | "PUBLISHED" | "ARCHIVED"): string {
  switch (status) {
    case "DRAFT":
      return "Draft";
    case "PUBLISHED":
      return "Published";
    case "ARCHIVED":
      return "Archived";
  }
}

export default function EditTemplatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<EditTemplateSkeleton />}>
      <EditTemplateContent params={params} />
    </Suspense>
  );
}

function EditTemplateSkeleton() {
  return (
    <main className="page editor">
      <div className="h-4 w-40 animate-pulse rounded bg-[var(--color-surface-elevated)]" />
      <div className="mt-4 h-10 w-80 animate-pulse rounded-lg bg-[var(--color-surface-elevated)]" />
      <div className="mt-8 h-96 animate-pulse rounded-2xl bg-[var(--color-surface-elevated)]" />
    </main>
  );
}

async function EditTemplateContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { seller } = await requireSeller();

  const template = await prisma.template.findFirst({
    where: { id, sellerProfileId: seller.id },
    include: {
      files: { orderBy: { displayOrder: "asc" } },
      _count: { select: { purchases: true } },
    },
  });
  if (!template) notFound();

  const previewFiles = template.files.filter((f) => f.kind === "PREVIEW");
  const downloadFiles = template.files.filter((f) => f.kind === "DOWNLOAD");
  const isPublished = template.status === "PUBLISHED";
  const isArchived = template.status === "ARCHIVED";
  const purchaseCount = template._count.purchases;
  const canHardDelete = purchaseCount === 0;

  const initial: TemplateFormState = {
    title: template.title,
    description: template.description,
    priceDollars: (template.price / 100).toFixed(2),
    tool: template.tool,
    category: template.category,
    deliveryType: template.deliveryType,
    shareUrl: template.shareUrl ?? "",
    content: template.content ?? "",
  };

  return (
    <main className="page editor">
      <Link
        href="/sell/dashboard"
        className="back-link"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to dashboard
      </Link>

      <div className="page-heading">
        <div>
          <p className="label mb-3">
            Edit template · {statusLabel(template.status)}
          </p>
          <h1 className="page-title">
            {template.title}
          </h1>
        </div>
        <div className="action-row">
          {template.whopCheckoutUrl && isPublished && (
            <a
              href={template.whopCheckoutUrl}
              target="_blank"
              rel="noreferrer"
              className="secondary"
            >
              View checkout
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
          {(isPublished || isArchived) && (
            <ArchiveButton templateId={template.id} isArchived={isArchived} />
          )}
          {!isArchived && (
            <PublishButton
              templateId={template.id}
              alreadyPublished={isPublished}
            />
          )}
        </div>
      </div>

      <div className="editor-grid">
        <TemplateForm templateId={template.id} initial={initial} />

        <aside className="min-w-0 space-y-8">
          <section>
            <h2 className="section-title">
              Preview images
            </h2>
            <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
              Up to 6 images, 8 MB each. The first becomes the thumbnail.
            </p>
            <div className="mt-3">
              <TemplateFileUploader
                templateId={template.id}
                kind="preview"
                files={previewFiles}
              />
            </div>
          </section>

          {template.deliveryType === "FILE_DOWNLOAD" && (
            <section>
              <h2 className="section-title">
                Downloadable files
              </h2>
              <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
                Up to 10 files, 16 MB each. Revealed only after purchase.
              </p>
              <div className="mt-3">
                <TemplateFileUploader
                  templateId={template.id}
                  kind="downloadable"
                  files={downloadFiles}
                />
              </div>
            </section>
          )}

          <section id="promo-codes">
            <h2 className="section-title">
              Promo codes
            </h2>
            <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
              Buyers can enter a percentage or fixed discount code at checkout.
            </p>
            <div className="mt-3">
              <PromoCodesPanel
                templateId={template.id}
                isPublished={template.status === "PUBLISHED" && !!template.whopProductId}
              />
            </div>
          </section>
        </aside>
      </div>

      <section
        id="danger-zone"
        className="mt-12 border-t border-[var(--color-border)] pt-6"
      >
        <h2 className="section-title text-[var(--color-error)]">
          Delete template
        </h2>
        <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
          {canHardDelete
            ? "No purchases yet. You can permanently delete this template."
            : `${purchaseCount} ${purchaseCount === 1 ? "buyer has" : "buyers have"} purchased this template. Archive the listing to stop new sales and keep access for existing buyers.`}
        </p>
        <div className="mt-4">
          <DeleteButton templateId={template.id} templateTitle={template.title} />
        </div>
      </section>
    </main>
  );
}
