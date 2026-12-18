import { Suspense } from "react";
import Link from "next/link";
import { DemoArt } from "@/components/DemoArt";
import { ArrowRight, ShieldCheck, Tag, Wallet } from "lucide-react";
import { requireAuth, getSellerProfile } from "@/lib/auth";
import { BecomeSellerButton } from "@/components/BecomeSellerButton";

const benefits = [
  {
    icon: Wallet,
    title: "5% platform fee",
    body: "Set your own prices. Stax takes 5% of each sale.",
  },
  {
    icon: ShieldCheck,
    title: "Payouts through Whop",
    body: "Manage identity verification, tax forms and payouts with Whop.",
  },
  {
    icon: Tag,
    title: "Run your own promotions",
    body: "Create a percentage or fixed discount for a specific template.",
  },
];

export default function SellPage() {
  // Page is session-gated (requireAuth) and checks seller status, so the
  // body is wrapped in Suspense. The buyer sees the hero shell while the
  // session lookup resolves, then either the seller-welcome panel or the
  // become-a-seller pitch streams in.
  return (
    <Suspense fallback={<SellPageSkeleton />}>
      <SellPageContent />
    </Suspense>
  );
}

function SellPageSkeleton() {
  return (
    <main className="page" aria-busy="true">
      <div className="h-72 animate-pulse bg-[var(--color-surface-elevated)]" />
    </main>
  );
}

async function SellPageContent() {
  const user = await requireAuth();
  const seller = await getSellerProfile(user.id);

  if (seller) {
    return (
      <main className="page narrow">
        <div className="status-panel">
          <p className="label justify-center">You&rsquo;re a seller on Stax</p>
          <h1 className="page-title mt-5">Welcome back, @{seller.username}</h1>
          <Link href="/sell/dashboard" className="primary mt-7">
            Open seller dashboard <ArrowRight size={18} />
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main>
      <div className="spotlight">
        <div className="feature sell-feature">
          <div className="feature-copy">
            <span className="label">For creators</span>
            <div>
              <h1 className="display-title">Sell your templates</h1>
              <p>Upload your work, set a price and publish on Stax.</p>
            </div>
            <div>
              <BecomeSellerButton isSandbox={process.env.WHOP_SANDBOX === "true"} />
              <small>We&rsquo;ll create a Whop subaccount for you.</small>
            </div>
          </div>
          <div className="feature-art" aria-hidden>
            <DemoArt src="/seed-thumbnails/aperture-project.webp" width={1600} height={900} unoptimized eager />
          </div>
        </div>
      </div>
      <div className="wrap benefits">
        {benefits.map((b) => (
          <section key={b.title}>
            <b.icon size={24} aria-hidden />
            <h2>{b.title}</h2>
            <p className="muted">{b.body}</p>
          </section>
        ))}
      </div>
    </main>
  );
}
