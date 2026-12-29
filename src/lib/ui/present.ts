import type { BadgeProps } from "@/components/ui/badge";

export type BadgeTone = NonNullable<BadgeProps["variant"]>;

export function humanize(value: string): string {
  const text = value.replace(/_/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export function formatUtc(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "—";
  return `${date.toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

export function leadStatusTone(status: string): BadgeTone {
  if (status === "qualified" || status === "replied") return "success";
  if (status === "contacted") return "default";
  if (status === "disqualified") return "destructive";
  return "secondary";
}

export function draftStatusTone(status: string): BadgeTone {
  if (status === "sent") return "success";
  if (status === "approved" || status === "sending") return "default";
  if (status === "held" || status === "rejected" || status === "failed") return "destructive";
  if (status === "pending_approval") return "warning";
  return "secondary";
}

export function runStatusTone(status: string): BadgeTone {
  if (status === "complete") return "success";
  if (status === "running") return "warning";
  if (status === "failed") return "destructive";
  return "secondary";
}

export function planStatusTone(status: string): BadgeTone {
  return status === "active" ? "success" : "secondary";
}

export function replyCategoryLabel(category: string): string {
  if (category === "interested") return "Interested";
  if (category === "not_interested") return "Not interested";
  if (category === "out_of_office") return "Out of office";
  return humanize(category);
}

export function replyCategoryTone(category: string): BadgeTone {
  if (category === "interested") return "success";
  if (category === "not_interested") return "destructive";
  if (category === "out_of_office") return "warning";
  return "secondary";
}
