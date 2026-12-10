"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function GroupTabs({ groupId }: { groupId: string }) {
  const path = usePathname();
  const base = `/groups/${groupId}`;
  const tabs = [
    { href: base, label: "Expenses" },
    { href: `${base}/balances`, label: "Balances" },
    { href: `${base}/activity`, label: "Activity" },
    { href: `${base}/settings`, label: "Settings" },
  ];
  return (
    <nav className="-mx-4 no-scrollbar flex gap-6 overflow-x-auto border-b border-border px-4 md:mx-0 md:px-0">
      {tabs.map((t) => {
        const active = path === t.href;
        return (
          <Link
            key={t.href}
            href={t.href}
            className={cn(
              "relative shrink-0 pb-3 text-sm transition-colors",
              active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
            {active ? <span className="absolute inset-x-0 -bottom-px h-px bg-foreground" /> : null}
          </Link>
        );
      })}
    </nav>
  );
}
