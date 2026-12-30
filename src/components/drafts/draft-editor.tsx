"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  Loader2,
  Mail,
  Save,
  Send,
  ShieldAlert,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function DraftEditor({
  draftId,
  initialSubject,
  initialBody,
  status,
  holdReason,
  recipient,
  sending,
}: {
  draftId: string;
  initialSubject: string;
  initialBody: string;
  status: string;
  holdReason: string | null;
  recipient: string | null;
  /** Whether this server may send email at all. */
  sending: boolean;
}) {
  const router = useRouter();
  const [subject, setSubject] = useState(initialSubject);
  const [body, setBody] = useState(initialBody);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const editable = status === "pending_approval" || status === "held";

  async function saveEdits(): Promise<boolean> {
    const res = await fetch(`/api/drafts/${draftId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ subject, body_markdown: body }),
    });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      setError(j.message ?? j.error ?? "Save failed");
      return false;
    }
    return true;
  }

  async function save() {
    setLoading(true);
    setError(null);
    const ok = await saveEdits();
    setLoading(false);
    if (ok) router.refresh();
  }

  async function approve() {
    setLoading(true);
    setError(null);
    const saved = await saveEdits();
    if (!saved) {
      setLoading(false);
      return;
    }
    const res = await fetch(`/api/drafts/${draftId}/approve`, { method: "POST" });
    const json = await res.json().catch(() => ({}));
    setLoading(false);
    if (!res.ok) {
      setError(json.message ?? json.error ?? "Approve failed");
      return;
    }
    router.push("/drafts");
    router.refresh();
  }

  async function reject() {
    if (!confirm("Reject this draft?")) return;
    setLoading(true);
    setError(null);
    const res = await fetch(`/api/drafts/${draftId}/reject`, { method: "POST" });
    if (res.ok) {
      setLoading(false);
      router.push("/drafts");
      router.refresh();
      return;
    }
    const j = await res.json().catch(() => ({}));
    setLoading(false);
    setError(j.message ?? j.error ?? "Reject failed");
  }

  const statusLabel = status === "pending_approval" ? "pending approval" : status.replace(/_/g, " ");
  const lockedMessage =
    status === "approved" && !sending
      ? "Approved. Email sending is off, so copy it and send it from your own mailbox."
      : status === "approved"
      ? "Approved and queued. The send worker runs every minute; you can pause sending in Settings."
      : status === "sending"
        ? "The send worker is sending this email now."
        : status === "sent"
          ? "This email was sent."
          : status === "failed"
            ? `Sending failed${holdReason ? `: ${holdReason}` : "."}`
            : status === "rejected"
              ? "This draft was rejected."
              : status === "cancelled"
                ? holdReason === "stopped_on_reply"
                  ? "This draft was cancelled because the prospect replied."
                  : "This draft was cancelled."
                : `This draft is ${statusLabel}. No further edits are possible.`;

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2.5 rounded-2xl border border-border/80 bg-secondary/50 px-4 py-3 text-sm">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white text-foreground/65 shadow-sm">
          <Mail className="h-4 w-4" />
        </span>
        <span className="text-muted-foreground">To</span>
        <span className="truncate font-semibold text-foreground">{recipient ?? "No email address found"}</span>
      </div>

      {!sending && (
        <p className="text-sm leading-6 text-muted-foreground">
          Email sending is off. Approving marks this draft as ready; you deliver it yourself.
        </p>
      )}

      {status === "held" && holdReason && (
        <div className="flex items-start gap-3 rounded-2xl border border-warning/20 bg-warning/[0.06] p-4 text-sm text-warning">
          <ShieldAlert className="mt-0.5 h-[18px] w-[18px] shrink-0" />
          <div>
            <div className="font-semibold">Held for review</div>
            <div className="mt-1 break-words leading-6">{holdReason}</div>
            <div className="mt-1.5 text-xs leading-5 opacity-80">
              Edit the draft or fix the missing setting, then approve it.
            </div>
          </div>
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="subject">Subject</Label>
        <Input
          id="subject"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          disabled={!editable}
          className="font-medium"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="body">Body</Label>
        <Textarea
          id="body"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={14}
          disabled={!editable}
          className="min-h-[280px] text-[15px] leading-7"
        />
      </div>

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(`${subject}\n\n${body}`);
            setCopied(true);
          } catch {
            setError("Your browser blocked copying. Select the text and copy it instead.");
          }
        }}
      >
        <Copy className="mr-2 h-4 w-4" />
        {copied ? "Copied" : "Copy subject and body"}
      </Button>

      {error && (
        <p role="alert" className="flex items-start gap-2 rounded-xl bg-destructive/[0.07] px-3.5 py-3 text-sm leading-5 text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="break-words">{error}</span>
        </p>
      )}

      {editable ? (
        <div className="flex flex-wrap items-center gap-2 border-t border-dashed border-border pt-5">
          <Button onClick={approve} disabled={loading}>
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : sending ? <Send className="mr-2 h-4 w-4" /> : <Check className="mr-2 h-4 w-4" />}
            {loading ? "Working…" : sending ? "Approve & queue" : "Approve"}
          </Button>
          <Button variant="outline" onClick={save} disabled={loading}>
            <Save className="mr-2 h-4 w-4" />
            Save
          </Button>
          <Button
            variant="ghost"
            onClick={reject}
            disabled={loading}
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            <X className="mr-2 h-4 w-4" />
            Reject
          </Button>
        </div>
      ) : (
        <div className="flex items-start gap-2.5 rounded-2xl border border-border/80 bg-secondary/50 px-4 py-3.5 text-sm leading-6 text-muted-foreground">
          {status === "cancelled" ? (
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{lockedMessage}</span>
        </div>
      )}
    </div>
  );
}
