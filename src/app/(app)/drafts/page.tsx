import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowDown, ArrowUpRight, History, Mail, MailCheck, Send } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth/require-user";
import { sendingEnabled } from "@/lib/env";
import { draftStatusTone, humanize } from "@/lib/ui/present";

export const metadata = { title: "Drafts" };

export default async function DraftsPage() {
  const { user, supabase } = await requireUser();
  const { data: businessRow } = await supabase
    .from("businesses")
    .select("id, autopilot_enabled, sending_paused, autopilot_daily_email_limit")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!businessRow) redirect("/onboarding");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const business = businessRow as any;

  const { data: drafts } = await supabase
    .from("email_drafts")
    .select(
      `
      id, subject, status, created_at, scheduled_at, hold_reason, auto_approved,
      lead:leads(id, company_name, contact_name, contact_email)
    `,
    )
    .eq("business_id", business.id)
    .order("created_at", { ascending: false });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const all = (drafts ?? []) as any[];
  const review = all.filter((d) => d.status === "pending_approval" || d.status === "held");
  const inProgress = all.filter((d) => d.status === "approved" || d.status === "sending");
  const history = all.filter(
    (d) => !["pending_approval", "held", "approved", "sending"].includes(d.status),
  );

  const sending = sendingEnabled();
  const enabled = sending && !!business.autopilot_enabled;
  const paused = enabled && !!business.sending_paused;

  const summary = [
    {
      href: "#review",
      label: "Needs review",
      count: review.length,
      icon: MailCheck,
      tone: "bg-warning/10 text-warning",
    },
    {
      href: "#queued",
      label: sending ? "Queued & sending" : "Approved",
      count: inProgress.length,
      icon: Send,
      tone: "bg-accent text-accent-foreground",
    },
    {
      href: "#history",
      label: "History",
      count: history.length,
      icon: History,
      tone: "bg-secondary text-muted-foreground",
    },
  ];

  return (
    <div className="space-y-6 lg:space-y-8">
      <PageHeader
        title="Drafts"
        description={
          <>
            {!sending
              ? "Email sending is off. Approve a draft when it is ready, then copy it and send it yourself."
              : enabled
              ? paused
                ? "Autopilot is paused. Queued emails wait until you resume in Settings."
                : "Autopilot is on. New drafts that pass the safety gate are sent by the worker. Held drafts need your review."
              : "Manual approval mode. Approve a draft to queue it; the send worker runs every minute."}
            {sending && " Any reply cancels every unsent draft for that lead."}
          </>
        }
        actions={
          <Badge variant="outline" className="bg-card px-3 py-1.5 text-xs">
            <Mail className="h-3.5 w-3.5" aria-hidden="true" />
            {all.length} {all.length === 1 ? "draft" : "drafts"}
          </Badge>
        }
      />

      {all.length === 0 ? (
        <EmptyState
          icon={<Mail className="h-5 w-5" />}
          title="No drafts yet"
          description="When the agent finds a good-fit lead, it writes a personal email draft that appears here for review."
          action={
            <Button asChild size="sm">
              <Link href="/dashboard">Go to dashboard</Link>
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            {summary.map((item) => {
              const Icon = item.icon;
              return (
                <a
                  key={item.href}
                  href={item.href}
                  className="group flex items-center gap-3.5 rounded-2xl border border-border/80 bg-card p-4 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-lift focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20"
                >
                  <span aria-hidden="true" className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${item.tone}`}>
                    <Icon className="h-[18px] w-[18px]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold text-muted-foreground">{item.label}</p>
                    <p className="font-display text-[24px] font-semibold leading-tight tracking-[-0.035em] text-ink">
                      {item.count}
                    </p>
                  </div>
                  <ArrowDown
                    aria-hidden="true"
                    className="h-4 w-4 text-muted-foreground/40 transition-colors group-hover:text-primary"
                  />
                </a>
              );
            })}
          </div>

          <div className="space-y-9">
            <Section id="review" title="Needs review" hint="Approve, edit, or reject these." drafts={review} />
            <Section id="queued" title={sending ? "Queued & sending" : "Approved"} hint={sending ? "Approved drafts in line for the send worker." : "Ready for you to send from your own mailbox."} drafts={inProgress} />
            <Section id="history" title="History" hint="Sent, cancelled, rejected, and failed drafts." drafts={history} />
          </div>
        </>
      )}
    </div>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function Section({ id, title, hint, drafts }: { id: string; title: string; hint: string; drafts: any[] }) {
  return (
    <section id={id} className="scroll-mt-24 space-y-3">
      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
        <h2 className="font-display text-[22px] font-semibold tracking-[-0.03em] text-ink">{title}</h2>
        <Badge variant="secondary">{drafts.length}</Badge>
        <span className="basis-full text-[13px] text-muted-foreground sm:basis-auto">{hint}</span>
      </div>

      {drafts.length === 0 && (
        <div className="rounded-2xl border border-dashed border-border bg-card/60 px-5 py-7 text-center text-sm text-muted-foreground">
          Nothing here right now.
        </div>
      )}

      <div className="space-y-2.5">
        {drafts.map((d) => {
          const noteTone =
            d.status === "held" || d.status === "failed"
              ? "text-destructive"
              : d.status === "cancelled"
                ? "text-muted-foreground"
                : "text-warning";
          return (
            <Link
              key={d.id as string}
              href={`/drafts/${d.id as string}`}
              className="group block rounded-2xl border border-border/80 bg-card p-4 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-lift focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20 sm:px-5"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex min-w-0 items-start gap-3.5">
                  <span className="mt-0.5 hidden h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground sm:grid">
                    <Mail className="h-[18px] w-[18px]" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-ink transition-colors group-hover:text-primary">
                      {d.subject}
                    </div>
                    <div className="mt-1 truncate text-xs text-muted-foreground">
                      to {d.lead?.contact_name ?? d.lead?.contact_email ?? "—"} ·{" "}
                      {d.lead?.company_name ?? "Unknown company"}
                      {d.auto_approved ? " · Autopilot" : ""}
                    </div>
                    {d.hold_reason && (
                      <div className={`mt-1.5 text-xs leading-5 ${noteTone}`}>
                        {d.status === "held"
                          ? "Held"
                          : d.status === "failed"
                            ? "Failed"
                            : d.status === "cancelled"
                              ? "Cancelled"
                              : "Note"}
                        : {d.hold_reason}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Badge variant={draftStatusTone(d.status)}>{humanize(d.status)}</Badge>
                  <ArrowUpRight
                    aria-hidden="true"
                    className="hidden h-4 w-4 text-muted-foreground/40 transition-colors group-hover:text-primary sm:block"
                  />
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
