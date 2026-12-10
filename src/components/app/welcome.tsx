"use client";

import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LogoMark } from "@/components/brand/logo";
import { firstName } from "./avatar";
import { useAppActions } from "./app-actions";

export function Welcome({ name }: { name: string }) {
  const { openGroup } = useAppActions();
  return (
    <div className="rise mx-auto flex max-w-md flex-col items-center gap-6 py-16 text-center md:py-24">
      <LogoMark className="size-14" />
      <div className="space-y-3">
        <h1 className="display text-5xl">Welcome, {firstName(name)}</h1>
        <p className="text-muted-foreground">Start a group for your home, a trip, or anything you share.</p>
      </div>
      <Button onClick={() => openGroup()} className="h-11 rounded-full px-6 text-[15px]">
        <Plus /> New group
      </Button>
      <p className="text-xs text-muted-foreground">Got an invite link? Open it to join.</p>
    </div>
  );
}
