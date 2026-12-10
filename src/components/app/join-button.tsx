"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

export function JoinButton({ code }: { code: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      className="h-12 w-full rounded-full text-[15px]"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const { id } = await api<{ id: string }>(`/api/join/${code}`, { method: "POST" });
          router.push(`/groups/${id}`);
          router.refresh();
        } catch (e) {
          toast.error((e as Error).message);
          setBusy(false);
        }
      }}
    >
      {busy ? "Joining…" : "Join group"}
    </Button>
  );
}
