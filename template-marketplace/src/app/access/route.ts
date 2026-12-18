import { NextRequest, NextResponse } from "next/server";
import { appUrl } from "@/lib/whop";

/**
 * Where Whop sends the buyer back after checkout.
 *
 * Two different URLs land here, with different query parameters:
 *  - The checkout configuration's redirect_url, after a normal payment:
 *    `payment_id`, `receipt_id` and `status=success`.
 *  - The Checkout element's returnUrl, after a step on another site such as
 *    3D Secure or a bank page: `payment` and `status` of `succeeded`,
 *    `failed` or `canceled`.
 *
 * Our own `template` parameter survives both trips. This route only picks
 * the next page. Access itself comes from the Purchase row that the
 * payment.succeeded webhook writes, never from these parameters.
 */
export function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const paymentId = params.get("payment_id") ?? params.get("payment");
  const status = params.get("status");
  const slug = params.get("template");
  const templatePath = slug ? `/templates/${encodeURIComponent(slug)}` : "/templates";

  if (status === "failed" || status === "canceled") {
    return NextResponse.redirect(`${appUrl}${templatePath}?checkout=${status}`, {
      status: 303,
    });
  }

  if (paymentId && /^pay_[A-Za-z0-9]{4,60}$/.test(paymentId)) {
    return NextResponse.redirect(`${appUrl}/access/${paymentId}`, { status: 303 });
  }

  return NextResponse.redirect(`${appUrl}${templatePath}`, { status: 303 });
}
