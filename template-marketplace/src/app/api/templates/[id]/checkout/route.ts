import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { appUrl, whop } from "@/lib/whop";

/**
 * Creates a checkout session for one buyer of a paid template.
 *
 * The variant (price and application fee) was created on the seller's
 * subaccount at publish time. Each buyer gets a fresh checkout
 * configuration for that variant so it can carry our template ID in
 * metadata and send the buyer back to our access page. The detail page
 * mounts the Whop Elements checkout from the returned ID.
 *
 * No sign-in: Whop collects the buyer's email at checkout, and the
 * payment.succeeded webhook creates the Purchase row.
 */
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const template = await prisma.template.findUnique({
    where: { id },
    select: {
      id: true,
      slug: true,
      status: true,
      price: true,
      whopPlanId: true,
      sellerProfile: { select: { whopCompanyId: true } },
    },
  });
  if (!template || template.status !== "PUBLISHED" || !template.whopPlanId) {
    return NextResponse.json({ error: "Not available" }, { status: 404 });
  }

  // After a normal payment Whop sends the buyer to redirect_url with
  // payment_id appended. It must be https, so on http://localhost we leave
  // it out and the Checkout element's onComplete takes the buyer on.
  const returnUrl = `${appUrl}/access?template=${template.slug}`;

  try {
    const config = await whop.checkoutConfigurations.create({
      account_id: template.sellerProfile.whopCompanyId,
      variant_id: template.whopPlanId,
      mode: "payment",
      ...(returnUrl.startsWith("https://") && { redirect_url: returnUrl }),
      metadata: { template_id: template.id },
    });
    return NextResponse.json({ sessionId: config.id, returnUrl });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("Checkout session failed", { templateId: id, message });
    return NextResponse.json(
      { error: "Couldn't start checkout", detail: message.slice(0, 500) },
      { status: 502 },
    );
  }
}
