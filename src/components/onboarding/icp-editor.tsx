"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  HeartPulse,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Target,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

type Icp = Record<string, any> | null;

export function IcpEditor({ businessId, initialIcp }: { businessId: string; initialIcp: Icp }) {
  const router = useRouter();
  const [icp, setIcp] = useState<Icp>(initialIcp);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function generate() {
    setLoading(true);
    setError(null);
    const res = await fetch("/api/icp/generate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ business_id: businessId }),
    });
    const json = await res.json();
    setLoading(false);
    if (!res.ok) {
      setError(json.error ?? "Generation failed");
      return;
    }
    setIcp(json.icp);
  }

  function continueToPlan() {
    router.push("/onboarding/plan");
  }

  if (!icp) {
    return (
      <Card className="overflow-hidden">
        <div className="pointer-events-none h-2 bg-[linear-gradient(90deg,hsl(var(--primary)),#FF6B4A)]" />
        <CardContent className="flex flex-col items-center gap-4 px-6 py-14 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-accent text-accent-foreground">
            <Sparkles className="h-7 w-7" />
          </span>
          <div>
            <h2 className="font-display text-[24px] font-semibold tracking-[-0.03em] text-ink">
              Build your ideal customer profile
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">
              Click below and Claude will analyze your business and produce a high-fidelity Ideal
              Customer Profile in about 10 seconds.
            </p>
          </div>
          <Button onClick={generate} disabled={loading} size="lg">
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
            {loading ? "Thinking…" : "Generate ICP with Claude"}
          </Button>
          {error && (
            <p role="alert" className="flex items-start gap-2 text-sm text-destructive">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              {error}
            </p>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-5 py-5 sm:px-6">
          <div className="flex items-center gap-3.5">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-coral-soft text-coral-ink">
              <UserRound className="h-[21px] w-[21px]" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[11px] font-semibold text-muted-foreground">Primary persona</p>
              <h2 className="font-display text-[22px] font-semibold tracking-[-0.03em] text-ink">
                {icp.persona_name ?? "Your buyer persona"}
              </h2>
            </div>
          </div>
          <Badge variant="success">Active profile</Badge>
        </div>

        <CardContent className="space-y-6 p-5 sm:p-6">
          {icp.persona_summary && (
            <p className="rounded-2xl border border-primary/15 bg-accent/50 p-4 text-sm leading-6 text-foreground/80">
              {icp.persona_summary}
            </p>
          )}

          <div className="grid gap-5 md:grid-cols-2">
            <IcpSection icon={Building2} title="Firmographics" data={icp.firmographics} />
            <IcpSection icon={HeartPulse} title="Psychographics" data={icp.psychographics} />
          </div>

          <IcpSection icon={AlertCircle} title="Disqualifiers" data={icp.disqualifiers} />

          <div className="grid gap-5 md:grid-cols-2">
            {Array.isArray(icp.search_keywords) && icp.search_keywords.length > 0 && (
              <div>
                <SectionTitle icon={Search} title="Search keywords" />
                <div className="mt-2.5">
                  <Tags items={icp.search_keywords as string[]} />
                </div>
              </div>
            )}
            {Array.isArray(icp.target_titles) && icp.target_titles.length > 0 && (
              <div>
                <SectionTitle icon={Target} title="Target titles" />
                <div className="mt-2.5">
                  <Tags items={icp.target_titles as string[]} />
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Button variant="outline" onClick={generate} disabled={loading}>
          {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
          {loading ? "Regenerating…" : "Regenerate"}
        </Button>
        <Button onClick={continueToPlan} disabled={loading} size="lg">
          Continue to plan
          <ArrowRight className="ml-2 h-4 w-4" />
        </Button>
      </div>
      {error && (
        <p role="alert" className="flex items-start gap-2 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}

function SectionTitle({ icon: Icon, title }: { icon: React.ComponentType<{ className?: string }>; title: string }) {
  return (
    <div className="flex items-center gap-2 text-[13px] font-semibold text-ink">
      <Icon className="h-4 w-4 text-primary" />
      {title}
    </div>
  );
}

function IcpSection({
  icon,
  title,
  data,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  data: unknown;
}) {
  if (!data || (typeof data === "object" && Object.keys(data as object).length === 0)) return null;
  return (
    <div>
      <SectionTitle icon={icon} title={title} />
      <div className="mt-2.5 rounded-2xl border border-border/70 bg-surface p-4">
        <PrettyData data={data} />
      </div>
    </div>
  );
}

function Tags({ items }: { items: string[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((item, index) => (
        <span
          key={`${item}-${index}`}
          className="rounded-full border border-border/80 bg-white px-2.5 py-1 text-xs font-medium text-foreground/75"
        >
          {item}
        </span>
      ))}
    </div>
  );
}

function PrettyData({ data, depth = 0 }: { data: unknown; depth?: number }) {
  if (data == null || data === "") return <span className="text-muted-foreground">—</span>;

  if (Array.isArray(data)) {
    if (data.length === 0) return <span className="text-muted-foreground">—</span>;
    if (data.every((item) => typeof item !== "object" || item === null)) {
      return <Tags items={data.map((item) => String(item))} />;
    }
    return (
      <div className="space-y-3">
        {data.map((item, i) => (
          <div key={i} className={depth > 0 ? "border-l-2 border-border pl-3" : ""}>
            <PrettyData data={item} depth={depth + 1} />
          </div>
        ))}
      </div>
    );
  }

  if (typeof data === "object") {
    return (
      <dl className="space-y-2.5">
        {Object.entries(data as Record<string, unknown>).map(([key, value]) => (
          <div key={key} className="grid gap-0.5 sm:grid-cols-[130px_1fr] sm:gap-3">
            <dt className="text-xs font-semibold capitalize text-muted-foreground">
              {key.replace(/_/g, " ")}
            </dt>
            <dd className="min-w-0 text-[13px] leading-5 text-foreground/85">
              <PrettyData data={value} depth={depth + 1} />
            </dd>
          </div>
        ))}
      </dl>
    );
  }

  if (typeof data === "boolean") return <span>{data ? "Yes" : "No"}</span>;
  return <span>{String(data)}</span>;
}
