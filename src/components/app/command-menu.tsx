"use client";

import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { Activity, Home, Moon, Plus, Settings, Sun, Users, UsersRound } from "lucide-react";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "@/components/ui/command";
import type { PersonDTO } from "@/shared/contracts";
import { Avatar } from "./avatar";
import { useAppActions, type GroupLite } from "./app-actions";

/** Items are valued "kind|id|label"; match the label by word starts, then anywhere. */
function matches(value: string, search: string) {
  const label = value.split("|").pop()!.toLowerCase();
  const q = search.trim().toLowerCase();
  if (!q) return 1;
  if (label.split(/\s+/).some((w) => w.startsWith(q))) return 1;
  return label.includes(q) ? 0.5 : 0;
}

export function CommandMenu({
  open,
  onOpenChange,
  groups,
  people,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groups: GroupLite[];
  people: PersonDTO[];
}) {
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const { openExpense, openGroup } = useAppActions();

  function run(fn: () => void) {
    onOpenChange(false);
    fn();
  }

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Search"
      className="rounded-2xl! border border-border bg-card shadow-soft sm:max-w-lg"
    >
      <Command filter={matches}>
        <CommandInput placeholder="Groups, people, actions…" />
        <CommandList className="max-h-[60vh]">
          <CommandEmpty>Nothing found</CommandEmpty>
          <CommandGroup heading="Actions">
            {groups.length ? (
              <CommandItem value="a|expense|New expense" onSelect={() => run(() => openExpense())}>
                <Plus /> New expense <CommandShortcut>N</CommandShortcut>
              </CommandItem>
            ) : null}
            <CommandItem value="a|group|New group" onSelect={() => run(() => openGroup())}>
              <UsersRound /> New group
            </CommandItem>
            <CommandItem
              value="a|theme|Appearance dark light"
              onSelect={() => run(() => setTheme(resolvedTheme === "dark" ? "light" : "dark"))}
            >
              {resolvedTheme === "dark" ? <Sun /> : <Moon />} {resolvedTheme === "dark" ? "Light" : "Dark"} appearance
            </CommandItem>
          </CommandGroup>
          <CommandGroup heading="Go to">
            <CommandItem value="n|home|Home" onSelect={() => run(() => router.push("/"))}>
              <Home /> Home
            </CommandItem>
            <CommandItem value="n|people|People" onSelect={() => run(() => router.push("/people"))}>
              <Users /> People
            </CommandItem>
            <CommandItem value="n|activity|Activity" onSelect={() => run(() => router.push("/activity"))}>
              <Activity /> Activity
            </CommandItem>
            <CommandItem value="n|settings|Settings" onSelect={() => run(() => router.push("/settings"))}>
              <Settings /> Settings
            </CommandItem>
          </CommandGroup>
          {groups.length ? (
            <CommandGroup heading="Groups">
              {groups.map((g) => (
                <CommandItem key={g.id} value={`g|${g.id}|${g.name}`} onSelect={() => run(() => router.push(`/groups/${g.id}`))}>
                  <span className="text-base leading-none">{g.emoji}</span> {g.name}
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
          {people.length ? (
            <CommandGroup heading="People">
              {people.map((p) => (
                <CommandItem key={p.id} value={`p|${p.id}|${p.name}`} onSelect={() => run(() => router.push(`/people/${p.id}`))}>
                  <Avatar person={p} size="xs" /> {p.name}
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
