import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  Ban,
  Check,
  CheckCircle2,
  Gauge,
  Inbox,
  Mail,
  PenLine,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { BrandMark } from "@/components/brand/brand-mark";
import { Button } from "@/components/ui/button";

const steps = [
  {
    n: "01",
    icon: Search,
    title: "Know your buyer",
    body: "Describe your business. F09 Reach shapes your ideal customer profile and a 12-week marketing plan.",
  },
  {
    n: "02",
    icon: Inbox,
    title: "Find the right companies",
    body: "The agent searches the web, reads company sites, saves matching companies, and scores each fit.",
  },
  {
    n: "03",
    icon: PenLine,
    title: "Write personal email",
    body: "Every draft uses real evidence from the company site. Short, specific, and made to earn a reply.",
  },
  {
    n: "04",
    icon: Send,
    title: "Send with guardrails",
    body: "Approve each draft, or turn on Autopilot to send inside your daily limit and safety checks.",
  },
];

const safety = [
  {
    icon: UserCheck,
    title: "You hold the keys",
    body: "Manual approval is the default. Autopilot only starts after every readiness check passes.",
  },
  {
    icon: Gauge,
    title: "A daily ceiling",
    body: "Set a minimum fit score and a 24-hour email limit. New mailboxes can start slow.",
  },
  {
    icon: Ban,
    title: "Opt-outs stay blocked",
    body: "Unsubscribe links, suppression rules, and required mailing addresses run on every send.",
  },
  {
    icon: ShieldCheck,
    title: "Every reply hits pause",
    body: "One reply stops all unsent drafts for that lead, including queued follow-ups.",
  },
];

const providers = [
  {
    name: "Resend",
    tag: "API sender + inbound",
    body: "Send through Resend and receive replies from your verified domain with inbound webhooks.",
  },
  {
    name: "useSend",
    tag: "Cloud or self-hosted",
    body: "Connect a useSend account or your own server, plus webhooks for delivery events.",
  },
  {
    name: "SMTP",
    tag: "Any mailbox",
    body: "Use Gmail, Microsoft 365, or any SMTP server. Turn on IMAP polling to catch replies.",
  },
];

