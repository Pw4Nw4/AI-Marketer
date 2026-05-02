"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/browser";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function BusinessForm() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const fd = new FormData(e.currentTarget);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setError("Not signed in");
      setLoading(false);
      return;
    }
    const valuePropsRaw = String(fd.get("value_propositions") ?? "");
    const valuePropositions = valuePropsRaw
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    const tone = String(fd.get("brand_voice_tone") ?? "").trim();

    const { error } = await supabase.from("businesses").insert({
      owner_id: user.id,
      name: String(fd.get("name") ?? "").trim(),
      website_url: String(fd.get("website_url") ?? "").trim() || null,
      industry: String(fd.get("industry") ?? "").trim() || null,
      description: String(fd.get("description") ?? "").trim() || null,
      primary_offer: String(fd.get("primary_offer") ?? "").trim() || null,
      pricing_model: String(fd.get("pricing_model") ?? "").trim() || null,
      target_region: String(fd.get("target_region") ?? "").trim() || null,
      value_propositions: valuePropositions,
      brand_voice: tone ? { tone } : {},
    });

    setLoading(false);
    if (error) {
      setError(error.message);
      return;
    }
    router.push("/onboarding/icp");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div className="space-y-2">
        <Label htmlFor="name">Business name *</Label>
        <Input id="name" name="name" required />
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="website_url">Website</Label>
          <Input id="website_url" name="website_url" type="url" placeholder="https://" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="industry">Industry</Label>
          <Input id="industry" name="industry" placeholder="B2B SaaS / Agency / D2C…" />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="description">Elevator description</Label>
        <Textarea id="description" name="description" rows={3} placeholder="One paragraph: who you serve and what you do." />
      </div>
      <div className="space-y-2">
        <Label htmlFor="primary_offer">Primary offer</Label>
        <Input id="primary_offer" name="primary_offer" placeholder="e.g. Done-for-you cold email infrastructure" />
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="pricing_model">Pricing model</Label>
          <Input id="pricing_model" name="pricing_model" placeholder="e.g. $499/mo flat" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="target_region">Target region</Label>
          <Input id="target_region" name="target_region" placeholder="US / EU / Global" />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="value_propositions">Value propositions (one per line)</Label>
        <Textarea
          id="value_propositions"
          name="value_propositions"
          rows={4}
          placeholder="3x meetings booked in 30 days&#10;No SDR hire required&#10;Inbox-aware deliverability"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="brand_voice_tone">Brand voice / tone</Label>
        <Input id="brand_voice_tone" name="brand_voice_tone" placeholder="e.g. direct, expert, no fluff" />
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button type="submit" disabled={loading}>
        {loading ? "Saving…" : "Continue"}
      </Button>
    </form>
  );
}
