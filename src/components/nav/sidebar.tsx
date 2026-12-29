"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Ref } from "react";
import {
  LayoutDashboard,
  Users,
  Mail,
  Inbox,
  FileText,
  History,
  Settings,
  X,
  ShieldCheck,
} from "lucide-react";
import { BrandMark } from "@/components/brand/brand-mark";
import { cn } from "@/lib/utils/cn";

const groups = [
  {
    label: "Outbound",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/leads", label: "Leads", icon: Users },
      { href: "/drafts", label: "Drafts", icon: Mail },
      { href: "/replies", label: "Replies", icon: Inbox },
    ],
  },
  {
    label: "Strategy",
    items: [
      { href: "/plans", label: "Marketing plan", icon: FileText },
      { href: "/runs", label: "Agent runs", icon: History },
    ],
  },
  {
    label: "Workspace",
    items: [{ href: "/settings", label: "Settings", icon: Settings }],
  },
];

function SidebarContent({ onClose }: { onClose?: () => void }) {
  const pathname = usePathname();

  return (
    <div className="flex h-full flex-col overflow-y-auto px-4 py-5">
      <div className="flex items-center justify-between px-2">
        <BrandMark href="/dashboard" tone="dark" />
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="grid h-9 w-9 place-items-center rounded-xl text-white/75 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <nav aria-label="Workspace" className="mt-8 flex-1 space-y-7">
        {groups.map((group) => (
          <div key={group.label}>
            <p className="px-3 text-[11px] font-semibold tracking-[0.02em] text-white/55">{group.label}</p>
            <ul className="mt-2 space-y-1">
              {group.items.map((item) => {
                const active = pathname === item.href || pathname?.startsWith(`${item.href}/`);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onClose}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60",
                        active
                          ? "bg-white text-ink shadow-[0_10px_24px_-14px_rgba(0,0,0,0.7)]"
                          : "text-white/75 hover:bg-white/[0.07] hover:text-white",
                      )}
                    >
                      <Icon
                        aria-hidden="true"
                        className={cn(
                          "h-[18px] w-[18px] transition-colors",
                          active ? "text-primary" : "text-white/55 group-hover:text-white/85",
                        )}
                      />
                      {item.label}
                      {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-coral" aria-hidden="true" />}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.05] p-4">
        <div className="flex items-center gap-2 text-white">
          <ShieldCheck className="h-4 w-4 text-coral" aria-hidden="true" />
          <span className="text-[13px] font-semibold">Safe by default</span>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-white/65">
          Every send passes a safety gate. Any reply stops the remaining drafts for that lead.
        </p>
      </div>
    </div>
  );
}

export function Sidebar({
  mobileOpen,
  onClose,
  drawerRef,
}: {
  mobileOpen: boolean;
  onClose: () => void;
  drawerRef?: Ref<HTMLDivElement>;
}) {
  return (
    <>
      <aside className="sticky top-0 hidden h-screen w-[264px] shrink-0 flex-col bg-ink lg:flex">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[radial-gradient(18rem_14rem_at_0%_0%,rgba(43,75,242,0.35),transparent_70%)]" />
        <div className="relative h-full">
          <SidebarContent />
        </div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            tabIndex={-1}
            aria-label="Close menu"
            onClick={onClose}
            className="absolute inset-0 bg-ink/60 backdrop-blur-sm"
          />
          <div
            ref={drawerRef}
            id="mobile-menu"
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            className="relative h-full w-[282px] max-w-[86vw] animate-in slide-in-from-left bg-ink shadow-float duration-200"
          >
            <SidebarContent onClose={onClose} />
          </div>
        </div>
      )}
    </>
  );
}
