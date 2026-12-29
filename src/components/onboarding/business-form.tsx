"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlertCircle, ArrowRight, Loader2 } from "lucide-react";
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
      mailing_address: String(fd.get("mailing_address") ?? "").trim() || null,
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
    <form onSubmit={onSubmit} className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="name">Business name *</Label>
          <Input id="name" name="name" required placeholder="Acme Studio" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="website_url">Website</Label>
          <Input id="website_url" name="website_url" type="url" placeholder="https://acme.com" />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="industry">Industry</Label>
          <Input id="industry" name="industry" placeholder="B2B SaaS, agency, D2C…" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="target_region">Target region</Label>
          <Input id="target_region" name="target_region" placeholder="US, EU, Global" />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="description">Elevator description</Label>
        <Textarea id="description" name="description" rows={3} placeholder="One paragraph: who you serve and what you do." />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="primary_offer">Primary offer</Label>
          <Input id="primary_offer" name="primary_offer" placeholder="e.g. Done-for-you cold email setup" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="pricing_model">Pricing model</Label>
          <Input id="pricing_model" name="pricing_model" placeholder="e.g. $499/mo flat" />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="value_propositions">Value propositions (one per line)</Label>
        <Textarea
          id="value_propositions"
          name="value_propositions"
          rows={4}
          placeholder={"3x meetings booked in 30 days\nNo SDR hire required\nInbox-aware deliverability"}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="brand_voice_tone">Brand voice / tone</Label>
        <Input id="brand_voice_tone" name="brand_voice_tone" placeholder="e.g. direct, expert, no fluff" />
      </div>

      <div className="space-y-2">
        <Label htmlFor="mailing_address">Business mailing address</Label>
        <Textarea
          id="mailing_address"
          name="mailing_address"
          rows={2}
          placeholder="123 Main St, Suite 4, Austin, TX 78701"
          aria-describedby="mailing_address_hint"
        />
        <p id="mailing_address_hint" className="text-xs leading-5 text-muted-foreground">
          Required by anti-spam law in every marketing email. You can also add it later in Settings.
        </p>
      </div>

      {error && (
        <p role="alert" className="flex items-start gap-2 rounded-xl bg-destructive/[0.07] px-3.5 py-3 text-sm leading-5 text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </p>
      )}

      <div className="flex items-center justify-end border-t border-border/70 pt-5">
        <Button type="submit" disabled={loading} size="lg">
          {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
          {loading ? "Saving…" : "Continue"}
          {!loading && <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />}
        </Button>
      </div>
    </form>
  );
}
