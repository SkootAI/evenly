import { cn } from "@/lib/utils";

const sizes = { sm: "size-9 text-lg rounded-xl", md: "size-11 text-xl rounded-2xl", lg: "size-16 text-3xl rounded-[1.25rem]" };

export function GroupTile({ emoji, size = "md", className }: { emoji: string; size?: keyof typeof sizes; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center border border-border bg-gradient-to-br from-card to-secondary shadow-[inset_0_1px_0_rgba(255,255,255,0.6)] dark:shadow-none",
        sizes[size],
        className,
      )}
    >
      <span aria-hidden>{emoji}</span>
    </span>
  );
}