export default function Landing() {
  return (
    <div className="min-h-screen overflow-x-hidden bg-background text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-xl focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-ink focus:shadow-lift"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/85 backdrop-blur-xl">
        <div className="mx-auto flex h-[72px] max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
          <BrandMark />
          <nav aria-label="Primary" className="hidden items-center gap-7 text-sm font-medium text-muted-foreground md:flex">
            <a href="#how" className="transition-colors hover:text-ink">
              How it works
            </a>
            <a href="#safety" className="transition-colors hover:text-ink">
              Safety
            </a>
            <a href="#providers" className="transition-colors hover:text-ink">
              Providers
            </a>
          </nav>
          <div className="flex items-center gap-1.5 sm:gap-2.5">
            <Button asChild variant="ghost" size="sm" className="px-2.5 sm:px-3">
              <Link href="/login">Sign in</Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/signup">Start free</Link>
            </Button>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="focus:outline-none">
        {/* Hero */}
        <section className="relative">
          <div className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-[620px] bg-[radial-gradient(45rem_28rem_at_82%_10%,rgba(43,75,242,0.14),transparent_65%),radial-gradient(30rem_22rem_at_8%_35%,rgba(255,107,74,0.10),transparent_70%)]" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-5 pb-20 pt-12 sm:px-8 sm:pt-16 lg:grid-cols-[1.04fr_0.96fr] lg:gap-12 lg:pb-28 lg:pt-20">
            <div className="animate-rise">
              <div className="inline-flex items-center gap-2 rounded-full border border-ink/10 bg-white/80 py-1.5 pl-2 pr-3.5 text-[13px] font-medium text-ink/75 shadow-sm backdrop-blur">
                <span className="grid h-5 w-5 place-items-center rounded-full bg-coral/15">
                  <span aria-hidden="true" className="animate-pulse-dot h-2 w-2 rounded-full bg-success" />
                </span>
                Your outbound desk, staffed by AI
              </div>
              <h1 className="mt-6 font-display text-[clamp(2.7rem,7.2vw,5rem)] font-semibold leading-[0.97] tracking-[-0.055em] text-ink">
                Outbound that sounds like you.
                <span className="relative mt-2 block w-fit text-primary">
                  Guardrails that never sleep.
                  <svg
                    viewBox="0 0 420 14"
                    className="absolute -bottom-2 left-0 h-3 w-[72%] text-coral"
                    fill="none"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <path d="M3 10.5C98 3.5 252 2.5 417 8" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
                  </svg>
                </span>
              </h1>
              <p className="mt-7 max-w-xl text-[17px] leading-7 text-muted-foreground">
                F09 Reach finds matching companies, writes personal emails from real research, and
                sends them inside safety checks you control. One reply stops every follow-up.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Button asChild size="lg">
                  <Link href="/signup">
                    Start free
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Link>
                </Button>
                <Button asChild size="lg" variant="outline">
                  <a href="#how">
                    See how it works
                    <ArrowDown className="ml-2 h-4 w-4" />
                  </a>
                </Button>
              </div>
              <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-4 w-4 text-success" />
                  Manual approval by default
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-4 w-4 text-success" />
                  Turn on Autopilot when ready
                </span>
              </div>
            </div>

            {/* Product preview */}
            <div className="relative mx-auto w-full max-w-[560px] px-1 pb-4 pt-4 sm:px-0 sm:pb-10 sm:pt-8 lg:max-w-none">
              <div className="pointer-events-none absolute -inset-6 -z-10 rounded-[44px] bg-[linear-gradient(140deg,rgba(43,75,242,0.22),rgba(255,107,74,0.14))] blur-2xl" />
              <div className="dot-grid pointer-events-none absolute -left-6 top-4 -z-10 h-32 w-32 text-primary/35" />
              <div className="dot-grid pointer-events-none absolute -bottom-2 right-0 -z-10 h-28 w-28 text-coral/40" />

              <div className="animate-rise animation-delay-200 relative rounded-[28px] border border-white/80 bg-white p-4 shadow-float sm:p-6 lg:rotate-[1.4deg]">
                <div className="flex items-center gap-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
                    <Sparkles className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="font-display text-[17px] font-semibold tracking-[-0.02em] text-ink">Today&apos;s dispatch</p>
                    <p className="text-xs text-muted-foreground">3 drafts ready for review</p>
                  </div>
                </div>

                <div className="mt-5 flex items-center gap-3 rounded-2xl border border-border/80 bg-surface p-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-coral-soft font-display text-[13px] font-bold text-coral-ink">
                    HL
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">Halden Labs</p>
                    <p className="truncate text-xs text-muted-foreground">Maya Chen, Head of Ops</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-accent px-2.5 py-1 text-[11px] font-bold text-accent-foreground">
                    Fit 92
                  </span>
                </div>

                <div className="mt-3 rounded-2xl border border-border/70 bg-white p-4 shadow-[0_1px_2px_rgba(19,26,47,0.04)]">
                  <p className="text-[11px] font-semibold text-muted-foreground">Subject</p>
                  <p className="mt-0.5 text-sm font-semibold text-ink">Quick idea for Halden&apos;s onboarding</p>
                  <div className="mt-3 space-y-1.5" aria-hidden="true">
                    <div className="h-2 w-[94%] rounded-full bg-secondary" />
                    <div className="h-2 w-[88%] rounded-full bg-secondary" />
                    <div className="h-2 w-[76%] rounded-full bg-secondary" />
                    <div className="h-2 w-[42%] rounded-full bg-secondary" />
                  </div>
                  <div className="mt-3.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                    Written from haldenlabs.com
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  {["Opt-out link", "Mailing address", "Inside daily limit"].map((item) => (
                    <span
                      key={item}
                      className="inline-flex items-center gap-1 rounded-full border border-border/80 bg-white px-2.5 py-1 text-[11px] font-medium text-foreground/75"
                    >
                      <Check className="h-3 w-3 text-success" />
                      {item}
                    </span>
                  ))}
                </div>

                <div className="mt-5 flex items-center justify-between gap-3 border-t border-dashed border-border pt-4">
                  <span className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground">
                    <span className="grid h-7 w-7 place-items-center rounded-lg bg-secondary">
                      <Mail className="h-3.5 w-3.5" />
                    </span>
                    Ready when you are
                  </span>
                  <span className="rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-white shadow-[0_8px_18px_-10px_hsl(230_88%_56%/0.9)]">
                    Approve &amp; queue
                  </span>
                </div>
              </div>

              <div className="animate-rise animation-delay-300 relative z-10 ml-auto mt-4 w-[248px] max-w-full sm:absolute sm:-right-5 sm:-top-1 sm:mt-0">
                <div className="animate-soft-float w-full rounded-2xl border border-white/80 bg-white p-3.5 shadow-lift [--tilt:2deg]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-success">
                      <span className="h-1.5 w-1.5 rounded-full bg-success" />
                      New reply
                    </span>
                    <span className="rounded-full bg-success/10 px-2 py-0.5 text-[10px] font-bold text-success">
                      Interested
                    </span>
                  </div>
                  <p className="mt-2 text-xs font-semibold text-ink">Re: Quick idea for Halden&apos;s onboarding</p>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    &ldquo;Tuesday at 10 works. Can you send a short overview first?&rdquo;
                  </p>
                </div>
              </div>

              <div className="animate-rise animation-delay-400 relative z-10 mt-3 w-fit max-w-full sm:absolute sm:-bottom-1 sm:-left-6 sm:mt-0">
                <div className="animate-soft-float flex items-center gap-3 rounded-2xl border border-white/80 bg-ink px-4 py-3 text-white shadow-float [--tilt:-1.5deg] [animation-delay:1.2s]">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-coral/20 text-coral">
                    <ShieldCheck className="h-[18px] w-[18px]" />
                  </span>
                  <div>
                    <p className="text-xs font-semibold">Follow-ups stopped</p>
                    <p className="text-[11px] text-white/70">2 queued drafts cancelled on reply</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="relative border-y border-border/70 bg-white py-20 sm:py-24">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="max-w-2xl">
              <p className="text-sm font-semibold text-primary">How it works</p>
              <h2 className="mt-3 font-display text-[clamp(2rem,4.4vw,3.1rem)] font-semibold leading-[1.02] tracking-[-0.045em] text-ink">
                From blank page to booked reply.
              </h2>
              <p className="mt-4 text-[16px] leading-7 text-muted-foreground">
                Four steps, one shared memory. Research, copy, and sending stay in sync.
              </p>
            </div>

            <div className="mt-12 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
              {steps.map((step) => {
                const Icon = step.icon;
                return (
                  <div key={step.n} className="border-t border-border pt-5">
                    <div className="flex items-center justify-between">
                      <span className="font-display text-[13px] font-bold tracking-[0.04em] text-primary">{step.n}</span>
                      <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent text-accent-foreground">
                        <Icon className="h-[18px] w-[18px]" />
                      </span>
                    </div>
                    <h3 className="mt-4 font-display text-[19px] font-semibold tracking-[-0.025em] text-ink">{step.title}</h3>
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">{step.body}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Safety */}
        <section id="safety" className="py-20 sm:py-24">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="relative overflow-hidden rounded-[32px] bg-ink px-6 py-10 text-white shadow-float sm:px-10 sm:py-14 lg:px-14">
              <div className="dot-grid pointer-events-none absolute -right-10 top-0 h-64 w-64 text-white/10" />
              <div className="pointer-events-none absolute -left-24 bottom-0 h-80 w-80 rounded-full bg-primary/30 blur-3xl" />
              <div className="pointer-events-none absolute -right-16 top-10 h-56 w-56 rounded-full bg-coral/20 blur-3xl" />

              <div className="relative grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-14">
                <div>
                  <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-white/75">
                    <ShieldCheck className="h-3.5 w-3.5 text-coral" />
                    Safety first
                  </span>
                  <h2 className="mt-5 font-display text-[clamp(2rem,4.2vw,3rem)] font-semibold leading-[1.03] tracking-[-0.045em]">
                    Autopilot with a handbrake.
                  </h2>
                  <p className="mt-4 max-w-md text-[15px] leading-7 text-white/70">
                    Automation should not mean guesswork. Every draft passes a pre-send gate, and
                    every reply is sorted so you always know who to talk to next.
                  </p>
                  <div className="mt-7 rounded-2xl border border-white/10 bg-white/[0.05] p-4">
                    <p className="text-xs font-semibold text-white/80">Replies land in three groups</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <span className="rounded-full bg-[#123D33] px-3 py-1.5 text-xs font-semibold text-[#7DE3BE]">
                        Interested
                      </span>
                      <span className="rounded-full bg-[#3D1B21] px-3 py-1.5 text-xs font-semibold text-[#FF9CA3]">
                        Not interested
                      </span>
                      <span className="rounded-full bg-[#3B2D12] px-3 py-1.5 text-xs font-semibold text-[#FFD28A]">
                        Out of office
                      </span>
                    </div>
                    <p className="mt-3 text-xs leading-5 text-white/70">
                      Each reply stops all unsent drafts for that lead. Opt-out language also adds
                      the contact to your suppression list.
                    </p>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  {safety.map((item) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.title}
                        className="rounded-2xl border border-white/10 bg-white/[0.055] p-5 backdrop-blur-sm transition-colors hover:bg-white/[0.08]"
                      >
                        <span className="grid h-10 w-10 place-items-center rounded-xl bg-white/10 text-coral">
                          <Icon className="h-[19px] w-[19px]" />
                        </span>
                        <h3 className="mt-4 font-display text-[17px] font-semibold tracking-[-0.02em] text-white">
                          {item.title}
                        </h3>
                        <p className="mt-1.5 text-[13px] leading-6 text-white/70">{item.body}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Providers */}
        <section id="providers" className="pb-20 sm:pb-24">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div className="max-w-xl">
                <p className="text-sm font-semibold text-primary">Sending providers</p>
                <h2 className="mt-3 font-display text-[clamp(2rem,4.4vw,3rem)] font-semibold leading-[1.03] tracking-[-0.045em] text-ink">
                  Bring your own mailbox.
                </h2>
              </div>
              <p className="max-w-sm text-sm leading-6 text-muted-foreground">
                Pick a provider per business in Settings. Reply detection works with Resend
                inbound, IMAP polling, or a signed webhook.
              </p>
            </div>

            <div className="mt-10 grid gap-4 md:grid-cols-3">
              {providers.map((provider, index) => (
                <div
                  key={provider.name}
                  className={`flex flex-col rounded-3xl border p-6 ${
                    index === 0
                      ? "border-primary/20 bg-accent/70"
                      : "border-border/80 bg-white shadow-card"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="font-display text-2xl font-semibold tracking-[-0.035em] text-ink">{provider.name}</h3>
                    <span className="rounded-full border border-border/70 bg-white px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
                      {provider.tag}
                    </span>
                  </div>
                  <p className="mt-4 text-sm leading-6 text-muted-foreground">{provider.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="pb-16 sm:pb-20">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="relative overflow-hidden rounded-[32px] bg-primary px-6 py-12 text-center text-white shadow-[0_30px_60px_-30px_hsl(230_88%_56%/0.8)] sm:px-10 sm:py-16">
              <div className="dot-grid pointer-events-none absolute inset-0 text-white/15" />
              <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-coral/40 blur-3xl" />
              <div className="relative mx-auto max-w-2xl">
                <h2 className="font-display text-[clamp(2rem,4.6vw,3.25rem)] font-semibold leading-[1.02] tracking-[-0.045em]">
                  Ready to meet your next customers?
                </h2>
                <p className="mx-auto mt-4 max-w-lg text-[15px] leading-7 text-white/75">
                  Set up your workspace in a few minutes. Approve every draft until you trust
                  Autopilot.
                </p>
                <div className="mt-8 flex flex-wrap justify-center gap-3">
                  <Button asChild size="lg" className="bg-white text-primary shadow-lg hover:bg-white/90">
                    <Link href="/signup">
                      Start free
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </Link>
                  </Button>
                  <Button
                    asChild
                    size="lg"
                    variant="ghost"
                    className="border border-white/25 text-white hover:bg-white/10 hover:text-white"
                  >
                    <Link href="/login">Sign in</Link>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border/70 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-7 text-sm text-muted-foreground sm:flex-row sm:px-8">
          <BrandMark />
          <p className="text-center text-[13px]">Find. Write. Send safely. Built with Next.js, Supabase, and Claude.</p>
          <div className="flex items-center gap-5 text-[13px] font-medium">
            <Link href="/login" className="transition-colors hover:text-ink">
              Sign in
            </Link>
            <Link href="/signup" className="transition-colors hover:text-ink">
              Start free
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
