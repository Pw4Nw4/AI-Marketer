import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import {
  ArrowUpRight,
  Building2,
  Globe,
  Mail,
  MessageSquare,
  Sparkles,
  UserRound,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth/require-user";
import {
  draftStatusTone,
  formatUtc,
  humanize,
  leadStatusTone,
  replyCategoryLabel,
  replyCategoryTone,
} from "@/lib/ui/present";

export const metadata = { title: "Lead" };

export default async function LeadDetail({ params }: { params: Promise<{ leadId: string }> }) {
  const { leadId } = await params;
  const { user, supabase } = await requireUser();

  const { data: business } = await supabase
    .from("businesses")
    .select("id")
    .eq("owner_id", user.id)
    .limit(1)
    .maybeSingle();
  if (!business) redirect("/onboarding");

  const { data: lead } = await supabase
    .from("leads")
    .select("*")
    .eq("id", leadId)
    .eq("business_id", business.id)
    .maybeSingle();
  if (!lead) notFound();

  const [{ data: drafts }, { data: replies }] = await Promise.all([
    supabase
      .from("email_drafts")
      .select("id, subject, status, created_at")
      .eq("lead_id", leadId)
      .order("created_at", { ascending: false }),
    supabase
      .from("lead_replies")
      .select("id, subject, snippet, body_text, category, category_source, needs_review, from_email, received_at, provider, opt_out")
      .eq("business_id", business.id)
      .eq("lead_id", leadId)
      .order("received_at", { ascending: false }),
  ]);

  const contactLine = [lead.contact_name as string, lead.contact_title as string].filter(Boolean).join(" · ");

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        backHref="/leads"
        backLabel="All leads"
        title={(lead.company_name as string) ?? "Lead"}
        description={contactLine || "Lead details, research, drafts, and replies."}
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="outline" className="bg-card px-3 py-1.5 text-xs">
              <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              Fit {lead.fit_score ?? "—"}
            </Badge>
            <Badge variant={leadStatusTone(lead.status as string)} className="px-3 py-1.5 text-xs">
              {humanize(lead.status as string)}
            </Badge>
            {lead.reply_category && (
              <Badge variant={replyCategoryTone(lead.reply_category as string)} className="px-3 py-1.5 text-xs">
                {replyCategoryLabel(lead.reply_category as string)}
              </Badge>
            )}
          </div>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-5">
          {lead.status === "replied" && (
            <Card>
              <CardContent>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent text-accent-foreground">
                      <MessageSquare className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <h2 className="font-display text-[19px] font-semibold tracking-[-0.025em] text-ink">Replies</h2>
                  </div>
                  <Badge variant="secondary">{replies?.length ?? 0}</Badge>
                </div>
                {lead.replied_at && (
                  <p className="mt-4 rounded-xl border border-success/20 bg-success/[0.06] px-3.5 py-2.5 text-xs leading-5 text-success">
                    First reply: {formatUtc(lead.replied_at as string)}. Unsent drafts for this lead
                    were cancelled automatically.
                  </p>
                )}
                {(!replies || replies.length === 0) && (
                  <p className="mt-4 text-sm text-muted-foreground">Marked as replied.</p>
                )}
                <div className="mt-4 space-y-3">
                  {(replies ?? []).map((reply) => (
                    <div key={reply.id as string} className="rounded-2xl border border-border/80 bg-surface p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-ink">{(reply.subject as string) || "(no subject)"}</div>
                          <div className="mt-1 text-xs text-muted-foreground">
                            {reply.from_email as string} · {formatUtc(reply.received_at as string)} · via{" "}
                            {reply.provider as string}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant={replyCategoryTone(reply.category as string)}>
                            {replyCategoryLabel(reply.category as string)}
                          </Badge>
                          {reply.needs_review && <Badge variant="warning">Check category</Badge>}
                          {reply.opt_out && <Badge variant="destructive">Opted out</Badge>}
                        </div>
                      </div>
                      <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">
                        {((reply.snippet as string | null) ||
                          (reply.body_text as string | null) ||
                          "(empty reply)") as string}
                      </p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent text-accent-foreground">
                    <Mail className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <h2 className="font-display text-[19px] font-semibold tracking-[-0.025em] text-ink">Drafts</h2>
                </div>
                <Badge variant="secondary">{drafts?.length ?? 0}</Badge>
              </div>
              {(!drafts || drafts.length === 0) && <p className="mt-4 text-sm text-muted-foreground">No drafts yet.</p>}
              <div className="mt-4 space-y-2">
                {drafts?.map((d) => (
                  <Link
                    key={d.id as string}
                    href={`/drafts/${d.id as string}`}
                    className="group flex items-center justify-between gap-3 rounded-2xl border border-border/80 bg-white px-4 py-3.5 transition-all hover:border-primary/25 hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground group-hover:text-primary">
                        {(d.subject as string) ?? "(no subject)"}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">{formatUtc(d.created_at as string)}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge variant={draftStatusTone(d.status as string)}>{humanize(d.status as string)}</Badge>
                      <ArrowUpRight
                        className="h-4 w-4 text-muted-foreground/40 transition-colors group-hover:text-primary"
                        aria-hidden="true"
                      />
                    </div>
                  </Link>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <CardContent>
              <h2 className="font-display text-[17px] font-semibold tracking-[-0.02em] text-ink">Contact and source</h2>
              <div className="mt-4 space-y-3 text-sm">
                <div className="flex items-start gap-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-secondary text-foreground/65">
                    <UserRound className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-muted-foreground">Contact</p>
                    <p className="mt-0.5 font-medium text-foreground">{(lead.contact_name as string) ?? "—"}</p>
                    {lead.contact_title && <p className="text-xs text-muted-foreground">{lead.contact_title as string}</p>}
                  </div>
                </div>
                {lead.contact_email && (
                  <div className="flex items-start gap-3">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-secondary text-foreground/65">
                      <Mail className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-muted-foreground">Email</p>
                      <a
                        href={`mailto:${lead.contact_email as string}`}
                        className="mt-0.5 block break-all font-medium text-primary underline-offset-4 hover:underline"
                      >
                        {lead.contact_email as string}
                      </a>
                    </div>
                  </div>
                )}
                {lead.source_url && (
                  <div className="flex items-start gap-3">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-secondary text-foreground/65">
                      <Globe className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-muted-foreground">Website</p>
                      <a
                        href={lead.source_url as string}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-0.5 inline-flex items-start gap-1 break-all font-medium text-primary underline-offset-4 hover:underline"
                      >
                        {lead.source_url as string}
                        <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                )}
              </div>

              {lead.fit_reasoning && (
                <div className="mt-5 rounded-2xl border border-primary/15 bg-accent/60 p-4">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-accent-foreground">
                    <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Why this lead fits
                  </div>
                  <p className="mt-1.5 text-[13px] leading-6 text-foreground/80">{lead.fit_reasoning as string}</p>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent>
              <h2 className="font-display text-[17px] font-semibold tracking-[-0.02em] text-ink">Research evidence</h2>
              <p className="mt-1.5 text-[13px] leading-6 text-muted-foreground">
                The facts the agent saved from the company site when it scored this lead.
              </p>
              <details className="group mt-4">
                <summary className="flex cursor-pointer list-none items-center justify-between rounded-xl border border-border/80 bg-secondary/50 px-3.5 py-2.5 text-xs font-semibold text-foreground/75 transition-colors hover:bg-secondary [&::-webkit-details-marker]:hidden">
                  View evidence data
                  <span aria-hidden="true" className="text-muted-foreground transition-transform group-open:rotate-180">
                    ▾
                  </span>
                </summary>
                <pre className="code-block mt-3 max-h-72 overflow-auto">
                  {JSON.stringify(lead.evidence ?? {}, null, 2)}
                </pre>
              </details>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
