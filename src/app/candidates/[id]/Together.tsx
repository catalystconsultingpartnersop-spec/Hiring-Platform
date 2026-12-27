import { CopyLink } from "@/app/admin/(panel)/share/CopyLink";
import type { StepDone } from "@/lib/actFor";
import { dateShort, teamUrl } from "@/lib/format";

// Shown to a rep who is working this candidate for the owner.
export function ActingBar({ ownerName, company, first, agreed, quickLink, candidateId }: { ownerName: string; company: string; first: string; agreed: boolean; quickLink: string; candidateId: string }) {
  return (
    <div className="notice notice-gold" role="status" style={{ display: "grid", gap: 10 }}>
      <div>
        <strong>
          You&rsquo;re working this for {company || ownerName}
          {company && ownerName ? ` (${ownerName})` : ""}.
        </strong>{" "}
        This is their page. Every step you take here is emailed to them, and they can step in at any point. Paying and
        signing stay with them.
      </div>
      {!agreed && (
        <div>
          <strong>They haven&rsquo;t agreed to the fee yet.</strong> Send them your one-paragraph link when the moment is right:
          <div style={{ marginTop: 6 }}>
            <CopyLink label="" hint="" link={quickLink} />
          </div>
        </div>
      )}
      <form action="/act/stop" method="get">
        <input type="hidden" name="to" value={`${teamUrl()}/admin/candidates/${candidateId}`} />
        <button className="btn btn-small" type="submit">
          Done, back to {first}&rsquo;s page in the back office
        </button>
      </form>
    </div>
  );
}

// Who did what so far: the owner, the rep for them, or the candidate. So nobody repeats a step.
export function StepsList({ steps, viewer }: { steps: StepDone[]; viewer: "owner" | "rep" }) {
  if (!steps.length) return null;
  const who = (s: StepDone) =>
    s.by === "candidate" ? s.who : s.by === "rep" ? (viewer === "rep" ? `${s.who} (for the owner)` : `${s.who}, for you`) : viewer === "owner" ? "You" : "The owner";
  return (
    <section style={{ margin: "18px 0", border: "1px solid rgba(23,33,58,.14)", borderRadius: 16, padding: "14px 18px" }}>
      <h2 style={{ fontSize: "1.05rem", margin: "0 0 8px" }}>Done so far</h2>
      <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 6 }}>
        {steps.map((s, i) => (
          <li key={i} style={{ display: "flex", gap: 10, alignItems: "baseline" }}>
            <span aria-hidden style={{ color: "var(--moss)", fontWeight: 700, flex: "none" }}>✓</span>
            <span>
              <strong>{s.text}</strong> <span className="small muted">· {who(s)} · {dateShort(s.at)}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
