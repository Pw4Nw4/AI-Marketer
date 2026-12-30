"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/browser";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function ContactEmailForm({ leadId, email }: { leadId: string; email: string | null }) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);

  async function save(fd: FormData) {
    const value = String(fd.get("contact_email") ?? "").trim().toLowerCase() || null;
    const { error } = await createClient()
      .from("leads")
      .update({ contact_email: value })
      .eq("id", leadId);
    setMessage(
      !error ? "Saved." : error.code === "23505" ? "Another lead already has this email." : error.message,
    );
    router.refresh();
  }

  return (
    <form action={save} className="flex items-center gap-2">
      <Input
        name="contact_email"
        type="email"
        aria-label="Contact email"
        placeholder="No public email found. Add one"
        defaultValue={email ?? ""}
        key={email ?? ""}
      />
      <Button type="submit" variant="outline" size="sm">
        Save
      </Button>
      {message && <span className="text-xs text-muted-foreground">{message}</span>}
    </form>
  );
}
