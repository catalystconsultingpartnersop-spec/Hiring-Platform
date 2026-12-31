"use client";

import { useActionState, useState } from "react";
import type { JobsState } from "./actions";

export function JobsForm({ action }: { action: (prev: JobsState, form: FormData) => Promise<JobsState> }) {
  const [state, run, busy] = useActionState(action, {});
  const [count, setCount] = useState(1);
  if (state.done)
    return (
      <p className="notice notice-good" role="status" style={{ fontSize: "1.05rem", marginTop: 18 }}>
        Thank you. We have your {state.done === 1 ? "position" : `${state.done} positions`} and we&rsquo;re looking for the right people now.
      </p>
    );
  const box: React.CSSProperties = { display: "grid", gap: 10, padding: 16, border: "1px solid rgba(23,51,45,.14)", borderRadius: 16, background: "#fff" };
  return (
    <form action={run} style={{ display: "grid", gap: 14, marginTop: 20 }}>
      {Array.from({ length: count }, (_, i) => (
        <fieldset key={i} style={{ ...box, margin: 0 }}>
          <legend style={{ fontWeight: 800, padding: "0 6px" }}>{count > 1 ? `Position ${i + 1}` : "The position"}</legend>
          <input className="input" name="title" placeholder="Position, e.g. Office manager" required={i === 0} aria-label="Position" />
          <input className="input" name="location" placeholder="Where, e.g. Brooklyn NY" aria-label="Where" />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <input className="input" name="salary_min" placeholder="Pay from, e.g. 60k" inputMode="numeric" aria-label="Pay from" style={{ minWidth: 0 }} />
            <input className="input" name="salary_max" placeholder="Pay up to, e.g. 75k" inputMode="numeric" aria-label="Pay up to" style={{ minWidth: 0 }} />
          </div>
          <textarea className="input" name="needs" rows={2} maxLength={300} placeholder="What matters most in this person" aria-label="What matters most in this person" />
        </fieldset>
      ))}
      {count < 6 && (
        <button type="button" className="btn btn-ghost" onClick={() => setCount(count + 1)}>
          + Add another position
        </button>
      )}
      <div style={{ ...box }}>
        <strong>Where we reach you</strong>
        <input className="input" name="name" placeholder="Your full name" autoComplete="name" required />
        <input className="input" name="business" placeholder="Business name" autoComplete="organization" required />
        <input className="input" name="phone" type="tel" placeholder="Phone" autoComplete="tel" required />
        <input className="input" name="email" type="email" placeholder="Email" autoComplete="email" required />
      </div>
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden style={{ position: "absolute", left: "-9999px" }} />
      {state.error && <p className="notice notice-bad" role="alert">{state.error}</p>}
      <button className="btn btn-gold" type="submit" disabled={busy}>
        {busy ? "Sending…" : count > 1 ? "Send my positions" : "Send my position"}
      </button>
    </form>
  );
}
