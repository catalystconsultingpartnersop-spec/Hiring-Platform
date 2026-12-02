"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { writeTeasers } from "./actions";

export function WriteButton({ level, missing }: { level: "experienced" | "beginner"; missing: number }) {
  const [pending, start] = useTransition();
  const [left, setLeft] = useState(missing);
  const router = useRouter();
  if (!left) return null;
  return (
    <button
      type="button"
      className="btn btn-gold"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const n = await writeTeasers(level);
          setLeft((x) => Math.max(0, x - n));
          router.refresh();
        })
      }
    >
      {pending ? "Writing… (about a minute)" : `Write the ${left} missing write-up${left === 1 ? "" : "s"}`}
    </button>
  );
}

export function CopyText({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-ghost"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 2000);
        } catch {}
      }}
    >
      {done ? "Copied" : "Copy as text (for WhatsApp)"}
    </button>
  );
}
