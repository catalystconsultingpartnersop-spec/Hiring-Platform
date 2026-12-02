"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { changeTeaser } from "./actions";

// Change what the sheet says about one person: keep your exact words, or let it rewrite around them.
export function TeaserEdit({ id, title, hook }: { id: string; title: string; hook: string }) {
  const [open, setOpen] = useState(false);
  const [t, setT] = useState(title);
  const [w, setW] = useState(hook);
  const [pending, start] = useTransition();
  const [err, setErr] = useState("");
  const router = useRouter();
  const go = (how: "exact" | "rewrite") =>
    start(async () => {
      setErr("");
      // On a rewrite, the role is only kept if you changed it yourself; otherwise it can follow your words.
      const r = await changeTeaser(id, how, w, how === "rewrite" && t === title ? "" : t);
      if (!r) return setErr(how === "rewrite" ? "The rewrite didn't come back. Try again, or use your words as they are." : "That didn't save. Try again.");
      if (how === "rewrite" && r.hook === hook) return setErr("It came back the same. Use my words to keep exactly what you typed.");
      setW(r.hook);
      setT(r.title);
      setOpen(false);
      router.refresh();
    });
  if (!open)
    return (
      <button type="button" className="small" style={{ background: "none", border: 0, padding: 0, color: "var(--navy, #14213d)", textDecoration: "underline", cursor: "pointer" }} onClick={() => setOpen(true)}>
        ✎ change
      </button>
    );
  return (
    <span style={{ display: "grid", gap: 6, width: "100%", marginTop: 4 }}>
      <input className="input" value={t} onChange={(e) => setT(e.target.value)} maxLength={40} placeholder="Role" />
      <textarea className="input" rows={2} value={w} onChange={(e) => setW(e.target.value)} maxLength={600} placeholder="What it should say, in your words" />
      <span style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" className="btn btn-gold btn-small" disabled={pending || !w.trim()} onClick={() => go("exact")}>
          {pending ? "Saving…" : "Use my words"}
        </button>
        <button type="button" className="btn btn-ghost btn-small" disabled={pending || !w.trim()} onClick={() => go("rewrite")}>
          {pending ? "Rewriting…" : "Rewrite it from my words"}
        </button>
        <button type="button" className="btn btn-ghost btn-small" disabled={pending} onClick={() => setOpen(false)}>
          Cancel
        </button>
      </span>
      {err && <span className="small" style={{ color: "#b91c1c" }}>{err}</span>}
    </span>
  );
}
