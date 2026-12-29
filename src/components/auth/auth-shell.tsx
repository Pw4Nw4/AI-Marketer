import Link from "next/link";
import { ArrowLeft, Check, Inbox, PenLine, Search, ShieldCheck } from "lucide-react";
import { BrandMark } from "@/components/brand/brand-mark";

const flow = [
  {
    icon: Search,
    title: "Find matching companies",
    body: "The agent reads real company sites and scores each fit.",
  },
  {
    icon: PenLine,
    title: "Write a personal draft",
    body: "Short, specific email built from evidence, not templates.",
  },
  {
    icon: Inbox,
    title: "Stop when a reply lands",
    body: "Replies are sorted and every unsent follow-up is cancelled.",
  },
];

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-[1.02fr_0.98fr]">
      <aside className="relative hidden overflow-hidden bg-ink p-10 text-white lg:flex lg:flex-col lg:justify-between xl:p-14">
        <div className="dot-grid pointer-events-none absolute -left-10 top-24 h-56 w-56 text-white/10" />
        <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-primary/40 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-16 h-80 w-80 rounded-full bg-coral/25 blur-3xl" />

        <div className="relative">
          <BrandMark tone="dark" />
        </div>

        <div className="relative my-10 max-w-lg">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-white/75">
            <ShieldCheck className="h-3.5 w-3.5 text-coral" />
            Manual approval by default
          </span>
          <h2 className="mt-5 font-display text-[clamp(2.3rem,3.6vw,3.4rem)] font-semibold leading-[1.02] tracking-[-0.05em]">
            Good emails start with good research.
          </h2>
          <p className="mt-5 max-w-md text-[15px] leading-7 text-white/70">
            F09 Reach finds matching companies, writes personal notes from real evidence, and
            keeps every send inside your rules.
          </p>

          <div className="mt-9 space-y-3">
            {flow.map((item, index) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex items-start gap-3.5 rounded-2xl border border-white/10 bg-white/[0.055] p-4 backdrop-blur-sm"
                >
                  <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/10 text-coral">
                    <Icon className="h-[17px] w-[17px]" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white">
                      <span className="mr-2 text-xs font-bold text-white/60">0{index + 1}</span>
                      {item.title}
                    </p>
                    <p className="mt-1 text-[13px] leading-5 text-white/70">{item.body}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="relative flex items-center gap-2 text-xs text-white/65">
          <Check className="h-4 w-4 text-[#7DE3BE]" aria-hidden="true" />
          Opt-outs stay blocked. Daily limits always apply.
        </div>
      </aside>

      <div className="flex min-h-screen flex-col">
        <div className="flex items-center justify-between px-5 py-5 sm:px-8 lg:justify-end">
          <div className="lg:hidden">
            <BrandMark />
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg text-[13px] font-medium text-muted-foreground transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to home
          </Link>
        </div>

        <main className="flex flex-1 items-center justify-center px-5 pb-10 sm:px-8">
          <div className="w-full max-w-[430px]">{children}</div>
        </main>

        <p className="px-6 pb-6 text-center text-xs text-muted-foreground">
          F09 Reach. Find. Write. Send safely.
        </p>
      </div>
    </div>
  );
}
