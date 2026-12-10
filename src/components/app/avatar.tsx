import { cn } from "@/lib/utils";
import type { PersonDTO } from "@/shared/contracts";

function hue(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 360;
  return h;
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export function firstName(name: string) {
  return name.trim().split(/\s+/)[0] ?? name;
}

const sizes = {
  xs: "size-5 text-[9px]",
  sm: "size-7 text-[11px]",
  md: "size-9 text-xs",
  lg: "size-12 text-sm",
  xl: "size-20 text-xl",
};

export function Avatar({ person, size = "md", className }: { person: PersonDTO; size?: keyof typeof sizes; className?: string }) {
  const h = hue(person.id);
  return (
    <span
      title={person.name}
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[oklch(0.9_0.035_var(--h))] font-medium tracking-wide text-[oklch(0.38_0.07_var(--h))] select-none dark:bg-[oklch(0.32_0.04_var(--h))] dark:text-[oklch(0.86_0.05_var(--h))]",
        sizes[size],
        className,
      )}
      style={{ "--h": h } as React.CSSProperties}
    >
      {initials(person.name)}
      {person.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={person.image} alt="" referrerPolicy="no-referrer" className="absolute inset-0 size-full object-cover" />
      ) : null}
    </span>
  );
}

export function AvatarStack({
  people,
  total,
  size = "sm",
  max = 4,
}: {
  people: PersonDTO[];
  total?: number;
  size?: keyof typeof sizes;
  max?: number;
}) {
  const shown = people.slice(0, max);
  const extra = (total ?? people.length) - shown.length;
  return (
    <span className="flex items-center -space-x-1.5">
      {shown.map((p) => (
        <Avatar key={p.id} person={p} size={size} className="ring-2 ring-card" />
      ))}
      {extra > 0 ? (
        <span
          className={cn(
            "tabular inline-flex items-center justify-center rounded-full bg-muted text-muted-foreground ring-2 ring-card",
            sizes[size],
          )}
        >
          +{extra > 99 ? 99 : extra}
        </span>
      ) : null}
    </span>
  );
}
