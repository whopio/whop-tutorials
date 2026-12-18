import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ArrowRight, ShieldCheck } from "lucide-react";


const errorMessages: Record<string, string> = {
  invalid_state: "This sign-in link has expired or is invalid. Try signing in again.",
  token_exchange: "Whop couldn't issue a token. Check your network and retry.",
  userinfo: "We signed you in but couldn't fetch your profile. Try again.",
};

export default function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; detail?: string }>;
}) {
  // searchParams is dynamic in Next 16; Cache Components requires reading
  // it inside Suspense. We render nothing visible during the resolve since
  // the happy path is an immediate redirect to /api/auth/login.
  return (
    <Suspense fallback={null}>
      <SignInContent searchParams={searchParams} />
    </Suspense>
  );
}

async function SignInContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; detail?: string }>;
}) {
  const { error, detail } = await searchParams;

  // Happy path: skip the welcome card and go straight to Whop. The page is
  // only rendered when an OAuth error needs to surface a friendly message.
  if (!error) redirect("/api/auth/login");

  const friendly = errorMessages[error] ?? `Sign-in failed (${error}).`;

  return (
    <main className="page narrow">
      <section className="status-panel">
        <p className="label justify-center">Welcome to Stax</p>
        <h1 className="page-title mt-5">Sign in again</h1>
        <div className="mx-auto mt-4 max-w-md" role="alert">
          <p>{friendly}</p>
          {detail && <pre className="muted mt-3 whitespace-pre-wrap break-all text-sm">{detail}</pre>}
        </div>
        <a className="primary mt-7" href="/api/auth/login">
          Continue with Whop <ArrowRight size={18} />
        </a>
        <p className="muted mt-6 flex items-center justify-center gap-2 text-sm">
          <ShieldCheck size={18} aria-hidden /> Your password stays with Whop.
        </p>
        <p className="muted mt-2 text-sm">By continuing, you agree to use Stax for testing only during sandbox.</p>
      </section>
    </main>
  );
}
