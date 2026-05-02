"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  Mail,
  Sparkles,
  History,
  Settings,
  FileText,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";

const items = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/plans", label: "Marketing plan", icon: FileText },
  { href: "/leads", label: "Leads", icon: Users },
  { href: "/drafts", label: "Drafts", icon: Mail },
  { href: "/runs", label: "Agent runs", icon: History },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function Sidebar() {
  const pathname = usePathname();
  return (
    <nav className="flex w-60 flex-col border-r bg-muted/30 p-4">
      <Link href="/dashboard" className="mb-8 flex items-center gap-2 px-2 text-lg font-semibold">
        <Sparkles className="h-5 w-5" />
        AI Marketer
      </Link>
      <ul className="space-y-1">
        {items.map((item) => {
          const active = pathname === item.href || pathname?.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                  active
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
