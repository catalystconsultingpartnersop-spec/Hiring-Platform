"use client";

import { useState, useTransition } from "react";
import { sendCandidateReminder, startCallNow } from "@/app/admin/actions";
import { CallReady } from "@/components/CallReady";

// Reaching out always goes through a recorded call: start one now, or send a link to pick a time.
export function WaitingCall({ candidateId, first, callEmail }: { candidateId: string; first: string; callEmail: string }) {
  const [call, setCall] = useState<{ link?: string; emailed?: boolean; error?: string } | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (call?.link)
    return (
      <div style={{ flexBasis: "100%" }}>
        <CallReady link={call.link} first={first} callEmail={callEmail} emailed={call.emailed} candidateId={candidateId} />
      </div>
    );
  return (
    <>
      <button type="button" className="btn btn-small btn-gold" disabled={pending} onClick={() => start(async () => setCall(await startCallNow(candidateId, true)))}>
        {pending ? "Starting…" : "Start a call now"}
      </button>
      <button
        type="button"
        className="btn btn-small btn-ghost"
        disabled={pending || !!sent}
        onClick={() =>
          start(async () => {
            const r = await sendCandidateReminder(candidateId, "book");
            setSent(r.error ? r.error : "Time link sent");
          })
        }
      >
        {sent ?? "Send a time link"}
      </button>
      {call?.error && <span className="small" style={{ color: "var(--rust)" }}>{call.error}</span>}
    </>
  );
}
