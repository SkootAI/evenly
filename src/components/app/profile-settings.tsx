"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { LogOut, Monitor, Moon, Sun } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/api";
import { useSignOut } from "@/hooks/use-sign-out";
import { cn } from "@/lib/utils";
import { CURRENCIES, CURRENCY_CODES } from "@/shared/money";
import type { Viewer } from "@/server/auth/session";
import { Avatar } from "./avatar";
import { Card, Section } from "./section";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-14 items-center justify-between gap-4 py-2">
      <span className="text-sm">{label}</span>
      {children}
    </div>
  );
}

export function ProfileSettings({ viewer }: { viewer: Viewer }) {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const signOut = useSignOut();
  const [name, setName] = useState(viewer.name);
  const zones = useMemo(() => {
    try {
      return Intl.supportedValuesOf("timeZone");
    } catch {
      return [viewer.timezone];
    }
  }, [viewer.timezone]);

  async function update(body: Record<string, unknown>, message = "Saved") {
    try {
      await api("/api/me", { method: "PATCH", body });
      toast.success(message);
      router.refresh();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-10">
      <header className="flex flex-col items-center gap-4 text-center">
        <Avatar person={viewer} size="xl" />
        <div>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => name.trim() && name.trim() !== viewer.name && update({ name: name.trim() })}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
            aria-label="Name"
            className="display h-auto border-0 bg-transparent text-center text-4xl shadow-none focus-visible:ring-0 md:text-4xl"
          />
          <p className="text-sm text-muted-foreground">{viewer.email}</p>
        </div>
      </header>

      <Section title="Preferences">
        <Card className="divide-y divide-border px-5">
          <Row label="Currency">
            <Select defaultValue={viewer.currency} onValueChange={(currency) => update({ currency })}>
              <SelectTrigger className="w-44 rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CURRENCY_CODES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {CURRENCIES[c].symbol} {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Row>
          <Row label="Timezone">
            <Select defaultValue={viewer.timezone} onValueChange={(timezone) => update({ timezone })}>
              <SelectTrigger className="w-44 rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-80">
                {zones.map((z) => (
                  <SelectItem key={z} value={z}>
                    {z.replace(/_/g, " ")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Row>
          <Row label="Monthly summary email">
            <Switch
              defaultChecked={viewer.digestEnabled}
              onCheckedChange={(digestEnabled) => update({ digestEnabled }, digestEnabled ? "You'll get it on the 1st" : "Turned off")}
            />
          </Row>
          <Row label="Reminder emails">
            <Switch
              aria-label="Reminder emails"
              defaultChecked={viewer.remindersEnabled}
              onCheckedChange={(remindersEnabled) => update({ remindersEnabled }, remindersEnabled ? "Reminders on" : "Turned off")}
            />
          </Row>
          <Row label="Appearance">
            <div className="flex rounded-full bg-muted p-1">
              {[
                { v: "system", icon: Monitor, label: "System" },
                { v: "light", icon: Sun, label: "Light" },
                { v: "dark", icon: Moon, label: "Dark" },
              ].map(({ v, icon: Icon, label }) => (
                <button
                  key={v}
                  type="button"
                  aria-label={label}
                  onClick={() => setTheme(v)}
                  className={cn(
                    "flex size-8 items-center justify-center rounded-full transition-all",
                    theme === v ? "bg-card text-foreground shadow-sm" : "text-muted-foreground",
                  )}
                >
                  <Icon className="size-4" />
                </button>
              ))}
            </div>
          </Row>
        </Card>
      </Section>

      <Button variant="ghost" className="w-full rounded-full text-muted-foreground" onClick={signOut}>
        <LogOut /> Sign out
      </Button>
    </div>
  );
}
