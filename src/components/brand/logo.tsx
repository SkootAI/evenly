import { cn } from "@/lib/utils";

/** Two equal bars in a circle: the moment everyone is square. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-7", className)}>
      <circle cx="16" cy="16" r="16" className="fill-foreground" />
      <rect x="8.5" y="11.5" width="15" height="2.6" rx="1.3" className="fill-background" />
      <rect x="8.5" y="17.9" width="15" height="2.6" rx="1.3" className="fill-brass" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark />
      <span className="font-logo text-[1.6rem] leading-none italic">evenly</span>
    </span>
  );
}
