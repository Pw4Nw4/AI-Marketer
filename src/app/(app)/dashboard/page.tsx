import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowUpRight,
  History,
  Inbox,
  Mail,
  MailCheck,
  Send,
  Settings2,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth/require-user";
import { StartAgentButton } from "@/components/runs/start-agent-button";
import { getAutopilotReadiness } from "@/lib/autopilot";
import { sendingEnabled } from "@/lib/env";
import { humanize, runStatusTone } from "@/lib/ui/present";

export const metadata = { title: "Dashboard" };

const COUNTED_SEND_STATUSES = ["sent", "delivered", "opened", "clicked", "bounced", "complained"];

export default async function Dashboard() {
  const { user, supabase } = await requireUser();

  const { data: businessRow } = await supabase
    .from("businesses")
    .select(
      "id, name, autopilot_enabled, sending_paused, autopilot_last_run_at, autopilot_daily_email_limit, autopilot_min_fit_score, mailing_address, sender_name, sender_email, email_provider, smtp_host, smtp_port, smtp_security, smtp_username",
    )
    .eq("owner_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (!businessRow) redirect("/onboarding");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const business = businessRow as any;
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const [
    { count: leadCount },
    { count: reviewCount },
    { count: runCount },
    { data: latestRun },
    { count: sentCount },
    { count: replyCount },
    readiness,
  ] = await Promise.all([
    supabase.from("leads").select("*", { count: "exact", head: true }).eq("business_id", business.id),
    supabase
      .from("email_drafts")
      .select("*", { count: "exact", head: true })
      .eq("business_id", business.id)
      .in("status", ["pending_approval", "held"]),
    supabase
      .from("agent_runs")
      .select("*", { count: "exact", head: true })
      .eq("business_id", business.id),
    supabase
      .from("agent_runs")
      .select("id, status, started_at, ended_at, step_count, cost_usd")
      .eq("business_id", business.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("email_sends")
      .select("*", { count: "exact", head: true })
      .eq("business_id", business.id)
      .in("status", COUNTED_SEND_STATUSES)
      .gte("sent_at", since),
    supabase
      .from("lead_replies")
      .select("*", { count: "exact", head: true })
      .eq("business_id", business.id),
    getAutopilotReadiness(supabase, business),
  ]);

  const sending = sendingEnabled();
  const enabled = sending && !!business.autopilot_enabled;
  const paused = enabled && !!business.sending_paused;
  const active = enabled && !paused;
  const dailyLimit = Number(business.autopilot_daily_email_limit ?? 20);
  const minFit = Number(business.autopilot_min_fit_score ?? 70);

  return (
    <div className="space-y-6 lg:space-y-8">
      <PageHeader
        title={business.name}
        description="See what the agent found, what needs a decision, and who replied."
        actions={<StartAgentButton businessId={business.id as string} />}
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <StatCard label="Leads" value={leadCount ?? 0} href="/leads" icon={Users} tone="blue" />
        <StatCard label="Replies" value={replyCount ?? 0} href="/replies" icon={Inbox} tone="coral" />
        <StatCard label="Needs review" value={reviewCount ?? 0} href="/drafts" icon={MailCheck} tone="amber" />
        <StatCard label="Sent (24h)" value={sentCount ?? 0} href="/drafts" icon={Send} tone="green" />
        <StatCard
          label="Agent runs"
          value={runCount ?? 0}
          href="/runs"
          icon={History}
          tone="violet"
          className="col-span-2 sm:col-span-1"
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.45fr_1fr]">
        <Card className="relative overflow-hidden">
          <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-primary/[0.07] blur-2xl" />
          <CardContent className="relative p-5 sm:p-7">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-3.5">
                <span
                  className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${
                    active ? "bg-success/10 text-success" : paused ? "bg-warning/10 text-warning" : "bg-accent text-accent-foreground"
                  }`}
                >
                  <ShieldCheck className="h-[21px] w-[21px]" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-display text-[22px] font-semibold tracking-[-0.03em] text-ink">{sending ? "Autopilot" : "Outreach"}</h2>
                  <p className="mt-1 max-w-xl text-sm leading-6 text-muted-foreground">
                    {!sending
                      ? "Email sending is off. F09 Reach finds leads and writes drafts; you review them and send them yourself."
                      : active
                      ? "F09 Reach starts one prospecting run per day, writes personal emails, and sends drafts that pass the safety gate."
                      : paused
                        ? "Autopilot is paused. No new prospecting runs start and queued emails wait."
                        : "Manual approval mode. Every draft waits for your approval before it can be sent."}
                  </p>
                </div>
              </div>
              <Badge variant={active ? "success" : paused ? "warning" : "secondary"} className="w-fit shrink-0">
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${
                    active ? "bg-success" : paused ? "bg-warning" : "bg-muted-foreground/60"
                  }`}
                />
                {!sending ? "Drafts only" : active ? "Autopilot on" : paused ? "Paused" : "Manual approval"}
              </Badge>
            </div>

            {active && (
              <div className="mt-6 grid gap-3 sm:grid-cols-3">
                <Metric label="Daily limit" value={`${dailyLimit} emails`} hint="Per 24 hours" />
                <Metric label="Minimum fit score" value={String(minFit)} hint="Out of 100" />
                <Metric
                  label="Last automatic run"
                  value={
                    business.autopilot_last_run_at
                      ? new Date(business.autopilot_last_run_at as string).toLocaleDateString()
                      : "Starts within 5 min"
                  }
                  hint={
                    business.autopilot_last_run_at
                      ? new Date(business.autopilot_last_run_at as string).toLocaleTimeString()
                      : "First run pending"
                  }
                />
              </div>
            )}

            {sending && !readiness.ready && (
              <div className="mt-6 rounded-2xl border border-warning/20 bg-warning/[0.06] px-4 py-3.5 text-sm leading-6 text-warning">
                <span className="font-semibold">Setup still needed:</span> {readiness.missing.join("; ")}.
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-dashed border-border pt-5">
              <Button asChild size="sm">
                <Link href="/settings">
                  <Settings2 className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
                  {sending ? "Sending settings" : "Settings"}
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href="/drafts">
                  <Mail className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
                  Open drafts
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>

        {latestRun ? (
          <Card>
            <CardContent className="flex h-full flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-display text-[17px] font-semibold tracking-[-0.02em] text-ink">Latest agent run</h2>
                  <Badge variant={runStatusTone(latestRun.status as string)}>{humanize(latestRun.status as string)}</Badge>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <Metric label="Steps" value={String(latestRun.step_count ?? 0)} />
                  <Metric label="Cost" value={`$${Number(latestRun.cost_usd ?? 0).toFixed(4)}`} />
                </div>
              </div>
              <Button asChild variant="outline" size="sm" className="w-fit">
                <Link href={`/runs/${latestRun.id as string}`}>
                  View run
                  <ArrowUpRight className="ml-1.5 h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="flex h-full flex-col justify-center gap-2">
              <h2 className="font-display text-[17px] font-semibold tracking-[-0.02em] text-ink">No agent runs yet</h2>
              <p className="text-sm leading-6 text-muted-foreground">
                Use Run agent to start the first prospecting run. Each step and cost shows here.
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

const TONES = {
  blue: "bg-accent text-accent-foreground",
  coral: "bg-coral-soft text-coral-ink",
  amber: "bg-warning/10 text-warning",
  green: "bg-success/10 text-success",
  violet: "bg-iris-soft text-iris",
} as const;

function StatCard({
  label,
  value,
  href,
  icon: Icon,
  tone,
  className,
}: {
  label: string;
  value: number;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: keyof typeof TONES;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={`group rounded-2xl border border-border/80 bg-card p-4 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-lift focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20 sm:p-5 ${className ?? ""}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span aria-hidden="true" className={`grid h-9 w-9 place-items-center rounded-xl ${TONES[tone]}`}>
          <Icon className="h-[17px] w-[17px]" />
        </span>
        <ArrowUpRight
          aria-hidden="true"
          className="h-4 w-4 text-muted-foreground/40 transition-all duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary"
        />
      </div>
      <div className="mt-4 font-display text-[34px] font-semibold leading-none tracking-[-0.04em] text-ink">{value}</div>
      <div className="mt-2 text-[13px] font-semibold text-foreground/80">{label}</div>
    </Link>
  );
}

function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl border border-border/70 bg-surface px-4 py-3.5">
      <p className="text-[11px] font-semibold text-muted-foreground">{label}</p>
      <p className="mt-1.5 font-display text-[17px] font-semibold leading-tight tracking-[-0.02em] text-ink">{value}</p>
      {hint && <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}
