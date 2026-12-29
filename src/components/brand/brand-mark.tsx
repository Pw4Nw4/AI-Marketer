import Link from "next/link";
import { cn } from "@/lib/utils/cn";

export function BrandMark({
  href = "/",
  tone = "light",
  className,
}: {
  href?: string;
  tone?: "light" | "dark";
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "group inline-flex items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/25",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="grid h-9 w-9 shrink-0 place-items-center rounded-[11px] bg-coral text-white shadow-[0_6px_14px_-6px_rgba(255,107,74,0.8)] transition-transform duration-200 group-hover:-rotate-3"
      >
        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none">
          <path d="M4.5 6.8h15v10.4h-15z" fill="#fff" />
          <path d="m5 7.5 7 5.6 7-5.6" stroke="#FF6B4A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M15.5 14.6h2.8" stroke="#FF6B4A" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </span>
      <span
        className={cn(
          "font-display text-[19px] font-semibold leading-none tracking-[-0.03em]",
          tone === "dark" ? "text-white" : "text-ink",
        )}
      >
        F09 <span className={tone === "dark" ? "text-white/60" : "text-muted-foreground"}>Reach</span>
      </span>
    </Link>
  );
}
