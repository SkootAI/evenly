import { categoryColor } from "./category-icon";
import type { Category } from "@/shared/categories";

/** A thin ring of category slices. Server-rendered SVG. */
export function CategoryDonut({
  items,
  size = 168,
  children,
}: {
  items: { category: Category; totalMinor: number }[];
  size?: number;
  children?: React.ReactNode;
}) {
  const total = items.reduce((a, b) => a + b.totalMinor, 0);
  const r = 15.5;
  const c = 2 * Math.PI * r;
  const gap = items.length > 1 ? 0.8 : 0;
  let offset = 0;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg viewBox="0 0 36 36" className="size-full -rotate-90">
        <circle cx="18" cy="18" r={r} fill="none" className="stroke-muted" strokeWidth="2.2" />
        {total > 0
          ? items.map((it) => {
              const len = (it.totalMinor / total) * c;
              const dash = Math.max(0, len - gap);
              const el = (
                <circle
                  key={it.category}
                  cx="18"
                  cy="18"
                  r={r}
                  fill="none"
                  stroke={categoryColor(it.category)}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeDasharray={`${dash} ${c - dash}`}
                  strokeDashoffset={-offset}
                />
              );
              offset += len;
              return el;
            })
          : null}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}
