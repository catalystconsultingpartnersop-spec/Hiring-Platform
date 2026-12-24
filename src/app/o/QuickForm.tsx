"use client";

import { useActionState } from "react";
import type { QuickState } from "./actions";

export function QuickForm({ action, business, agreeLabel, button, thanks }: { action: (prev: QuickState, form: FormData) => Promise<QuickState>; business?: boolean; agreeLabel: string; button: string; thanks: string }) {
  const [state, run, busy] = useActionState(action, {});
  if (state.done) return <p className="notice notice-good" role="status" style={{ fontSize: "1.05rem" }}>{thanks}</p>;
  return (
    <form action={run} style={{ display: "grid", gap: 10, marginTop: 16 }}>
      <input className="input" name="name" placeholder="Your full name" autoComplete="name" required />
      {business && <input className="input" name="business" placeholder="Business name" autoComplete="organization" required />}
      <input className="input" name="phone" type="tel" placeholder="Phone" autoComplete="tel" required />
      <input className="input" name="email" type="email" placeholder="Email" autoComplete="email" required />
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden style={{ position: "absolute", left: "-9999px" }} />
      <label style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
        <input type="checkbox" name="agree" required style={{ marginTop: 4 }} />
        <span>{agreeLabel}</span>
      </label>
      {state.error && <p className="notice notice-bad" role="alert">{state.error}</p>}
      <button className="btn btn-gold" type="submit" disabled={busy}>{busy ? "Saving…" : button}</button>
    </form>
  );
}
