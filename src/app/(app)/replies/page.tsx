import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowDown, ArrowUpRight, CalendarClock, Inbox, Settings2, ThumbsDown, ThumbsUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth/require-user";
import { sendingEnabled } from "@/lib/env";
import { formatUtc } from "@/lib/ui/present";

export const metadata = { title: "Replies" };

const SECTIONS = [
  {
    key: "interested",
    title: "Interested",
    hint: "Positive replies that want more information or a conversation.",
    variant: "success" as const,
    empty: "No interested replies yet.",
    icon: ThumbsUp,
    accent: "bg-success text-white",
    bar: "bg-success",
    anchor: "interested",
  },
  {
    key: "not_interested",
    title: "Not interested",
    hint: "Declines, opt-outs, wrong-person replies, and “not now” replies.",
    variant: "destructive" as const,
    empty: "No not-interested replies yet.",
    icon: ThumbsDown,
    accent: "bg-destructive text-white",
    bar: "bg-destructive",
    anchor: "not-interested",
  },
  {
    key: "out_of_office",
    title: "Out of office",
    hint: "Automatic replies, vacation, leave, and delayed-response notices.",
    variant: "warning" as const,
    empty: "No out-of-office replies yet.",
    icon: CalendarClock,
    accent: "bg-warning text-white",
    bar: "bg-warning",
    anchor: "out-of-office",
  },
] as const;

export default async function RepliesPage() {
  const { user, supabase } = await requireUser();
  const { data: business } = await supabase
    .from("businesses")
    .select("id")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!business) redirect("/onboarding");

  const responses = await Promise.all(
    SECTIONS.map((section) =>
      supabase
        .from("lead_replies")
        .select(
          "id, subject, snippet, body_text, category_source, needs_review, from_email, to_email, received_at, provider, opt_out, lead:leads(id, company_name, contact_name, contact_email, status, reply_category)",
          { count: "exact" },
        )
        .eq("business_id", business.id)
        .eq("category", section.key)
        .order("received_at", { ascending: false })
        .limit(50),
    ),
  );

  const total = responses.reduce((sum, res) => sum + (res.count ?? 0), 0);

  return (
    <div className="mx-auto max-w-5xl space-y-6 lg:space-y-8">
      <PageHeader
        title="Replies"
        description="Replies are sorted into three groups. Any reply stops every unsent draft for that lead, including queued follow-ups."
        actions={
          <Badge variant="outline" className="bg-card px-3 py-1.5 text-xs">
            <Inbox className="h-3.5 w-3.5" aria-hidden="true" />
            {total} {total === 1 ? "reply" : "replies"}
          </Badge>
        }
      />

      {total === 0 ? (
        <EmptyState
          icon={<Inbox className="h-5 w-5" />}
          title="No replies yet"
          description={
            sendingEnabled()
              ? "Set up Resend inbound, IMAP mailbox polling, or the signed reply webhook in Settings. Replies appear here as soon as they arrive."
              : "Email sending is off, so replies go to the mailbox you send from. They are not collected here."
          }
          action={
            sendingEnabled() && (<Button asChild size="sm">
              <Link href="/settings">
                <Settings2 className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
                Open reply settings
              </Link>
            </Button>)
          }
        />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            {SECTIONS.map((section, index) => {
              const Icon = section.icon;
              const count = responses[index]?.count ?? 0;
              return (
                <a
                  key={section.key}
                  href={`#${section.anchor}`}
                  className="group flex items-center gap-3.5 rounded-2xl border border-border/80 bg-card p-4 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-lift focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20"
                >
                  <span aria-hidden="true" className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${section.accent}`}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold text-muted-foreground">{section.title}</p>
                    <p className="font-display text-[28px] font-semibold leading-tight tracking-[-0.04em] text-ink">{count}</p>
                  </div>
                  <ArrowDown
                    aria-hidden="true"
                    className="h-4 w-4 text-muted-foreground/40 transition-colors group-hover:text-primary"
                  />
                </a>
              );
            })}
          </div>

          <div className="space-y-10">
            {SECTIONS.map((section, index) => {
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              const rows = (responses[index]?.data ?? []) as any[];
              const count = responses[index]?.count ?? rows.length;
              const Icon = section.icon;
              return (
                <section key={section.key} id={section.anchor} className="scroll-mt-24 space-y-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span aria-hidden="true" className={`grid h-9 w-9 place-items-center rounded-xl ${section.accent}`}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <h2 className="font-display text-[22px] font-semibold tracking-[-0.03em] text-ink">{section.title}</h2>
                    <Badge variant={section.variant}>{count}</Badge>
                    <span className="basis-full pl-0 text-[13px] text-muted-foreground sm:basis-auto sm:pl-1">{section.hint}</span>
                  </div>

                  {rows.length === 0 && (
                    <div className="rounded-2xl border border-dashed border-border bg-card/60 px-5 py-8 text-center text-sm text-muted-foreground">
                      {section.empty}
                    </div>
                  )}

                  <div className="space-y-3">
                    {rows.map((reply) => {
                      const lead = reply.lead as {
                        id?: string;
                        company_name?: string | null;
                        contact_name?: string | null;
                      } | null;
                      const title =
                        lead?.company_name ?? lead?.contact_name ?? (reply.from_email as string) ?? "Unknown";
                      const contactName = lead?.contact_name ?? null;
                      return (
                        <div
                          key={reply.id as string}
                          className="relative overflow-hidden rounded-2xl border border-border/80 bg-card p-5 pl-6 shadow-card transition-shadow hover:shadow-lift sm:p-6 sm:pl-7"
                        >
                          <span className={`absolute inset-y-0 left-0 w-1.5 ${section.bar}`} aria-hidden="true" />
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0">
                              {lead?.id ? (
                                <Link
                                  href={`/leads/${lead.id}`}
                                  className="inline-flex items-center gap-1 rounded-md font-display text-[17px] font-semibold tracking-[-0.02em] text-ink underline-offset-4 hover:text-primary hover:underline"
                                >
                                  {title}
                                  <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground/50" aria-hidden="true" />
                                </Link>
                              ) : (
                                <span className="font-display text-[17px] font-semibold tracking-[-0.02em] text-ink">
                                  {title}
                                </span>
                              )}
                              <div className="mt-1 text-xs leading-5 text-muted-foreground">
                                {contactName ? `${contactName} · ` : ""}
                                {reply.from_email as string}
                                {reply.to_email ? ` → ${reply.to_email as string}` : ""} ·{" "}
                                {formatUtc(reply.received_at as string)} · via {reply.provider as string}
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {reply.needs_review && <Badge variant="warning">Check category</Badge>}
                              {reply.opt_out && <Badge variant="destructive">Opted out</Badge>}
                            </div>
                          </div>

                          <div className="mt-4 rounded-2xl border border-border/70 bg-surface p-4">
                            <div className="text-sm font-semibold text-ink">{(reply.subject as string) || "(no subject)"}</div>
                            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">
                              {((reply.snippet as string | null) ||
                                (reply.body_text as string | null) ||
                                "(empty reply)") as string}
                            </p>
                          </div>

                          {reply.category_source === "fallback" && (
                            <div className="mt-3 rounded-xl border border-warning/20 bg-warning/[0.06] px-3.5 py-2.5 text-xs leading-5 text-warning">
                              No model was available to sort this ambiguous reply. Please check the group.
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
