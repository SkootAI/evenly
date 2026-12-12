"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, Minus, Plus, Repeat, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Command, CommandItem, CommandList } from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { api } from "@/lib/api";
import type { ExpenseDTO, ExpenseSuggestionDTO, PersonDTO, ReceiptDraftDTO } from "@/shared/contracts";
import { Category, SplitMode } from "@/shared/enums";
import { CATEGORIES, CATEGORY_META, suggestCategory } from "@/shared/categories";
import { computeSplit } from "@/shared/split";
import { currencySymbol, formatMoney, parseAmount, toInputString } from "@/shared/money";
import { todayIn } from "@/shared/dates";
import { draftToForm, fillForm, type ReceiptFields, type ReceiptForm } from "@/shared/receipt";
import { CHIP_LIMIT, matchSuggestions, normaliseDescription } from "@/shared/suggestions";
import { Avatar, firstName } from "./avatar";
import { CategoryIcon } from "./category-icon";
import { GroupTile } from "./group-tile";
import { Kbd } from "./kbd";
import { ReceiptScan, useIncomingFiles, useReceiptReader } from "./receipt-scan";
import { ResponsiveSheet } from "./responsive-sheet";
import type { GroupLite, ViewerLite } from "./app-actions";

const MODES: { mode: SplitMode; label: string }[] = [
  { mode: SplitMode.EQUAL, label: "Equally" },
  { mode: SplitMode.EXACT, label: "Amounts" },
  { mode: SplitMode.PERCENT, label: "Percent" },
  { mode: SplitMode.SHARES, label: "Shares" },
];

const LAST_GROUP_KEY = "evenly:last-group";
const lastPeopleKey = (groupId: string) => `evenly:last-people:${groupId}`;
/** Saved in place of a list when an expense had the whole group on it, so people who join later are on the next one. */
const EVERYONE = "everyone";

/** The description dropdown's value when no option is highlighted. An empty one would make cmdk highlight the first. */
const NO_OPTION = "\0";

type Values = Record<string, string>;

/** Who a new expense starts with: the people from last time in this group who are still members, else everyone (just you in big groups). */
function startingPeople(groupId: string, members: PersonDTO[], viewerId: string): Set<string> {
  let saved: unknown = null;
  try {
    saved = JSON.parse(localStorage.getItem(lastPeopleKey(groupId)) ?? "null");
  } catch {}
  const current = new Set(members.map((m) => m.id));
  if (saved === EVERYONE) return current;
  const remembered = Array.isArray(saved) ? saved.filter((id): id is string => typeof id === "string" && current.has(id)) : [];
  if (remembered.length) return new Set(remembered);
  return new Set(members.length > 12 ? [viewerId] : members.map((m) => m.id));
}

/** Each person's part of an unequal split as its input shows it. `parts` are minor units, basis points or shares, by mode. */
function splitTexts(mode: SplitMode, parts: Record<string, number>, currency: string): Values {
  if (mode === SplitMode.EQUAL) return {};
  const text = (n: number) => (mode === SplitMode.EXACT ? toInputString(n, currency) : String(mode === SplitMode.PERCENT ? n / 100 : n));
  return Object.fromEntries(Object.entries(parts).map(([id, n]) => [id, text(n)]));
}

/** A saved expense's split, for the inputs. Exact amounts have no weight: the amount is what was entered. */
function splitTextsOf(e: ExpenseDTO): Values {
  return splitTexts(e.splitMode, Object.fromEntries(e.shares.map((s) => [s.person.id, s.weight ?? s.amountMinor])), e.currency);
}

function parsePercent(text: string): number | null {
  if (text.trim() === "") return 0;
  const n = Number(text);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}

