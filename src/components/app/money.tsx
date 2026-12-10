import { cn } from "@/lib/utils";
import { formatMoney } from "@/shared/money";

/** A large display amount; paise or cents sit smaller so the whole number reads first. */
export function BigMoney({ minor, currency, className }: { minor: number; currency: string; className?: string }) {
  const text = formatMoney(minor, currency);
  const match = text.match(/^(.*?)([.,]\d{1,2})(\D*)$/);
  return (
    <span className={cn("tabular", className)}>
      {match ? (
        <>
          {match[1]}
          <span className="align-[0.9em] text-[0.45em] text-muted-foreground">{match[2]}</span>
          {match[3]}
        </>
      ) : (
        text
      )}
    </span>
  );
}
