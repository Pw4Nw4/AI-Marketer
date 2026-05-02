import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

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

  if (b && e) {
    const supabase = createAdminClient();
    const { error: insErr } = await supabase
      .from("unsubscribes")
      .upsert(
        {
          business_id: b,
          email: e.toLowerCase(),
          token,
          reason: "user_unsubscribe",
        },
        { onConflict: "business_id,email" },
      );
    if (insErr) error = insErr.message;
    else recorded = true;
  } else {
    error = "missing_params";
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-2xl font-semibold">
          {recorded ? "You're unsubscribed." : "Unsubscribe"}
        </h1>
        {recorded ? (
          <p className="mt-3 text-muted-foreground">
            We won&apos;t send you any more email. Sorry to see you go.
          </p>
        ) : (
          <p className="mt-3 text-destructive">{error ?? "Something went wrong."}</p>
        )}
      </div>
    </main>
  );
}
