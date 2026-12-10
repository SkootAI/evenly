import { cn } from "@/lib/utils";

export function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        "hidden h-5 min-w-5 items-center justify-center rounded-md border border-current/15 px-1 font-sans text-[10px] font-medium opacity-60 md:inline-flex",
        className,
      )}
    >
      {children}
    </kbd>
  );
}
