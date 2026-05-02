"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function DraftEditor({
  draftId,
  initialSubject,
  initialBody,
  status,
  recipient,
}: {
  draftId: string;
  initialSubject: string;
  initialBody: string;
  status: string;
  recipient: string | null;
}) {
  const router = useRouter();
  const [subject, setSubject] = useState(initialSubject);
  const [body, setBody] = useState(initialBody);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const editable = status === "pending_approval";

  async function save() {
    setLoading(true);
    setError(null);
    const res = await fetch(`/api/drafts/${draftId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ subject, body_markdown: body }),
    });
    setLoading(false);
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      setError(j.error ?? "save failed");
      return;
    }
    router.refresh();
  }

  async function approve() {
    setLoading(true);
    setError(null);
    // Save edits first.
    await fetch(`/api/drafts/${draftId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ subject, body_markdown: body }),
    });
    const res = await fetch(`/api/drafts/${draftId}/approve`, { method: "POST" });
    setLoading(false);
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      setError(j.error ?? "approve failed");
      return;
    }
    router.push("/drafts");
    router.refresh();
  }

  async function reject() {
    if (!confirm("Reject this draft?")) return;
    setLoading(true);
    const res = await fetch(`/api/drafts/${draftId}/reject`, { method: "POST" });
    setLoading(false);
    if (res.ok) {
      router.push("/drafts");
      router.refresh();
    }
  }

  return (
    <div className="space-y-4">
      {recipient && (
        <p className="text-sm text-muted-foreground">
          To: <span className="font-medium text-foreground">{recipient}</span>
        </p>
      )}
      <div className="space-y-2">
        <Label htmlFor="subject">Subject</Label>
        <Input
          id="subject"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          disabled={!editable}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="body">Body</Label>
        <Textarea
          id="body"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={12}
          disabled={!editable}
        />
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {editable ? (
        <div className="flex gap-2">
          <Button onClick={approve} disabled={loading}>
            Approve &amp; queue
          </Button>
          <Button variant="outline" onClick={save} disabled={loading}>
            Save
          </Button>
          <Button variant="ghost" onClick={reject} disabled={loading}>
            Reject
          </Button>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          This draft is {status}. No further edits possible.
        </p>
      )}
    </div>
  );
}
