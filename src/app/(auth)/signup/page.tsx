"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlertCircle, ArrowRight, Loader2 } from "lucide-react";
import { createClient, supabaseBrowserConfigured } from "@/lib/supabase/browser";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthShell } from "@/components/auth/auth-shell";

export default function SignupPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabaseBrowserConfigured) {
      setError(
        "F09 Reach is not connected to Supabase yet. Add your Supabase keys to .env.local, then restart the app.",
      );
      return;
    }
    setLoading(true);
    setError(null);
    let errorMessage: string | null = null;
    let signedIn = false;
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      errorMessage = error?.message ?? null;
      signedIn = !!data.session;
    } catch (err) {
      errorMessage = err instanceof Error ? err.message : "Sign up failed";
    }
    setLoading(false);
    if (errorMessage) {
      setError(errorMessage);
      return;
    }
    if (!signedIn) {
      // Supabase projects require email confirmation by default.
      setNotice("Check your email for a confirmation link, then sign in.");
      return;
    }
    router.push("/onboarding");
    router.refresh();
  }

  return (
    <AuthShell>
      <div className="animate-rise">
        <p className="text-sm font-semibold text-primary">Start free</p>
        <h1 className="mt-2 font-display text-[34px] font-semibold leading-[1.05] tracking-[-0.04em] text-ink">
          Create your workspace
        </h1>
        <p className="mt-2 text-[15px] leading-6 text-muted-foreground">
          Tell us about your business. We&apos;ll help with the buyers, the plan, and the first draft.
        </p>

        <div className="mt-8 rounded-3xl border border-border/80 bg-white p-5 shadow-card sm:p-7">
          {!supabaseBrowserConfigured && (
            <p className="mb-5 flex items-start gap-2.5 rounded-2xl border border-warning/20 bg-warning/[0.07] p-3.5 text-xs leading-5 text-warning">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Backend not connected. Add your Supabase and AI keys to <code className="font-semibold">.env.local</code>,
                then restart the app.
              </span>
            </p>
          )}
          <form onSubmit={onSubmit} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="email">Work email</Label>
              <Input
                id="email"
                type="email"
                required
                autoComplete="email"
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="password">Password</Label>
                <span className="text-xs text-muted-foreground">At least 10 characters</span>
              </div>
              <Input
                id="password"
                type="password"
                required
                minLength={10}
                autoComplete="new-password"
                placeholder="Choose a password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            {error && (
              <p role="alert" className="flex items-start gap-2 rounded-xl bg-destructive/[0.07] px-3.5 py-3 text-sm leading-5 text-destructive">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                {error}
              </p>
            )}
            {notice && <p role="status" className="text-sm leading-6 text-foreground">{notice}</p>}
            <Button type="submit" disabled={loading} size="lg" className="w-full">
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Creating account…
                </>
              ) : (
                <>
                  Create account
                  <ArrowRight className="ml-2 h-4 w-4" />
                </>
              )}
            </Button>
          </form>
        </div>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-primary underline-offset-4 hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}
