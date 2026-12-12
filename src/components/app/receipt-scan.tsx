"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { LoaderCircle, ReceiptText, ScanLine, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { prepareReceipt } from "@/lib/image";
import { cn } from "@/lib/utils";
import type { ReceiptDraftDTO } from "@/shared/contracts";
import { NOT_A_RECEIPT } from "@/shared/receipt";

/** Reads one receipt at a time; starting another stops the one before. `read` gives null when there's nothing to fill in, and `problem` says why. */
export function useReceiptReader(open: boolean) {
  const [reading, setReading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);

  // Closing the sheet stops a read that's still going.
  useEffect(() => {
    if (open) return () => request.current?.abort();
  }, [open]);

  async function read(files: File[], groupId: string): Promise<ReceiptDraftDTO | null> {
    request.current?.abort();
    const current = new AbortController();
    request.current = current;
    setProblem(null);
    setReading(true);
    try {
      if (files.length > 1) throw new Error("One receipt at a time");
      const body = new FormData();
      body.set("groupId", groupId);
      body.set("file", await prepareReceipt(files[0]));
      const draft = await api<ReceiptDraftDTO>("/api/receipts/extract", { body, signal: current.signal });
      if (!draft.isReceipt) throw new Error(NOT_A_RECEIPT);
      return current.signal.aborted ? null : draft;
    } catch (e) {
      if (!current.signal.aborted) setProblem((e as Error).message);
      return null;
    } finally {
      if (request.current === current) setReading(false);
    }
  }

  return { reading, problem, read, cancel: () => request.current?.abort() };
}

/** Takes files pasted or dropped anywhere on the page, so a near miss doesn't make the browser leave the form to open the file. */
export function useIncomingFiles(enabled: boolean, onFiles: (files: File[]) => void) {
  const [dragging, setDragging] = useState(false);
  const receive = useEffectEvent(onFiles);

  useEffect(() => {
    if (!enabled) return;
    const onPaste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])];
      const text = e.clipboardData?.getData("text/plain");
      // Cells copied from a spreadsheet bring a picture of themselves, but it's their text you're pasting. A copied file can bring its name.
      if (!files.length || (text && text !== files[0].name)) return;
      e.preventDefault();
      receive(files);
    };
    const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes("Files");
    const onDragOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      setDragging(true);
    };
    const onDragLeave = (e: DragEvent) => {
      // Moving between elements also fires this; only leaving the window has nothing to move to.
      if (!e.relatedTarget) setDragging(false);
    };
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      setDragging(false);
      const files = [...(e.dataTransfer?.files ?? [])];
      if (files.length) receive(files);
    };
    document.addEventListener("paste", onPaste);
    document.addEventListener("dragover", onDragOver);
    document.addEventListener("dragleave", onDragLeave);
    document.addEventListener("drop", onDrop);
    return () => {
      document.removeEventListener("paste", onPaste);
      document.removeEventListener("dragover", onDragOver);
      document.removeEventListener("dragleave", onDragLeave);
      document.removeEventListener("drop", onDrop);
    };
  }, [enabled]);

  return dragging;
}

/** The Scan receipt button, and what came of it. */
export function ReceiptScan({
  reading,
  dragging,
  filled,
  messages,
  onFiles,
  onCancel,
}: {
  reading: boolean;
  dragging: boolean;
  /** Whether a receipt has filled in the form. */
  filled: boolean;
  messages: string[];
  onFiles: (files: File[]) => void;
  onCancel: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-2.5 rounded-2xl border border-dashed border-transparent text-center transition-colors",
        dragging && "border-brass bg-brass-soft py-3",
      )}
    >
      <input
        ref={input}
        type="file"
        accept="image/*,application/pdf"
        hidden
        aria-label="Receipt photo or PDF"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          // So choosing the same file again still counts as a change.
          e.target.value = "";
          if (files.length) onFiles(files);
        }}
      />
      {reading ? (
        <Button type="button" variant="outline" className="h-9 rounded-full px-4" onClick={onCancel}>
          Cancel
        </Button>
      ) : (
        <Button type="button" variant="outline" className="h-9 rounded-full px-4" onClick={() => input.current?.click()}>
          <ScanLine />
          {filled ? "Scan again" : "Scan receipt"}
        </Button>
      )}
      <div
        role="status"
        className={cn("flex w-full flex-col items-center gap-2.5 text-xs text-muted-foreground", reading && "order-first")}
      >
        {dragging ? (
          <p>Drop it to read it</p>
        ) : reading ? (
          <p className="flex items-center gap-1.5">
            <LoaderCircle className="size-3.5 animate-spin" />
            Reading…
          </p>
        ) : filled ? (
          <p className="flex items-center gap-1.5 rounded-full bg-brass-soft px-3 py-1 text-foreground">
            <ReceiptText className="size-3.5 text-brass" />
            From receipt — check before saving
          </p>
        ) : messages.length ? null : (
          <p>Photo, screenshot or PDF. Google reads it; Evenly doesn’t keep it.</p>
        )}
        {!reading && messages.length ? (
          <ul className="w-full space-y-1.5 rounded-xl bg-owe-soft px-4 py-3 text-left text-[13px] text-owe">
            {messages.map((message) => (
              <li key={message} className="flex gap-2">
                <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
                <span className="min-w-0 break-words">{message}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
