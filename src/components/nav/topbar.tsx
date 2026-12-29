"use client";

import type { Ref } from "react";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Menu } from "lucide-react";
import { createClient } from "@/lib/supabase/browser";
import { Button } from "@/components/ui/button";
import { BrandMark } from "@/components/brand/brand-mark";

const PAGE_TITLES: Array<[string, string]> = [
  ["/dashboard", "Dashboard"],
  ["/leads", "Leads"],
  ["/drafts", "Drafts"],
  ["/replies", "Replies"],
  ["/plans", "Marketing plan"],
  ["/runs", "Agent runs"],
  ["/settings", "Settings"],
  ["/onboarding", "Get started"],
];

function currentTitle(pathname: string | null): string {
  const match = PAGE_TITLES.find(([href]) => pathname === href || pathname?.startsWith(`${href}/`));
  return match?.[1] ?? "Workspace";
}

export function Topbar({
  email,
  onMenu,
  menuOpen,
  menuButtonRef,
}: {
  email: string | null | undefined;
  onMenu: () => void;
  menuOpen: boolean;
  menuButtonRef: Ref<HTMLButtonElement>;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const title = currentTitle(pathname);

  async function signOut() {
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
    } catch {
      // The session is cleared locally; send the user back to the landing page.
    }
    router.push("/");
    router.refresh();
  }

  const initial = (email ?? "F").slice(0, 1).toUpperCase();

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border/70 bg-background/85 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          ref={menuButtonRef}
          type="button"
          onClick={onMenu}
          aria-label="Open menu"
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
          aria-controls={menuOpen ? "mobile-menu" : undefined}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border bg-card text-foreground shadow-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20 lg:hidden"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
        <div className="truncate lg:hidden">
          <BrandMark href="/dashboard" />
        </div>
        <div className="hidden items-center gap-2.5 lg:flex">
          <span className="text-[13px] font-medium text-muted-foreground">Workspace</span>
          <span className="text-muted-foreground/40" aria-hidden="true">
            /
          </span>
          <span className="font-display text-[15px] font-semibold tracking-[-0.01em] text-foreground">{title}</span>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        <div className="hidden items-center gap-2.5 rounded-full border border-border/80 bg-card py-1 pl-1 pr-3.5 shadow-sm md:flex">
          <span
            aria-hidden="true"
            className="grid h-7 w-7 place-items-center rounded-full bg-ink text-[11px] font-semibold text-white"
          >
            {initial}
          </span>
          <span title={email ?? undefined} className="max-w-[200px] truncate text-[13px] font-medium text-foreground/80">
            {email}
          </span>
        </div>
        <Button variant="ghost" size="sm" onClick={signOut} aria-label="Sign out">
          <LogOut className="h-4 w-4 sm:mr-2" aria-hidden="true" />
          <span className="hidden sm:inline">Sign out</span>
        </Button>
      </div>
    </header>
  );
}
