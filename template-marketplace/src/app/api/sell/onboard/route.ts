import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { generateUsername } from "@/lib/username";
import { appUrl, whop } from "@/lib/whop";

export async function POST() {
  const session = await getSession();
  if (!session.userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({ where: { id: session.userId } });
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  // Idempotent: already a seller → just send them to the dashboard
  const existing = await prisma.sellerProfile.findUnique({
    where: { userId: user.id },
  });
  if (existing) {
    return NextResponse.json({ url: "/sell/dashboard" });
  }

  const isSandbox = process.env.WHOP_SANDBOX === "true";

  try {
    // Create the seller's subaccount. accounts.create has no parent field:
    // the account that owns the API key becomes the parent. external_id is
    // our user ID, so a retried request returns the same subaccount instead
    // of creating a second one.
    const account = await whop.accounts.create({
      email: user.email,
      title: `${user.name ?? user.email}'s Templates`,
      external_id: user.id,
    });

    const username = await generateUsername(
      user.name ?? user.email.split("@")[0],
    );

    if (isSandbox) {
      await prisma.sellerProfile.create({
        data: {
          userId: user.id,
          username,
          whopCompanyId: account.id,
          kycComplete: true,
        },
      });
      return NextResponse.json({ url: "/sell/dashboard" });
    }

    // Production: create the seller in pending KYC state and hand off to
    // Whop's hosted onboarding. Whop sends them back to the dashboard.
    await prisma.sellerProfile.create({
      data: {
        userId: user.id,
        username,
        whopCompanyId: account.id,
        kycComplete: false,
      },
    });

    const accountLink = await whop.accountLinks.create({
      account_id: account.id,
      use_case: "account_onboarding",
      return_url: `${appUrl}/sell/dashboard`,
      refresh_url: `${appUrl}/sell?refresh=true`,
    });

    return NextResponse.json({ url: accountLink.url });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    const status =
      typeof err === "object" && err !== null && "statusCode" in err && typeof err.statusCode === "number"
        ? err.statusCode
        : 500;
    console.error("Seller onboard failed", { status, message });
    return NextResponse.json(
      { error: "Onboarding failed", detail: message.slice(0, 500), status },
      { status: 500 },
    );
  }
}
