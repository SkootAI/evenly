"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Repeat, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { LedgerRowDTO, PersonDTO } from "@/shared/contracts";
import { CATEGORIES, CATEGORY_META, type Category } from "@/shared/categories";
import { formatMoney } from "@/shared/money";
import { formatDay, formatMonth } from "@/shared/dates";
import { Avatar, firstName } from "./avatar";
import { CategoryIcon } from "./category-icon";
import { Empty } from "./section";
import { useAppActions } from "./app-actions";

type Page = { rows: LedgerRowDTO[]; months: { month: string; totalMinor: number; viewerShareMinor: number }[]; nextCursor: string | null };

export function Ledger({
  groupId,
  currency,
  initial,
  members,
}: {
  groupId: string;
  currency: string;
  initial: Page;
  members: PersonDTO[];
}) {
  const { viewer, openExpenseDetail, openExpense } = useAppActions();
  const [q, setQ] = useState("");
  const [category, setCategory] = useState<Category | null>(null);
  const [person, setPerson] = useState<PersonDTO | null>(null);
  const [data, setData] = useState(initial);
  const [loading, setLoading] = useState(false);
  const filtered = !!(q || category || person);
  const first = useRef(true);

  // Server refreshes (after adding or editing) replace the unfiltered list.
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    setSeen(initial);
    if (!filtered) setData(initial);
  }

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => load(null), q ? 250 : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, category, person]);

  function query(cursor: string | null) {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (category) p.set("category", category);
    if (person) p.set("person", person.id);
    if (cursor) p.set("cursor", cursor);
    return `/api/groups/${groupId}/ledger?${p}`;
  }

  async function load(cursor: string | null) {
    setLoading(true);
    try {
      const page = await api<Page>(query(cursor));
      setData((prev) =>
        cursor ? { rows: [...prev.rows, ...page.rows], months: [...prev.months, ...page.months], nextCursor: page.nextCursor } : page,
      );
    } finally {
      setLoading(false);
    }
  }

  const months = useMemo(() => {
    const totals = new Map(data.months.map((m) => [m.month, m]));
    const out: { key: string; label: string; total?: { totalMinor: number; viewerShareMinor: number }; rows: LedgerRowDTO[] }[] = [];
    for (const row of data.rows) {
      const key = row.date.slice(0, 7);
      let m = out[out.length - 1];
      if (!m || m.key !== key) {
        m = { key, label: formatMonth(new Date(`${key}-01T00:00:00Z`)), total: totals.get(key), rows: [] };
        out.push(m);
      }
      m.rows.push(row);
    }
    return out;
  }, [data]);

  return (
    <div className="space-y-6">
      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative flex min-w-0 flex-1 items-center md:max-w-xs">
          <Search className="absolute left-3.5 size-4 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search"
            className="h-10 w-full rounded-full border border-border bg-card pr-4 pl-10 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
          />
        </label>
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" className={cn("h-10 rounded-full px-3.5", category && "border-foreground")}>
              {category ? <CategoryIcon category={category} size="sm" className="-ml-1.5 size-6" /> : null}
              {category ? CATEGORY_META[category].label : "Category"}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-56 rounded-2xl p-1.5">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c === category ? null : c)}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-sm hover:bg-muted",
                  c === category && "bg-muted",
                )}
              >
                <CategoryIcon category={c} size="sm" /> {CATEGORY_META[c].label}
              </button>
            ))}
          </PopoverContent>
        </Popover>
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" className={cn("h-10 rounded-full px-3.5", person && "border-foreground")}>
              {person ? <Avatar person={person} size="xs" className="-ml-1" /> : null}
              {person ? (person.id === viewer.id ? "You" : firstName(person.name)) : "Person"}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="max-h-80 w-60 overflow-y-auto rounded-2xl p-1.5">
            {members.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setPerson(m.id === person?.id ? null : m)}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-sm hover:bg-muted",
                  m.id === person?.id && "bg-muted",
                )}
              >
                <Avatar person={m} size="sm" /> <span className="truncate">{m.id === viewer.id ? "You" : m.name}</span>
              </button>
            ))}
          </PopoverContent>
        </Popover>
        {filtered ? (
          <Button
            variant="ghost"
            className="h-10 rounded-full px-3 text-muted-foreground"
            onClick={() => {
              setQ("");
              setCategory(null);
              setPerson(null);
            }}
          >
            <X /> Clear
          </Button>
        ) : null}
      </div>

      {data.rows.length === 0 ? (
        filtered ? (
          <Empty title={loading ? "Searching…" : "No matches"} />
        ) : (
          <Empty title="No expenses yet">
            <Button className="mt-2 rounded-full" onClick={() => openExpense({ groupId })}>
              Add the first one
            </Button>
          </Empty>
        )
      ) : (
        <div className={cn("space-y-8 transition-opacity", loading && "opacity-60")}>
          {months.map((m) => (
            <section key={m.key}>
              <div className="sticky top-14 z-10 -mx-4 flex items-baseline justify-between border-b border-border bg-background/90 px-4 py-2.5 backdrop-blur md:top-16 md:mx-0 md:px-0">
                <h3 className="display text-2xl">{m.label}</h3>
                {m.total ? (
                  <p className="text-xs text-muted-foreground">
                    <span className="tabular">{formatMoney(m.total.totalMinor, currency)}</span>
                    {m.total.viewerShareMinor ? (
                      <>
                        {" "}
                        · yours <span className="tabular text-foreground">{formatMoney(m.total.viewerShareMinor, currency)}</span>
                      </>
                    ) : null}
                  </p>
                ) : null}
              </div>
              <ul>
                {m.rows.map((row) => (
                  <li key={`${row.kind}-${row.id}`}>
                    {row.kind === "expense" ? (
                      <button
                        type="button"
                        onClick={() => openExpenseDetail(row.id)}
                        className="flex w-full items-center gap-3 rounded-2xl px-1 py-3 text-left transition-colors hover:bg-muted/60 md:gap-4 md:px-3"
                      >
                        <span className="flex w-9 shrink-0 flex-col items-center leading-none text-muted-foreground">
                          <span className="text-[10px] tracking-wider uppercase">
                            {formatDay(new Date(`${row.date}T00:00:00Z`), "EEE")}
                          </span>
                          <span className="tabular mt-1 text-lg text-foreground">{formatDay(new Date(`${row.date}T00:00:00Z`), "d")}</span>
                        </span>
                        <CategoryIcon category={row.category} />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5 truncate text-sm">
                            {row.description}
                            {row.recurring ? <Repeat className="size-3 shrink-0 text-brass" /> : null}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {row.paidBy.id === viewer.id ? "You" : firstName(row.paidBy.name)} paid{" "}
                            <span className="tabular">{formatMoney(row.amountMinor, row.currency)}</span>
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          {row.viewerEffectMinor === 0 ? (
                            <span className="text-xs text-muted-foreground">{row.paidBy.id === viewer.id ? "yours" : "not involved"}</span>
                          ) : (
                            <>
                              <span className={cn("block text-[11px]", row.viewerEffectMinor > 0 ? "text-owed" : "text-owe")}>
                                {row.viewerEffectMinor > 0 ? "you lent" : "you borrowed"}
                              </span>
                              <span className={cn("tabular block text-sm", row.viewerEffectMinor > 0 ? "text-owed" : "text-owe")}>
                                {formatMoney(row.viewerEffectMinor, row.currency)}
                              </span>
                            </>
                          )}
                        </span>
                      </button>
                    ) : (
                      <div className="flex items-center gap-3 px-1 py-3 md:gap-4 md:px-3">
                        <span className="flex w-9 shrink-0 flex-col items-center leading-none text-muted-foreground">
                          <span className="text-[10px] tracking-wider uppercase">
                            {formatDay(new Date(`${row.date}T00:00:00Z`), "EEE")}
                          </span>
                          <span className="tabular mt-1 text-lg text-foreground">{formatDay(new Date(`${row.date}T00:00:00Z`), "d")}</span>
                        </span>
                        <span className="flex size-10 shrink-0 items-center justify-center">
                          <span className="flex -space-x-2">
                            <Avatar person={row.from} size="sm" className="ring-2 ring-background" />
                            <Avatar person={row.to} size="sm" className="ring-2 ring-background" />
                          </span>
                        </span>
                        <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
                          <span className="text-foreground">{row.from.id === viewer.id ? "You" : firstName(row.from.name)}</span> paid{" "}
                          <span className="text-foreground">{row.to.id === viewer.id ? "you" : firstName(row.to.name)}</span>
                        </span>
                        <span className="tabular shrink-0 text-sm text-muted-foreground">{formatMoney(row.amountMinor, row.currency)}</span>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {data.nextCursor ? (
            <div className="flex justify-center">
              <Button variant="outline" className="rounded-full" disabled={loading} onClick={() => load(data.nextCursor)}>
                {loading ? "Loading…" : "Older"}
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
