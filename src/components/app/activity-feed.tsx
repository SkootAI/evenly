"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import type { ActivityDTO } from "@/shared/contracts";
import { dayKey, formatTime } from "@/shared/dates";
import { ActivityItem } from "./activity-item";
import { useAppActions } from "./app-actions";

/** Activity grouped by day, with "more" paging. `endpoint` returns { items, nextCursor }. */
export function ActivityFeed({
  initial,
  nextCursor: initialCursor,
  endpoint,
  showGroup = true,
  grouped = true,
  now,
}: {
  initial: ActivityDTO[];
  nextCursor: string | null;
  endpoint?: string;
  showGroup?: boolean;
  grouped?: boolean;
  /** Server time, so "Today" and "Yesterday" match between server and browser. */
  now: string;
}) {
  const { viewer, openExpenseDetail } = useAppActions();
  const [items, setItems] = useState(initial);
  const [cursor, setCursor] = useState(initialCursor);
  const [loading, setLoading] = useState(false);

  async function more() {
    if (!cursor || !endpoint) return;
    setLoading(true);
    try {
      const page = await api<{ items: ActivityDTO[]; nextCursor: string | null }>(`${endpoint}?cursor=${encodeURIComponent(cursor)}`);
      setItems((prev) => [...prev, ...page.items]);
      setCursor(page.nextCursor);
    } finally {
      setLoading(false);
    }
  }

  const days: { key: string; label: string; items: ActivityDTO[] }[] = [];
  for (const item of items) {
    const at = new Date(item.createdAt);
    const key = grouped ? dayKey(at, viewer.timezone) : "all";
    let day = days[days.length - 1];
    if (!day || day.key !== key) {
      const today = dayKey(new Date(now), viewer.timezone);
      const yesterday = dayKey(new Date(new Date(now).getTime() - 864e5), viewer.timezone);
      const label = key === today ? "Today" : key === yesterday ? "Yesterday" : formatTime(at, viewer.timezone, "EEEE, d MMMM");
      day = { key, label, items: [] };
      days.push(day);
    }
    day.items.push(item);
  }

  return (
    <div className="space-y-6">
      {days.map((d) => (
        <div key={d.key}>
          {grouped ? (
            <p className="eyebrow sticky top-14 z-10 -mx-1 bg-background/90 px-1 py-2 backdrop-blur md:top-16">{d.label}</p>
          ) : null}
          <div className="divide-y divide-border">
            {d.items.map((item) => (
              <ActivityItem
                key={item.id}
                item={item}
                viewerId={viewer.id}
                timezone={viewer.timezone}
                showGroup={showGroup}
                onOpen={item.expenseId && item.type !== "EXPENSE_DELETED" ? () => openExpenseDetail(item.expenseId!) : undefined}
              />
            ))}
          </div>
        </div>
      ))}
      {cursor && endpoint ? (
        <div className="flex justify-center">
          <Button variant="outline" className="rounded-full" onClick={more} disabled={loading}>
            {loading ? "Loading…" : "Older"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
