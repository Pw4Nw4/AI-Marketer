"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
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

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setSaved(false);
    const fd = new FormData(e.currentTarget);
    const supabase = createClient();
    await supabase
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
    setSaved(true);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Field name="name" label="Name" defaultValue={business.name} />
      <Field name="website_url" label="Website" defaultValue={business.website_url ?? ""} />
      <Field name="industry" label="Industry" defaultValue={business.industry ?? ""} />
      <div className="space-y-2">
        <Label htmlFor="description">Description</Label>
        <Textarea
          id="description"
          name="description"
          rows={3}
          defaultValue={business.description ?? ""}
        />
      </div>
      <Field name="primary_offer" label="Primary offer" defaultValue={business.primary_offer ?? ""} />
      <Field name="pricing_model" label="Pricing model" defaultValue={business.pricing_model ?? ""} />
      <Field name="target_region" label="Target region" defaultValue={business.target_region ?? ""} />
      <Field
        name="daily_agent_budget_usd"
        label="Daily agent budget (USD)"
        type="number"
        defaultValue={String(business.daily_agent_budget_usd ?? 5)}
      />
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={loading}>
          {loading ? "Saving…" : "Save"}
        </Button>
        {saved && <span className="text-sm text-emerald-600">Saved.</span>}
      </div>
    </form>
  );
}

function Field({
  name,
  label,
  defaultValue,
  type = "text",
}: {
  name: string;
  label: string;
  defaultValue: string;
  type?: string;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} type={type} defaultValue={defaultValue} />
    </div>
  );
}