export function ExpenseSheet({
  open,
  onOpenChange,
  groupId: initialGroupId,
  expenseId,
  copyFrom,
  groups,
  viewer,
  onDeleted,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groupId?: string;
  expenseId?: string;
  /** "Add again": a new expense copied from this one, all but the date, the note and the monthly repeat. */
  copyFrom?: ExpenseDTO;
  groups: GroupLite[];
  viewer: ViewerLite;
  onDeleted?: (expenseId: string) => void;
}) {
  const router = useRouter();
  const editing = !!expenseId;
  const [groupId, setGroupId] = useState<string | undefined>(() => {
    if (initialGroupId) return initialGroupId;
    let last: string | null = null;
    try {
      last = typeof window === "undefined" ? null : localStorage.getItem(LAST_GROUP_KEY);
    } catch {}
    return groups.some((g) => g.id === last) ? last! : groups[0]?.id;
  });
  const [membersBy, setMembersBy] = useState<Record<string, PersonDTO[]>>({});
  const members = groupId ? (membersBy[groupId] ?? null) : null;
  const [amount, setAmount] = useState(() => (copyFrom ? toInputString(copyFrom.amountMinor, copyFrom.currency) : ""));
  const [description, setDescription] = useState(copyFrom?.description ?? "");
  const [category, setCategory] = useState<Category>(copyFrom?.category ?? Category.OTHER);
  const [categoryTouched, setCategoryTouched] = useState(!!copyFrom);
  const [date, setDate] = useState(() => todayIn(viewer.timezone));
  const [paidById, setPaidById] = useState(copyFrom?.paidBy.id ?? viewer.id);
  const [mode, setMode] = useState<SplitMode>(copyFrom?.splitMode ?? SplitMode.EQUAL);
  const [included, setIncluded] = useState<Set<string>>(() => new Set(copyFrom?.shares.map((s) => s.person.id)));
  const [values, setValues] = useState<Values>(() => (copyFrom ? splitTextsOf(copyFrom) : {}));
  const [notes, setNotes] = useState("");
  const [repeat, setRepeat] = useState(false);
  const [wasRecurring, setWasRecurring] = useState(false);
  const [filter, setFilter] = useState("");
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(!expenseId);
  const [suggestionsBy, setSuggestionsBy] = useState<Record<string, ExpenseSuggestionDTO[]>>({});
  const suggestions = groupId && !editing ? (suggestionsBy[groupId] ?? null) : null;
  const [suggesting, setSuggesting] = useState(false);
  // The dropdown option you moved to; null until you do.
  const [active, setActive] = useState<number | null>(null);
  // The amount a chip filled in, while it's unchanged: "Same as last time".
  const [prefilled, setPrefilled] = useState<string | null>(null);
  // The last receipt read, and what it gave for this group's currency.
  const [receipt, setReceipt] = useState<{ draft: ReceiptDraftDTO; form: ReceiptForm } | null>(null);
  // The group whose people a chip or a copied expense has already set, so loading its members doesn't replace them.
  const presetPeopleFor = useRef<string | null>(copyFrom?.groupId ?? null);
  const amountRef = useRef<HTMLInputElement>(null);
  // A copy opens with its amount selected, so typing a new one replaces it.
  const attachAmount = useCallback(
    (el: HTMLInputElement | null) => {
      amountRef.current = el;
      if (copyFrom) el?.select();
    },
    [copyFrom],
  );
  const listId = useId();

  const group = groups.find((g) => g.id === groupId);
  const currency = group?.currency ?? viewer.currency;

  // A receipt takes a few seconds to read, and the form can change meanwhile: this is the form as it is now. An amount a chip filled in counts as blank.
  const form: ReceiptFields = { amount: amount === prefilled ? "" : amount, date, description, category, notes };
  const latest = useRef({ form, currency, receipt });
  useEffect(() => {
    latest.current = { form, currency, receipt };
  });
  const canScan = open && !editing && !copyFrom && !!groupId;
  const reader = useReceiptReader(open);
  const dragging = useIncomingFiles(canScan, scanReceipt);

  /** Fills in the form from a receipt; nothing is saved until Save. */
  async function scanReceipt(files: File[]) {
    if (!canScan) return;
    const before = latest.current.form;
    const draft = await reader.read(files, groupId);
    if (!draft) return;
    const { form: now, currency, receipt: last } = latest.current;
    const today = todayIn(viewer.timezone);
    const read = draftToForm(draft, currency, today);
    const blank = { amount: "", date: today, description: "", category: Category.OTHER, notes: "" };
    const next = fillForm({ before, now, receipt: read.fields, previous: last?.form.fields, blank });
    setAmount(next.amount);
    setPrefilled(null);
    setDate(next.date);
    setDescription(next.description);
    setCategory(next.category);
    if (read.fields.category) setCategoryTouched(true);
    setNotes(next.notes);
    setReceipt({ draft, form: read });
  }

  // Members of the chosen group. A new expense starts with the people from last time, else the defaults.
  useEffect(() => {
    if (!open || !groupId || membersBy[groupId]) return;
    let cancelled = false;
    api<PersonDTO[]>(`/api/groups/${groupId}/members`)
      .then((list) => {
        if (cancelled) return;
        setMembersBy((m) => ({ ...m, [groupId]: list }));
        if (!expenseId && presetPeopleFor.current !== groupId) setIncluded(startingPeople(groupId, list, viewer.id));
      })
      .catch((e) => toast.error(e.message));
    return () => {
      cancelled = true;
    };
  }, [open, groupId, membersBy, expenseId, viewer.id]);

  // What this group usually adds, for the chips and the description dropdown. Without it the form still works, so a failure just shows none.
  useEffect(() => {
    if (!open || !groupId || expenseId || suggestionsBy[groupId]) return;
    let cancelled = false;
    api<ExpenseSuggestionDTO[]>(`/api/groups/${groupId}/suggestions`)
      .catch((): ExpenseSuggestionDTO[] => [])
      .then((list) => {
        if (!cancelled) setSuggestionsBy((s) => ({ ...s, [groupId]: list }));
      });
    return () => {
      cancelled = true;
    };
  }, [open, groupId, expenseId, suggestionsBy]);

  // The expense being edited.
  useEffect(() => {
    if (!open || !expenseId) return;
    let cancelled = false;
    api<ExpenseDTO>(`/api/expenses/${expenseId}`)
      .then((e) => {
        if (cancelled) return;
        setGroupId(e.groupId);
        setAmount(toInputString(e.amountMinor, e.currency));
        setDescription(e.description);
        setCategory(e.category);
        setCategoryTouched(true);
        setDate(e.date);
        setPaidById(e.paidBy.id);
        setMode(e.splitMode);
        setIncluded(new Set(e.shares.map((s) => s.person.id)));
        setValues(splitTextsOf(e));
        setNotes(e.notes ?? "");
        setRepeat(e.recurring);
        setWasRecurring(e.recurring);
        setLoaded(true);
      })
      .catch((e) => {
        toast.error(e.message);
        onOpenChange(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, expenseId, onOpenChange]);

  // When editing, people who were on the expense but have since left still need to show. A copy leaves them out.
  const people = [...(members ?? [])];
  if (members && editing)
    for (const id of included) if (!people.some((m) => m.id === id)) people.push({ id, name: "Former member", image: null });
  people.sort((a, b) => (a.id === viewer.id ? -1 : b.id === viewer.id ? 1 : 0));
  // A copied expense's payer may have left the group since; then it's you.
  const payerId = editing || !members || members.some((m) => m.id === paidById) ? paidById : viewer.id;

  const totalMinor = parseAmount(amount, currency) ?? 0;

  const splitInput: { userId: string; value?: number }[] =
    mode === SplitMode.EQUAL
      ? people.filter((p) => included.has(p.id)).map((p) => ({ userId: p.id }))
      : people.map((p) => {
          const text = values[p.id] ?? "";
          let value: number | null = 0;
          if (mode === SplitMode.EXACT) value = text.trim() === "" ? 0 : parseAmount(text, currency);
          else if (mode === SplitMode.PERCENT) value = parsePercent(text);
          else value = text.trim() === "" ? 0 : Number.isInteger(Number(text)) ? Number(text) : null;
          return { userId: p.id, value: value ?? -1 };
        });

  const result = computeSplit(mode, totalMinor, splitInput);
  const shareOf = new Map(result.ok ? result.shares.map((s) => [s.userId, s.amountMinor]) : []);
  const assigned =
    mode === SplitMode.EXACT || mode === SplitMode.PERCENT ? splitInput.reduce((a, s) => a + Math.max(0, s.value ?? 0), 0) : null;

  function onDescription(text: string) {
    setDescription(text);
    if (!categoryTouched) setCategory(suggestCategory(text) ?? Category.OTHER);
    setSuggesting(true);
    setActive(null);
  }

  const matches = suggesting && suggestions ? matchSuggestions(suggestions, description) : [];
  // What Enter takes: the option you moved to, or the one you typed in full. Otherwise none, so it never swaps in a different expense.
  const typedInFull = matches.length > 0 && normaliseDescription(matches[0].description) === normaliseDescription(description);
  const highlighted = active !== null ? Math.min(active, matches.length - 1) : typedInFull ? 0 : -1;

  /** A chip or a dropdown pick fills what it knows; nothing is saved until Save. */
  function applySuggestion(s: ExpenseSuggestionDTO) {
    setDescription(s.description);
    setCategory(s.category);
    setCategoryTouched(true);
    setSuggesting(false);
    if (s.paidById) setPaidById(s.paidById);
    if (s.peopleIds.length && groupId) {
      presetPeopleFor.current = groupId;
      setMode(s.splitMode);
      setValues(splitTexts(s.splitMode, s.splitValues, currency));
      setIncluded(new Set(s.peopleIds));
    }
    // Leave an amount the user typed; replace one an earlier chip filled.
    if (amount === "" || amount === prefilled) {
      const fixed = s.fixedAmountMinor === null ? "" : toInputString(s.fixedAmountMinor, currency);
      setAmount(fixed);
      setPrefilled(fixed || null);
      if (!fixed) amountRef.current?.focus();
    }
  }

  function onDescriptionKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!matches.length || e.metaKey || e.ctrlKey || e.altKey || e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((highlighted + 1) % matches.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive(highlighted > 0 ? highlighted - 1 : matches.length - 1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (highlighted >= 0) applySuggestion(matches[highlighted]);
      else setSuggesting(false);
    } else if (e.key === "Escape") {
      setSuggesting(false);
    }
  }

  /** Another group: its own people, split equally, and you as the payer, since the last payer may not be in it. */
  function chooseGroup(id: string) {
    if (id === groupId) return;
    setGroupId(id);
    setPaidById(viewer.id);
    setMode(SplitMode.EQUAL);
    setValues({});
    presetPeopleFor.current = null;
    // An amount you typed stays; one from a chip belongs to the group it came from.
    if (amount === prefilled) setAmount("");
    setPrefilled(null);
    // A receipt's amount only fits a group in its own currency.
    if (receipt) {
      const read = draftToForm(receipt.draft, groups.find((g) => g.id === id)?.currency ?? viewer.currency, todayIn(viewer.timezone));
      if (amount === (receipt.form.fields.amount ?? "")) setAmount(read.fields.amount ?? "");
      setReceipt({ ...receipt, form: read });
    }
    if (membersBy[id]) setIncluded(startingPeople(id, membersBy[id], viewer.id));
  }

  function switchMode(next: SplitMode) {
    if (next === mode) return;
    // Carry the current people into the new mode with sensible starting values.
    const entered = new Set(splitInput.filter((s) => (s.value ?? 0) > 0).map((s) => s.userId));
    const chosen = mode === SplitMode.EQUAL ? people.filter((p) => included.has(p.id)) : people.filter((p) => entered.has(p.id));
    const base = chosen.length ? chosen : people.filter((p) => p.id === viewer.id);
    const v: Values = {};
    if (next === SplitMode.EXACT && totalMinor > 0) {
      const even = computeSplit(
        SplitMode.EQUAL,
        totalMinor,
        base.map((p) => ({ userId: p.id })),
      );
      if (even.ok) for (const s of even.shares) v[s.userId] = toInputString(s.amountMinor, currency);
    } else if (next === SplitMode.PERCENT && base.length) {
      const even = computeSplit(
        SplitMode.EQUAL,
        10_000,
        base.map((p) => ({ userId: p.id })),
      );
      if (even.ok) for (const s of even.shares) v[s.userId] = String(s.amountMinor / 100);
    } else if (next === SplitMode.SHARES) {
      for (const p of base) v[p.id] = "1";
    } else if (next === SplitMode.EQUAL) {
      setIncluded(new Set(base.map((p) => p.id)));
    }
    setValues(v);
    setMode(next);
  }

  // A new expense can skip the description; it's saved under the category's name.
  const canSave = loaded && !!groupId && totalMinor > 0 && (!editing || description.trim().length > 0) && result.ok && !saving;

  async function save() {
    if (!canSave || !groupId) return;
    setSaving(true);
    const body = {
      description: description.trim() || CATEGORY_META[category].label,
      amountMinor: totalMinor,
      date,
      category,
      notes: notes.trim() || null,
      paidById: payerId,
      splitMode: mode,
      people: splitInput.filter((s) => mode === SplitMode.EQUAL || (s.value ?? 0) > 0),
      repeatMonthly: repeat,
    };
    try {
      if (editing) await api(`/api/expenses/${expenseId}`, { method: "PUT", body });
      else await api(`/api/groups/${groupId}/expenses`, { body });
      try {
        localStorage.setItem(LAST_GROUP_KEY, groupId);
        // Only people are remembered; the payer starts as you every time.
        if (!editing) {
          const ids = body.people.map((p) => p.userId);
          const everyone = members?.every((m) => ids.includes(m.id));
          localStorage.setItem(lastPeopleKey(groupId), JSON.stringify(everyone ? EVERYONE : ids));
        }
      } catch {}
      toast.success(editing ? "Saved" : `${formatMoney(totalMinor, currency)} added to ${group?.name ?? "the group"}`);
      onOpenChange(false);
      router.refresh();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!expenseId) return;
    try {
      await api(`/api/expenses/${expenseId}`, { method: "DELETE" });
      onOpenChange(false);
      onDeleted?.(expenseId);
      router.refresh();
      toast("Expense deleted", {
        action: {
          label: "Undo",
          onClick: async () => {
            await api(`/api/expenses/${expenseId}/restore`, { method: "POST" }).catch((e) => toast.error(e.message));
            router.refresh();
          },
        },
      });
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  const visiblePeople = filter ? people.filter((p) => p.name.toLowerCase().includes(filter.toLowerCase())) : people;
  const payer = people.find((p) => p.id === payerId);

  const status = (() => {
    if (totalMinor <= 0) return null;
    if (mode === SplitMode.EXACT && assigned !== null) {
      const left = totalMinor - assigned;
      return {
        done: left === 0,
        text: left === 0 ? "All assigned" : left > 0 ? `${formatMoney(left, currency)} left` : `${formatMoney(-left, currency)} over`,
        ratio: Math.min(1, assigned / totalMinor),
      };
    }
    if (mode === SplitMode.PERCENT && assigned !== null) {
      const left = 10_000 - assigned;
      return {
        done: left === 0,
        text: left === 0 ? "100%" : left > 0 ? `${left / 100}% left` : `${-left / 100}% over`,
        ratio: Math.min(1, assigned / 10_000),
      };
    }
    if (!result.ok) return { done: false, text: result.error, ratio: 0 };
    return { done: true, text: `${result.shares.length} ${result.shares.length === 1 ? "person" : "people"}`, ratio: 1 };
  })();

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? "Edit expense" : "New expense"}
      wide
      onEscapeKeyDown={(e) => {
        // Escape closes the description dropdown first, then the sheet.
        if (matches.length) {
          e.preventDefault();
          setSuggesting(false);
        }
      }}
      footer={
        <div className="flex items-center gap-3">
          {editing ? (
            <Button
              variant="ghost"
              size="icon-lg"
              onClick={remove}
              aria-label="Delete expense"
              className="text-owe hover:bg-owe-soft hover:text-owe"
            >
              <Trash2 />
            </Button>
          ) : null}
          <div className="min-w-0 flex-1 text-xs text-muted-foreground">
            {status ? (
              <span className={cn("inline-flex items-center gap-1.5", status.done ? "text-owed" : "text-owe")}>
                {status.done ? <Check className="size-3.5" /> : null}
                {status.text}
              </span>
            ) : null}
          </div>
          <Button onClick={save} disabled={!canSave} className="h-11 rounded-full px-6 text-[15px]">
            {saving ? "Saving…" : "Save"}
            <Kbd className="ml-1 border-primary-foreground/30">⌘↵</Kbd>
          </Button>
        </div>
      }
    >
      <div
        className="space-y-6"
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            save();
          }
        }}
      >
        {/* A copy stays in its group, like an edit: its people and split belong there. */}
        {!editing && !copyFrom && groups.length > 1 ? (
          <div className="-mx-5 no-scrollbar flex gap-2 overflow-x-auto px-5 md:-mx-7 md:px-7">
            {groups.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => chooseGroup(g.id)}
                className={cn(
                  "flex shrink-0 items-center gap-2 rounded-full border py-1 pr-3.5 pl-1 text-sm transition-colors",
                  g.id === groupId ? "border-foreground bg-foreground text-background" : "border-border hover:bg-muted",
                )}
              >
                <span className="flex size-7 items-center justify-center rounded-full bg-background/10 text-base">{g.emoji}</span>
                {g.name}
              </button>
            ))}
          </div>
        ) : group ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <GroupTile emoji={group.emoji} size="sm" />
            {group.name}
          </div>
        ) : null}

        {/* Usual: this group's most repeated expenses, or starters for a new group. A copy is already filled in. */}
        {!editing && !copyFrom && groupId && (suggestions === null || suggestions.length > 0) ? (
          <div role="group" aria-label="Usual" className="-mx-5 no-scrollbar flex gap-2 overflow-x-auto px-5 md:-mx-7 md:px-7">
            {suggestions === null
              ? Array.from({ length: 3 }).map((_, i) => <span key={i} className="h-9 w-24 shrink-0 animate-pulse rounded-full bg-muted" />)
              : suggestions.slice(0, CHIP_LIMIT).map((s) => {
                  const on = normaliseDescription(s.description) === normaliseDescription(description);
                  return (
                    <button
                      key={s.description}
                      type="button"
                      aria-pressed={on}
                      onClick={() => applySuggestion(s)}
                      className={cn(
                        "flex h-9 shrink-0 items-center gap-1.5 rounded-full border py-1 pr-3.5 pl-1 text-sm transition-colors",
                        on ? "border-foreground bg-foreground text-background" : "border-border hover:bg-muted",
                      )}
                    >
                      <CategoryIcon category={s.category} size="sm" />
                      <span className="max-w-40 truncate">{s.description}</span>
                    </button>
                  );
                })}
          </div>
        ) : null}

        {/* Amount */}
        <div>
          <label className="flex items-baseline justify-center gap-1 py-2">
            <span className="display text-3xl text-muted-foreground">{currencySymbol(currency)}</span>
            <input
              ref={attachAmount}
              autoFocus
              inputMode="decimal"
              placeholder="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ""))}
              aria-label="Amount"
              className="display tabular w-full max-w-[9ch] bg-transparent text-center text-6xl outline-none placeholder:text-muted-foreground/40"
              style={{ width: `${Math.max(1, amount.length || 1) + 0.5}ch` }}
            />
          </label>
          {prefilled !== null && amount === prefilled ? (
            <p className="text-center text-xs text-muted-foreground">Same as last time</p>
          ) : null}
        </div>

        {canScan ? (
          <ReceiptScan
            reading={reader.reading}
            dragging={dragging}
            filled={!!receipt && Object.keys(receipt.form.fields).length > 0}
            messages={[...(reader.problem ? [reader.problem] : []), ...(receipt?.form.warnings ?? [])]}
            onFiles={scanReceipt}
            onCancel={reader.cancel}
          />
        ) : null}

        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label={`Category: ${CATEGORY_META[category].label}`}
                  className="rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <CategoryIcon category={category} />
                </button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-72 rounded-2xl p-2">
                <div className="grid grid-cols-3 gap-1">
                  {CATEGORIES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        setCategory(c);
                        setCategoryTouched(true);
                      }}
                      className={cn(
                        "flex flex-col items-center gap-1.5 rounded-xl px-1 py-2.5 text-[11px] text-muted-foreground hover:bg-muted",
                        c === category && "bg-muted text-foreground",
                      )}
                    >
                      <CategoryIcon category={c} size="sm" />
                      {CATEGORY_META[c].label}
                    </button>
                  ))}
                </div>
              </PopoverContent>
            </Popover>
            <div className="relative min-w-0 flex-1">
              <Input
                value={description}
                onChange={(e) => onDescription(e.target.value)}
                onKeyDown={onDescriptionKey}
                onBlur={() => setSuggesting(false)}
                placeholder={!editing && categoryTouched ? CATEGORY_META[category].label : "What was it for?"}
                aria-label="Description"
                role="combobox"
                aria-expanded={matches.length > 0}
                aria-controls={matches.length ? listId : undefined}
                aria-autocomplete="list"
                autoComplete="off"
                maxLength={120}
                className="h-11 rounded-xl border-0 bg-muted px-4 text-[15px] shadow-none focus-visible:ring-2"
              />
              {matches.length ? (
                // Picks from this group's past expenses, already loaded: no request per keystroke. Mouse down keeps focus in the input.
                // Keyed by what's typed, or cmdk highlights the first option by itself when the highlighted one stops matching.
                <Command
                  key={description}
                  id={listId}
                  label="Past expenses"
                  shouldFilter={false}
                  value={highlighted >= 0 ? matches[highlighted].description : NO_OPTION}
                  onValueChange={(v) => {
                    const i = matches.findIndex((m) => normaliseDescription(m.description) === normaliseDescription(v));
                    if (i >= 0) setActive(i);
                  }}
                  onMouseDown={(e) => e.preventDefault()}
                  className="absolute inset-x-0 top-full z-20 mt-1 size-auto border border-border shadow-soft"
                >
                  <CommandList>
                    {matches.map((s) => (
                      <CommandItem key={s.description} value={s.description} onSelect={() => applySuggestion(s)} className="gap-2.5 py-2">
                        <CategoryIcon category={s.category} size="sm" />
                        <span className="min-w-0 flex-1 truncate">{s.description}</span>
                        {s.fixedAmountMinor !== null ? (
                          <span className="tabular text-xs text-muted-foreground">{formatMoney(s.fixedAmountMinor, currency)}</span>
                        ) : null}
                      </CommandItem>
                    ))}
                  </CommandList>
                </Command>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Popover>
              <PopoverTrigger asChild>
                <button type="button" className="flex h-11 items-center gap-2 rounded-xl bg-muted px-3 text-left text-sm">
                  {payer ? <Avatar person={payer} size="xs" /> : null}
                  <span className="min-w-0 flex-1 truncate">
                    <span className="text-muted-foreground">Paid by </span>
                    {payer ? (payer.id === viewer.id ? "you" : firstName(payer.name)) : "…"}
                  </span>
                  <ChevronDown className="size-4 text-muted-foreground" />
                </button>
              </PopoverTrigger>
              <PopoverContent align="start" className="max-h-72 w-64 overflow-y-auto rounded-2xl p-1.5">
                {people.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPaidById(p.id)}
                    className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm hover:bg-muted"
                  >
                    <Avatar person={p} size="sm" />
                    <span className="flex-1 truncate text-left">{p.id === viewer.id ? "You" : p.name}</span>
                    {p.id === payerId ? <Check className="size-4" /> : null}
                  </button>
                ))}
              </PopoverContent>
            </Popover>
            <input
              type="date"
              value={date}
              max="2100-01-01"
              onChange={(e) => e.target.value && setDate(e.target.value)}
              aria-label="Date"
              className="h-11 w-full rounded-xl bg-muted px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            />
          </div>
        </div>

        {/* Split */}
        <div className="space-y-3">
          <div className="flex rounded-full bg-muted p-1">
            {MODES.map(({ mode: m, label }) => (
              <button
                key={m}
                type="button"
                onClick={() => switchMode(m)}
                className={cn(
                  "flex-1 rounded-full py-1.5 text-[13px] transition-all",
                  m === mode ? "bg-card font-medium text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {status && (mode === SplitMode.EXACT || mode === SplitMode.PERCENT) ? (
            <div className="h-1 overflow-hidden rounded-full bg-muted">
              <div
                className={cn("h-full rounded-full transition-all", status.done ? "bg-owed" : "bg-brass")}
                style={{ width: `${status.ratio * 100}%` }}
              />
            </div>
          ) : null}

          {people.length > 8 ? (
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  placeholder={`${people.length} people`}
                  className="h-9 rounded-full border-0 bg-muted pl-9 shadow-none"
                />
              </div>
              {mode === SplitMode.EQUAL ? (
                <>
                  <Button variant="ghost" size="sm" className="rounded-full" onClick={() => setIncluded(new Set(people.map((p) => p.id)))}>
                    All
                  </Button>
                  <Button variant="ghost" size="sm" className="rounded-full" onClick={() => setIncluded(new Set([viewer.id]))}>
                    Just me
                  </Button>
                </>
              ) : null}
            </div>
          ) : null}

          <ul className="divide-y divide-border">
            {members === null
              ? Array.from({ length: 3 }).map((_, i) => (
                  <li key={i} className="flex items-center gap-3 py-2.5">
                    <span className="size-9 animate-pulse rounded-full bg-muted" />
                    <span className="h-3 w-28 animate-pulse rounded bg-muted" />
                  </li>
                ))
              : visiblePeople.map((p) => {
                  const share = shareOf.get(p.id) ?? 0;
                  const on = mode === SplitMode.EQUAL ? included.has(p.id) : share > 0 || (values[p.id] ?? "") !== "";
                  return (
                    <li key={p.id} className="flex items-center gap-3 py-2">
                      {mode === SplitMode.EQUAL ? (
                        <button
                          type="button"
                          onClick={() => {
                            const next = new Set(included);
                            if (next.has(p.id)) next.delete(p.id);
                            else next.add(p.id);
                            setIncluded(next);
                          }}
                          className="flex min-w-0 flex-1 items-center gap-3 text-left"
                          aria-pressed={on}
                        >
                          <span className={cn("relative transition-opacity", !on && "opacity-40")}>
                            <Avatar person={p} />
                            <span
                              className={cn(
                                "absolute -right-0.5 -bottom-0.5 flex size-4 items-center justify-center rounded-full border-2 border-card transition-all",
                                on ? "scale-100 bg-foreground text-background" : "scale-0",
                              )}
                            >
                              <Check className="size-2.5" strokeWidth={3} />
                            </span>
                          </span>
                          <span className={cn("min-w-0 flex-1 truncate text-sm", !on && "text-muted-foreground")}>
                            {p.id === viewer.id ? "You" : p.name}
                          </span>
                          <span className={cn("tabular text-sm", on ? "" : "text-muted-foreground/50")}>
                            {on && share ? formatMoney(share, currency) : "—"}
                          </span>
                        </button>
                      ) : (
                        <>
                          <Avatar person={p} className={cn(!on && "opacity-40")} />
                          <span className={cn("min-w-0 flex-1 truncate text-sm", !on && "text-muted-foreground")}>
                            {p.id === viewer.id ? "You" : p.name}
                            {mode !== SplitMode.EXACT && share ? (
                              <span className="tabular ml-2 text-xs text-muted-foreground">{formatMoney(share, currency)}</span>
                            ) : null}
                          </span>
                          {mode === SplitMode.SHARES ? (
                            <span className="flex items-center gap-1">
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                className="rounded-full"
                                aria-label={`Fewer shares for ${p.name}`}
                                onClick={() => setValues({ ...values, [p.id]: String(Math.max(0, Number(values[p.id] || 0) - 1)) })}
                              >
                                <Minus />
                              </Button>
                              <span className="tabular w-6 text-center text-sm">{values[p.id] || 0}</span>
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                className="rounded-full"
                                aria-label={`More shares for ${p.name}`}
                                onClick={() => setValues({ ...values, [p.id]: String(Number(values[p.id] || 0) + 1) })}
                              >
                                <Plus />
                              </Button>
                            </span>
                          ) : (
                            <label className="flex h-9 w-28 items-center gap-1 rounded-lg bg-muted px-2.5 focus-within:ring-2 focus-within:ring-ring/50">
                              {mode === SplitMode.EXACT ? (
                                <span className="text-xs text-muted-foreground">{currencySymbol(currency)}</span>
                              ) : null}
                              <input
                                inputMode="decimal"
                                value={values[p.id] ?? ""}
                                onChange={(e) => setValues({ ...values, [p.id]: e.target.value.replace(/[^\d.]/g, "") })}
                                placeholder="0"
                                aria-label={`${mode === SplitMode.EXACT ? "Amount" : "Percent"} for ${p.name}`}
                                className="tabular w-full min-w-0 bg-transparent text-right text-sm outline-none"
                              />
                              {mode === SplitMode.PERCENT ? <span className="text-xs text-muted-foreground">%</span> : null}
                            </label>
                          )}
                        </>
                      )}
                    </li>
                  );
                })}
          </ul>
        </div>

        <div className="space-y-3">
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Note"
            rows={notes ? 2 : 1}
            maxLength={500}
            className="w-full resize-none rounded-xl bg-muted px-4 py-3 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
          />
          {!editing || wasRecurring ? (
            <label className="flex items-center gap-3 rounded-xl bg-muted px-4 py-3 text-sm">
              <Repeat className="size-4 text-muted-foreground" />
              <span className="flex-1">Every month</span>
              <Switch checked={repeat} onCheckedChange={setRepeat} />
            </label>
          ) : null}
        </div>
      </div>
    </ResponsiveSheet>
  );
}
