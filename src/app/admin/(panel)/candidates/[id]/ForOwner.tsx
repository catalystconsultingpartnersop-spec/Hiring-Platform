"use client";

import { useActionState, useEffect } from "react";
import { workForOwner, type ForOwnerState } from "./forOwner";

// "Work this for an owner": the rep takes the hiring steps for a business owner who
// asked them to, and the owner is kept posted by email. Owners already connected to
// this candidate are one tap; a new owner needs an email (and a name, if we don't know them).
export function ForOwner({ candidateId, first, owners }: { candidateId: string; first: string; owners: { email: string; label: string }[] }) {
  const [state, run, busy] = useActionState<ForOwnerState, FormData>(workForOwner.bind(null, candidateId), {});
  useEffect(() => {
    if (state.go) window.location.assign(state.go);
  }, [state.go]);
  return (
    <details style={{ marginTop: 12 }}>
      <summary style={{ cursor: "pointer", fontWeight: 700 }}>Work {first} for a business owner</summary>
      <p className="small muted" style={{ margin: "6px 0 10px" }}>
        The owner asked you to set things up? Do it here. You take the steps on their page, they get an email at each one, and they can step in whenever they like.
      </p>
      {owners.length > 0 && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
          {owners.map((o) => (
            <form key={o.email} action={run}>
              <input type="hidden" name="email" value={o.email} />
              <button className="btn btn-small" type="submit" disabled={busy}>
                Work it for {o.label}
              </button>
            </form>
          ))}
        </div>
      )}
      <form action={run} style={{ display: "grid", gap: 8, maxWidth: 420 }}>
        <input className="input" name="email" type="email" placeholder="Owner’s email" required />
        <input className="input" name="name" placeholder="Owner’s name" />
        <input className="input" name="company" placeholder="Business name" />
        <input className="input" name="phone" type="tel" placeholder="Phone (optional)" />
        {state.error && <p className="notice notice-bad" role="alert">{state.error}</p>}
        <button className="btn btn-gold btn-small" type="submit" disabled={busy}>
          {busy ? "Starting…" : "Start"}
        </button>
      </form>
    </details>
  );
}
