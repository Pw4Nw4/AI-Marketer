import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function Landing() {
  return (
    <main className="flex min-h-screen flex-col">
      <header className="flex items-center justify-between border-b px-6 py-4">
        <Link href="/" className="text-lg font-semibold">
          AI Marketer
        </Link>
        <div className="flex items-center gap-2">
          <Button asChild variant="ghost">
            <Link href="/login">Sign in</Link>
          </Button>
          <Button asChild>
            <Link href="/signup">Get started</Link>
          </Button>
        </div>
      </header>

      <section className="mx-auto flex max-w-4xl flex-1 flex-col items-center justify-center px-6 py-24 text-center">
        <h1 className="text-5xl font-bold tracking-tight sm:text-6xl">
          Your autonomous marketer.
        </h1>
        <p className="mt-6 max-w-2xl text-lg text-muted-foreground">
          Tell us about your business. We&apos;ll build your ideal customer profile, draft a
          marketing plan, find prospects on the web, and write personalized cold emails — all
          waiting for your one-click approval.
        </p>
        <div className="mt-10 flex gap-4">
          <Button asChild size="lg">
            <Link href="/signup">Start free</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/login">Sign in</Link>
          </Button>
        </div>

        <div className="mt-24 grid grid-cols-1 gap-6 text-left sm:grid-cols-2 lg:grid-cols-4">
          <Feature title="Onboarding + ICP" body="Describe your business; we build your ideal customer profile in minutes." />
          <Feature title="Marketing Plan" body="A 12-week channel plan with content pillars and KPIs." />
          <Feature title="Lead Discovery" body="The agent searches the web for matching prospects and scores fit." />
          <Feature title="Email Drafts" body="Personalized cold emails — you approve, we send via Resend." />
        </div>
      </section>

      <footer className="border-t px-6 py-6 text-center text-sm text-muted-foreground">
        AI Marketer — built with Next.js, Supabase, and Claude.
      </footer>
    </main>
  );
}

function Feature({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-lg border bg-card p-6">
      <h3 className="font-semibold">{title}</h3>
      <p className="mt-2 text-sm text-muted-foreground">{body}</p>
    </div>
  );
}
