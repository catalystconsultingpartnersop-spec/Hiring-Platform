"use client";

import { useActionState } from "react";
import { sendIntroduction, signPartnerAgreement, type PartnerState } from "../partnerActions";

export function SignForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<PartnerState, FormData>(signPartnerAgreement.bind(null, token), {});
  return (
    <form action={action} style={{ display: "grid", gap: 10, marginTop: 18, borderTop: "1px solid var(--line)", paddingTop: 16 }}>
      <label className="field">
        <span>Type your full name to sign</span>
        <input className="input" name="name" required autoComplete="name" />
      </label>
      <div className="grid-2">
        <label className="field">
          <span>Your email</span>
          <input className="input" name="email" type="email" required autoComplete="email" />
        </label>
        <label className="field">
          <span>Your phone (optional)</span>
          <input className="input" name="phone" type="tel" autoComplete="tel" />
        </label>
      </div>
      <label className="field">
        <span>How should we pay you? (optional)</span>
        <input className="input" name="pay" placeholder="Zelle to my phone number" />
      </label>
      <label className="small" style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
        <input type="checkbox" name="agree" required style={{ marginTop: 3 }} /> I&rsquo;ve read this and I agree.
      </label>
      {state.error && <p className="notice notice-bad small">{state.error}</p>}
      <button className="btn btn-gold" type="submit" disabled={pending} style={{ justifySelf: "start" }}>
        {pending ? "One moment…" : "Sign and open my page"}
      </button>
    </form>
  );
}

export function IntroForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<PartnerState, FormData>(sendIntroduction.bind(null, token), {});
  // After a send the form comes back empty, ready for the next one.
  const v = (k: string) => (state.ok ? "" : (state.fields?.[k] ?? ""));
  return (
    <form action={action} key={state.ok ? `sent-${state.ok}` : "form"} className="panel" style={{ display: "grid", gap: 12 }}>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: "absolute", left: "-9999px" }} />
      {state.ok && (
        <p className="notice notice-good small" role="status">
          {state.known ? (
            <>
              <strong>Thank you.</strong> We already know {state.ok}, so this one doesn&rsquo;t count as your introduction. We&rsquo;ll still look after them.
            </>
          ) : (
            <>
              <strong>Got it.</strong> {state.ok} is with our team now. It&rsquo;s in your list now.
            </>
          )}
        </p>
      )}
      <h3 style={{ margin: 0, fontSize: 16 }}>The business owner</h3>
      <div className="grid-2">
        <label className="field">
          <span>Owner&rsquo;s name</span>
          <input className="input" name="name" required defaultValue={v("name")} />
        </label>
        <label className="field">
          <span>Business</span>
          <input className="input" name="business" required defaultValue={v("business")} />
        </label>
        <label className="field">
          <span>Best phone number</span>
          <input className="input" name="phone" type="tel" required defaultValue={v("phone")} />
        </label>
        <label className="field">
          <span>Email (optional)</span>
          <input className="input" name="email" type="email" defaultValue={v("email")} />
        </label>
      </div>
      <label className="small" style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
        <input type="checkbox" name="expected" required style={{ marginTop: 3 }} /> The owner knows we&rsquo;ll be in touch.
      </label>
      <h3 style={{ margin: "6px 0 0", fontSize: 16 }}>The job</h3>
      <p className="small muted" style={{ margin: "-6px 0 0" }}>Only the position is needed. Anything else you know helps us find the right person sooner.</p>
      <div className="grid-2">
        <label className="field">
          <span>Position</span>
          <input className="input" name="role" required defaultValue={v("role")} placeholder="Office manager" />
        </label>
        <label className="field">
          <span>Job location</span>
          <input className="input" name="location" defaultValue={v("location")} placeholder="Brooklyn, NY" />
        </label>
        <label className="field">
          <span>Full time or part time</span>
          <select className="input" name="hours" defaultValue={v("hours")}>
            <option value="">Not sure</option>
            <option value="full">Full time</option>
            <option value="part">Part time</option>
          </select>
        </label>
        <label className="field">
          <span>Remote, on site or hybrid</span>
          <select className="input" name="mode" defaultValue={v("mode")}>
            <option value="">Not sure</option>
            <option value="on-site">On site</option>
            <option value="hybrid">Hybrid</option>
            <option value="remote">Remote</option>
          </select>
        </label>
        <label className="field">
          <span>Level</span>
          <select className="input" name="level" defaultValue={v("level")}>
            <option value="">Not sure</option>
            <option value="beginner">Beginner</option>
            <option value="experienced">Experienced</option>
            <option value="senior">Senior</option>
          </select>
        </label>
        <label className="field">
          <span>Industry</span>
          <input className="input" name="industry" defaultValue={v("industry")} placeholder="Healthcare" />
        </label>
        <label className="field">
          <span>Start date</span>
          <input className="input" name="starts" defaultValue={v("starts")} placeholder="As soon as possible" />
        </label>
        <label className="field">
          <span>Salary</span>
          <input className="input" name="salary" defaultValue={v("salary")} placeholder="$60k to $70k" />
        </label>
      </div>
      <label className="field">
        <span>Job description</span>
        <textarea className="input" name="description" rows={5} defaultValue={v("description")} placeholder="What the person will do day to day, and anything the owner said matters to them." />
      </label>
      {state.error && <p className="notice notice-bad small">{state.error}</p>}
      <button className="btn btn-gold" type="submit" disabled={pending} style={{ justifySelf: "start" }}>
        {pending ? "Sending…" : "Send to the team"}
      </button>
    </form>
  );
}
