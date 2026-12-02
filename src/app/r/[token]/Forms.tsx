"use client";

import { useActionState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { signAgreement, writeUs, tellUs } from "./actions";

export function SignForm({ token, text, company }: { token: string; text: string; company: string }) {
  const [state, action, pending] = useActionState(signAgreement.bind(null, token), null);
  const router = useRouter();
  useEffect(() => {
    if (state?.ok) router.refresh();
  }, [state, router]);
  return (
    <form action={action} className="panel" style={{ display: "grid", gap: 12 }}>
      <pre style={{ whiteSpace: "pre-wrap", fontFamily: "inherit", fontSize: 14, maxHeight: 340, overflow: "auto", margin: 0, padding: 14, background: "var(--wash, #f6f7f9)", borderRadius: 10 }}>{text}</pre>
      <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
        <label className="field">
          <span>Your name</span>
          <input className="input" name="name" required autoComplete="name" />
        </label>
        <label className="field">
          <span>Your title at {company}</span>
          <input className="input" name="title" autoComplete="organization-title" />
        </label>
        <label className="field">
          <span>Email (we&apos;ll send you a copy)</span>
          <input className="input" name="email" type="email" required autoComplete="email" />
        </label>
        <label className="field">
          <span>Type your name to sign</span>
          <input className="input" name="sig" required style={{ fontFamily: "cursive", fontSize: 18 }} />
        </label>
      </div>
      <label style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
        <input type="checkbox" name="agree" required style={{ marginTop: 4 }} />
        <span>I agree to this referral agreement for {company}.</span>
      </label>
      {state?.error && (
        <p className="notice notice-bad" role="alert" style={{ margin: 0 }}>
          {state.error}
        </p>
      )}
      <button className="btn btn-gold" type="submit" disabled={pending} style={{ justifySelf: "start" }}>
        {pending ? "Signing…" : "Sign and see the candidate"}
      </button>
    </form>
  );
}

export function TalkForm({ token, id, rep }: { token: string; id: string; rep: string }) {
  const [state, action, pending] = useActionState(writeUs.bind(null, token, id), null);
  const form = useRef<HTMLFormElement>(null);
  const router = useRouter();
  useEffect(() => {
    if (state?.ok) {
      form.current?.reset();
      router.refresh();
    }
  }, [state, router]);
  return (
    <form ref={form} action={action} style={{ display: "grid", gap: 8 }}>
      <textarea className="textarea" name="text" rows={3} required placeholder={`Write to ${rep}…`} />
      {state?.error && (
        <p className="notice notice-bad" role="alert" style={{ margin: 0 }}>
          {state.error}
        </p>
      )}
      <button className="btn btn-gold" type="submit" disabled={pending} style={{ justifySelf: "start" }}>
        {pending ? "Sending…" : "Send"}
      </button>
    </form>
  );
}

export function UpdateForm({ token, id, options }: { token: string; id: string; options: [string, string][] }) {
  const [state, action, pending] = useActionState(tellUs.bind(null, token, id), null);
  const form = useRef<HTMLFormElement>(null);
  const router = useRouter();
  useEffect(() => {
    if (state?.ok) {
      form.current?.reset();
      router.refresh();
    }
  }, [state, router]);
  return (
    <form ref={form} action={action} style={{ display: "grid", gap: 8 }}>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {options.map(([v, label]) => (
          <label key={v} className="btn btn-ghost btn-small" style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
            <input type="radio" name="status" value={v} required />
            {label}
          </label>
        ))}
      </div>
      <input className="input" name="note" placeholder="Company and start date, or a short note (optional)" />
      {state?.error && (
        <p className="notice notice-bad" role="alert" style={{ margin: 0 }}>
          {state.error}
        </p>
      )}
      <button className="btn btn-ghost btn-small" type="submit" disabled={pending} style={{ justifySelf: "start" }}>
        {pending ? "Saving…" : "Let us know"}
      </button>
    </form>
  );
}
