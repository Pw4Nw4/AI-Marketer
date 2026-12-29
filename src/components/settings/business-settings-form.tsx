"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Save } from "lucide-react";
import { createClient } from "@/lib/supabase/browser";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type Business = {
  id: string;
  name: string;
  website_url: string | null;
  industry: string | null;
  description: string | null;
  primary_offer: string | null;
  pricing_model: string | null;
  target_region: string | null;
  daily_agent_budget_usd: number | null;
};

export function BusinessSettingsForm({ business }: { business: Business }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setSaved(false);
    setError(null);
    const fd = new FormData(e.currentTarget);
    const supabase = createClient();
    const { error: updateError } = await supabase
      .from("businesses")
      .update({
        name: String(fd.get("name") ?? "").trim(),
        website_url: String(fd.get("website_url") ?? "").trim() || null,
        industry: String(fd.get("industry") ?? "").trim() || null,
        description: String(fd.get("description") ?? "").trim() || null,
        primary_offer: String(fd.get("primary_offer") ?? "").trim() || null,
        pricing_model: String(fd.get("pricing_model") ?? "").trim() || null,
        target_region: String(fd.get("target_region") ?? "").trim() || null,
        daily_agent_budget_usd: Number(fd.get("daily_agent_budget_usd") ?? 5),
      })
      .eq("id", business.id);
    setLoading(false);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setSaved(true);
    router.refresh();
  }

  return (
    <form
      onSubmit={onSubmit}
      onChange={() => {
        setSaved(false);
        setError(null);
      }}
      className="space-y-5"
    >
      <div className="grid gap-4 md:grid-cols-2">
        <Field name="name" label="Name" defaultValue={business.name} />
        <Field name="website_url" label="Website" defaultValue={business.website_url ?? ""} type="url" placeholder="https://" />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Field name="industry" label="Industry" defaultValue={business.industry ?? ""} placeholder="B2B SaaS / Agency / D2C" />
        <Field name="target_region" label="Target region" defaultValue={business.target_region ?? ""} placeholder="US / EU / Global" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="description">Description</Label>
        <Textarea
          id="description"
          name="description"
          rows={3}
          defaultValue={business.description ?? ""}
          placeholder="One paragraph: who you serve and what you do."
        />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Field
          name="primary_offer"
          label="Primary offer"
          defaultValue={business.primary_offer ?? ""}
          placeholder="e.g. Done-for-you cold email setup"
        />
        <Field name="pricing_model" label="Pricing model" defaultValue={business.pricing_model ?? ""} placeholder="e.g. $499/mo flat" />
      </div>
      <Field
        name="daily_agent_budget_usd"
        label="Daily agent budget (USD)"
        type="number"
        defaultValue={String(business.daily_agent_budget_usd ?? 5)}
      />

      {error && (
        <p role="alert" className="flex items-start gap-2 rounded-xl bg-destructive/[0.07] px-3.5 py-3 text-sm leading-5 text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="break-words">{error}</span>
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3 border-t border-border/70 pt-5">
        <Button type="submit" disabled={loading}>
          {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="mr-2 h-4 w-4" aria-hidden="true" />}
          {loading ? "Saving…" : "Save profile"}
        </Button>
        <span role="status" aria-live="polite" className="inline-flex items-center gap-1.5 text-sm font-medium text-success">
          {saved && (
            <>
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Saved.
            </>
          )}
        </span>
      </div>
    </form>
  );
}

function Field({
  name,
  label,
  defaultValue,
  type = "text",
  placeholder,
}: {
  name: string;
  label: string;
  defaultValue: string;
  type?: string;
  placeholder?: string;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} type={type} defaultValue={defaultValue} placeholder={placeholder} />
    </div>
  );
}
