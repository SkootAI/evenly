import {
  Bus,
  Gift,
  HeartPulse,
  Home,
  Lightbulb,
  Plane,
  Receipt,
  ShoppingBag,
  ShoppingBasket,
  Sparkles,
  UtensilsCrossed,
  BedDouble,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { CATEGORY_META, type Category } from "@/shared/categories";

export const CATEGORY_ICONS: Record<Category, LucideIcon> = {
  FOOD: UtensilsCrossed,
  GROCERIES: ShoppingBasket,
  RENT: Home,
  UTILITIES: Lightbulb,
  TRANSPORT: Bus,
  TRAVEL: Plane,
  STAYS: BedDouble,
  SHOPPING: ShoppingBag,
  FUN: Sparkles,
  HEALTH: HeartPulse,
  GIFTS: Gift,
  OTHER: Receipt,
};

/** The category's chart colour. */
export function categoryColor(category: Category) {
  return `oklch(0.66 0.09 ${CATEGORY_META[category].hue})`;
}

export function CategoryIcon({ category, className, size = "md" }: { category: Category; className?: string; size?: "sm" | "md" }) {
  const Icon = CATEGORY_ICONS[category];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-[oklch(0.93_0.03_var(--h))] text-[oklch(0.42_0.08_var(--h))] dark:bg-[oklch(0.28_0.04_var(--h))] dark:text-[oklch(0.82_0.07_var(--h))]",
        size === "sm" ? "size-7" : "size-10",
        className,
      )}
      style={{ "--h": CATEGORY_META[category].hue } as React.CSSProperties}
    >
      <Icon className={size === "sm" ? "size-3.5" : "size-[18px]"} strokeWidth={1.75} />
    </span>
  );
}
