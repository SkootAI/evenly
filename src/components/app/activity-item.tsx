import { cn } from "@/lib/utils";
import type { ActivityDTO, PersonDTO } from "@/shared/contracts";
import { formatMoney } from "@/shared/money";
import { formatTime } from "@/shared/dates";
import { Avatar, firstName } from "./avatar";

function who(p: PersonDTO | null, viewerId: string) {
  if (!p) return "Someone";
  return p.id === viewerId ? "You" : firstName(p.name);
}

function sentence(a: ActivityDTO, viewerId: string): React.ReactNode {
  const actor = <b className="font-medium">{who(a.actor, viewerId)}</b>;
  const what = a.description ? <span className="text-foreground">{a.description}</span> : "an expense";
  switch (a.type) {
    case "EXPENSE_ADDED":
      return (
        <>
          {actor} added {what}
        </>
      );
    case "EXPENSE_UPDATED":
      return (
        <>
          {actor} edited {what}
        </>
      );
    case "EXPENSE_DELETED":
      return (
        <>
          {actor} deleted <s className="opacity-70">{what}</s>
        </>
      );
    case "EXPENSE_RESTORED":
      return (
        <>
          {actor} restored {what}
        </>
      );
    case "SETTLEMENT_ADDED":
      return (
        <>
          <b className="font-medium">{who(a.from ?? a.actor, viewerId)}</b> paid{" "}
          <b className="font-medium">{who(a.other, viewerId).replace(/^You$/, "you")}</b>
        </>
      );
    case "SETTLEMENT_DELETED":
      return <>{actor} removed a payment</>;
    case "GROUP_CREATED":
      return <>{actor} created the group</>;
    case "GROUP_UPDATED":
      return <>{actor} updated the group</>;
    case "MEMBER_JOINED":
      return <>{actor} joined</>;
    case "MEMBER_LEFT":
      return a.other ? (
        <>
          {actor} removed {who(a.other, viewerId)}
        </>
      ) : (
        <>{actor} left</>
      );
    default:
      return actor;
  }
}

export function ActivityItem({
  item,
  viewerId,
  timezone,
  showGroup = true,
  onOpen,
}: {
  item: ActivityDTO;
  viewerId: string;
  timezone: string;
  showGroup?: boolean;
  onOpen?: () => void;
}) {
  const Comp = onOpen ? "button" : "div";
  const payment = item.type.startsWith("SETTLEMENT");
  return (
    <Comp
      onClick={onOpen}
      className={cn(
        "flex w-full items-start gap-3 py-3 text-left",
        onOpen && "rounded-xl transition-colors hover:bg-muted/60 md:-mx-2 md:w-[calc(100%+1rem)] md:px-2",
      )}
    >
      <Avatar person={payment ? (item.from ?? item.actor) : item.actor} size="sm" className="mt-0.5" />
      <div className="min-w-0 flex-1">
        <p className="text-sm leading-snug text-muted-foreground">{sentence(item, viewerId)}</p>
        <p className="mt-0.5 text-xs text-muted-foreground/80">
          {showGroup ? (
            <>
              {item.group.emoji} {item.group.name} ·{" "}
            </>
          ) : null}
          {formatTime(new Date(item.createdAt), timezone, "d MMM, h:mm a")}
        </p>
      </div>
      {item.amountMinor !== null && item.currency ? (
        <span
          className={cn(
            "tabular pt-0.5 text-sm",
            item.type === "EXPENSE_DELETED" && "text-muted-foreground line-through",
            payment && "text-owed",
          )}
        >
          {formatMoney(item.amountMinor, item.currency)}
        </span>
      ) : null}
    </Comp>
  );
}
