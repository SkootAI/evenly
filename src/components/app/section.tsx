import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export function Section({
  title,
  href,
  action,
  children,
  className,
}: {
  title: string;
  href?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("space-y-3", className)}>
      <div className="flex items-center justify-between">
        <h2 className="eyebrow">{title}</h2>
        {href ? (
          <Link href={href} className="flex items-center text-xs text-muted-foreground hover:text-foreground">
            All <ChevronRight className="size-3.5" />
          </Link>
        ) : (
          action
        )}
      </div>
      {children}
    </section>
  );
}

export function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("rounded-3xl border border-border bg-card shadow-soft", className)}>{children}</div>;
}

export function Empty({ title, children, icon }: { title: string; children?: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
      {icon}
      <p className="display text-2xl">{title}</p>
      {children ? <div className="max-w-xs text-sm text-muted-foreground">{children}</div> : null}
    </div>
  );
}
