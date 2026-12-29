import { CheckCircle2, MailX, TriangleAlert } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { BrandMark } from "@/components/brand/brand-mark";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Unsubscribe",
  robots: { index: false, follow: false },
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function UnsubscribePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ b?: string; e?: string }>;
}) {
  const { token } = await params;
  const { b, e } = await searchParams;

  let recorded = false;
  let error: string | null = null;

  if (b && e && UUID_RE.test(b) && e.length <= 320) {
    const supabase = createAdminClient();
    const { error: rpcError } = await supabase.rpc("record_unsubscribe", {
      p_business_id: b,
      p_email: e,
      p_token: token.slice(0, 200),
      p_reason: "user_unsubscribe",
    });
    if (rpcError) {
      error = "We could not record your request. Please reply to the email and ask the sender to remove you.";
    } else {
      recorded = true;
    }
  } else {
    error = "This unsubscribe link is incomplete or invalid.";
  }

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-background px-5 py-10">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(36rem_22rem_at_50%_0%,rgba(43,75,242,0.14),transparent_70%)]" />
      <div className="relative w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <BrandMark />
        </div>
        <div className="rounded-[28px] border border-border/80 bg-white p-7 text-center shadow-card sm:p-9">
          <span
            className={`mx-auto grid h-14 w-14 place-items-center rounded-2xl ${
              recorded ? "bg-success/10 text-success" : "bg-warning/10 text-warning"
            }`}
          >
            {recorded ? <CheckCircle2 className="h-7 w-7" /> : <TriangleAlert className="h-7 w-7" />}
          </span>
          <h1 className="mt-5 font-display text-[28px] font-semibold leading-tight tracking-[-0.035em] text-ink">
            {recorded ? "You're unsubscribed." : "We could not finish that"}
          </h1>
          {recorded ? (
            <p className="mt-3 text-[15px] leading-7 text-muted-foreground">
              We won&apos;t send you any more email. Sorry to see you go.
            </p>
          ) : (
            <p className="mt-3 text-[15px] leading-7 text-destructive">
              {error ?? "Something went wrong. Please try the link in your email again."}
            </p>
          )}
        </div>
        <p className="mt-6 flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <MailX className="h-3.5 w-3.5" />
          This link only changes email settings for the sender who contacted you.
        </p>
      </div>
    </main>
  );
}
