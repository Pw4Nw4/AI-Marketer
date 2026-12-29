"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { AlertCircle, ArrowRight, Loader2 } from "lucide-react";
import { createClient, supabaseBrowserConfigured } from "@/lib/supabase/browser";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthShell } from "@/components/auth/auth-shell";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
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
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      errorMessage = error?.message ?? null;
    } catch (err) {
      errorMessage = err instanceof Error ? err.message : "Sign in failed";
    }
    setLoading(false);
    if (errorMessage) {
      setError(errorMessage);
      return;
    }
    const next = params.get("next") ?? "";
    // Only follow paths on this site, never another address.
    router.push(/^\/(?![/\\])/.test(next) ? next : "/dashboard");
    router.refresh();
  }

  return (
    <AuthShell>
      <div className="animate-rise">
        <p className="text-sm font-semibold text-primary">Welcome back</p>
        <h1 className="mt-2 font-display text-[34px] font-semibold leading-[1.05] tracking-[-0.04em] text-ink">
          Sign in to F09 Reach
        </h1>
        <p className="mt-2 text-[15px] leading-6 text-muted-foreground">
          Pick up your leads, drafts, and replies where you left them.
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
              <Label htmlFor="email">Email</Label>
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
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                required
                autoComplete="current-password"
                placeholder="Your password"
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
            <Button type="submit" disabled={loading} size="lg" className="w-full">
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Signing in…
                </>
              ) : (
                <>
                  Sign in
                  <ArrowRight className="ml-2 h-4 w-4" />
                </>
              )}
            </Button>
          </form>
        </div>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          New to F09 Reach?{" "}
          <Link href="/signup" className="font-semibold text-primary underline-offset-4 hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
