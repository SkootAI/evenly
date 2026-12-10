"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { Activity, Home, LogOut, Moon, Plus, Search, Settings, Sun, Users, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSignOut } from "@/hooks/use-sign-out";
import { cn } from "@/lib/utils";
import { Logo, LogoMark } from "@/components/brand/logo";
import { Avatar } from "./avatar";
import { Kbd } from "./kbd";
import { useAppActions } from "./app-actions";

const NAV = [
  { href: "/", label: "Home", icon: Home },
  { href: "/groups", label: "Groups", icon: UsersRound },
  { href: "/people", label: "People", icon: Users },
  { href: "/activity", label: "Activity", icon: Activity },
];

function isActive(path: string, href: string) {
  return href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`);
}

function AccountMenu() {
  const { viewer } = useAppActions();
  const { resolvedTheme, setTheme } = useTheme();
  const signOut = useSignOut();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50" aria-label="Account">
        <Avatar person={viewer} size="sm" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56 rounded-xl">
        <DropdownMenuLabel className="font-normal">
          <p className="truncate text-sm">{viewer.name}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/settings">
            <Settings /> Settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
          {resolvedTheme === "dark" ? <Sun /> : <Moon />} {resolvedTheme === "dark" ? "Light" : "Dark"}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={signOut}>
          <LogOut /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { openExpense, openSearch, openGroup, groups } = useAppActions();
  const groupId = path.match(/^\/groups\/([^/]+)/)?.[1];
  const add = () => (groups.length ? openExpense({ groupId }) : openGroup());

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/80 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-4 md:h-16 md:px-8">
          <Link href="/" aria-label="Evenly home" className="shrink-0">
            <Logo className="hidden md:inline-flex" />
            <LogoMark className="md:hidden" />
          </Link>
          <nav className="hidden items-center gap-1 md:flex">
            {NAV.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                className={cn(
                  "relative rounded-full px-3.5 py-1.5 text-sm transition-colors",
                  isActive(path, n.href) ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {n.label}
                {isActive(path, n.href) ? (
                  <span className="absolute -bottom-[13px] left-1/2 size-1 -translate-x-1/2 rounded-full bg-brass" />
                ) : null}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={openSearch}
              className="flex h-9 items-center gap-2 rounded-full border border-border px-3 text-sm text-muted-foreground transition-colors hover:bg-muted md:w-56"
              aria-label="Search"
            >
              <Search className="size-4" />
              <span className="hidden flex-1 text-left md:inline">Search</span>
              <Kbd>⌘K</Kbd>
            </button>
            <Button onClick={add} className="hidden h-9 rounded-full pr-3 pl-3.5 md:inline-flex">
              <Plus /> {groups.length ? "Expense" : "Group"}
              <Kbd className="ml-0.5 border-primary-foreground/30">N</Kbd>
            </Button>
            <AccountMenu />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-32 md:px-8 md:pt-10 md:pb-16">{children}</main>

      {/* Phone tab bar */}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-border/70 bg-background/85 backdrop-blur-xl md:hidden">
        <div className="mx-auto grid h-16 max-w-md grid-cols-5 items-center px-2">
          {NAV.slice(0, 2).map((n) => (
            <TabLink key={n.href} {...n} active={isActive(path, n.href)} />
          ))}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={add}
              aria-label={groups.length ? "New expense" : "New group"}
              className="flex size-12 -translate-y-3 items-center justify-center rounded-full bg-foreground text-background shadow-soft ring-4 ring-background transition-transform active:scale-95"
            >
              <Plus className="size-6" strokeWidth={1.75} />
            </button>
          </div>
          {NAV.slice(2).map((n) => (
            <TabLink key={n.href} {...n} active={isActive(path, n.href)} />
          ))}
        </div>
      </nav>
    </div>
  );
}

function TabLink({ href, label, icon: Icon, active }: { href: string; label: string; icon: typeof Home; active: boolean }) {
  return (
    <Link
      href={href}
      className={cn("flex flex-col items-center gap-1 text-[10px] tracking-wide", active ? "text-foreground" : "text-muted-foreground")}
    >
      <Icon className="size-5" strokeWidth={active ? 2 : 1.5} />
      {label}
    </Link>
  );
}
