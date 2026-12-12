"use client";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { useIsDesktop } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils";

/** A dialog on desktop, a bottom sheet on phones. Content scrolls; the footer stays put. */
export function ResponsiveSheet({
  open,
  onOpenChange,
  title,
  children,
  footer,
  className,
  wide,
  onEscapeKeyDown,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  wide?: boolean;
  /** Call `event.preventDefault()` to keep the sheet open, e.g. when Escape should only close a list inside it. */
  onEscapeKeyDown?: (event: KeyboardEvent) => void;
}) {
  const desktop = useIsDesktop();
  if (desktop) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          onEscapeKeyDown={onEscapeKeyDown}
          className={cn(
            "flex max-h-[min(88vh,820px)] flex-col gap-0 overflow-hidden rounded-3xl border border-border bg-card p-0 shadow-soft ring-0",
            wide ? "sm:max-w-xl" : "sm:max-w-md",
            className,
          )}
        >
          <DialogTitle className="px-7 pt-6 font-sans text-[15px] font-medium">{title}</DialogTitle>
          <DialogDescription className="sr-only">{title}</DialogDescription>
          <div className="min-h-0 flex-1 overflow-y-auto px-7 pt-5 pb-6">{children}</div>
          {footer ? <div className="border-t border-border bg-card px-7 py-4">{footer}</div> : null}
        </DialogContent>
      </Dialog>
    );
  }
  return (
    <Drawer open={open} onOpenChange={onOpenChange} repositionInputs={false}>
      <DrawerContent
        onEscapeKeyDown={onEscapeKeyDown}
        className={cn(
          "max-h-[92dvh] rounded-t-[1.75rem] border-border bg-card data-[vaul-drawer-direction=bottom]:max-h-[92dvh]",
          className,
        )}
      >
        <DrawerTitle className="px-5 pt-3 text-center font-sans text-[15px] font-medium">{title}</DrawerTitle>
        <DrawerDescription className="sr-only">{title}</DrawerDescription>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-4 pb-5">{children}</div>
        {footer ? (
          <div className="border-t border-border bg-card px-5 pt-3 pb-[max(env(safe-area-inset-bottom),12px)]">{footer}</div>
        ) : null}
      </DrawerContent>
    </Drawer>
  );
}
