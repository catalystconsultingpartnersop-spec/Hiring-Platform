import { db } from "@/lib/db";
import { waitingList } from "@/lib/reachOut";
import { requireStaff } from "@/lib/session";
import { callEmailFor } from "@/lib/callAccounts";
import { giveWaiting, markReached } from "./reachActions";
import { WaitingCall } from "./WaitingCall";

const waited = (iso: string) => {
  const h = Math.floor((Date.now() - Date.parse(iso)) / 3600e3);
  if (h < 1) return "just now";
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"}`;
  const d = Math.floor(h / 24);
  return `${d} day${d === 1 ? "" : "s"}`;
};

// People who signed up and are waiting for their rep to reach out.
// A rep sees their own; Heshy and managers see everyone's.
export async function ReachOutList() {
  const me = await requireStaff();
  const rows = await waitingList(me.manager ? null : me.id);
  const { data: staff } = await db().from("staff").select("id, full_name, active").eq("active", true);
  const people = ((staff ?? []) as { id: string; full_name: string | null }[]).filter((s) => s.full_name);
  const name = (id: string | null) => people.find((p) => p.id === id)?.full_name ?? "No rep";
  const callEmail = me.id ? await callEmailFor({ id: me.id, email: me.email }) : "";
  return (
    <section id="reach-out" style={{ scrollMarginTop: 16 }}>
      <div className="page-head" style={{ paddingBottom: 6 }}>
        <h1 style={{ fontSize: 24 }}>Waiting for you to reach out</h1>
        <p>
          People who signed up and are waiting for a call. Start a recorded call, or send them a link to pick a time, so the call is
          recorded and their profile gets written. Busy? Give them to another rep.
        </p>
      </div>
      {!rows.length ? (
        <p className="muted">Nobody&rsquo;s waiting.</p>
      ) : (
        <div style={{ display: "grid", gap: 10 }}>
          {rows.map((r) => {
            const old = Date.now() - Date.parse(r.at) > 48 * 3600e3;
            return (
              <div key={r.id} className="panel" style={{ display: "flex", justifyContent: "space-between", gap: 14, flexWrap: "wrap", alignItems: "center", borderLeft: `4px solid ${old ? "var(--rust, #c0502b)" : "var(--gold, #f2b300)"}` }}>
                <div style={{ minWidth: 0 }}>
                  <a href={`/admin/candidates/${r.id}`}>
                    <b>{r.name}</b>
                  </a>{" "}
                  <span className={`tag ${old ? "tag-bad" : ""}`}>Waiting {waited(r.at)}</span>
                  {me.manager && <span className="small muted"> · {name(r.repId)}</span>}
                  <div className="small" style={{ marginTop: 4 }}>
                    {r.phone && <a href={`tel:${r.phone}`}>{r.phone}</a>}
                    {r.phone && r.email && " · "}
                    {r.email && <a href={`mailto:${r.email}`}>{r.email}</a>}
                  </div>
                  {r.looking && <div className="small muted" style={{ marginTop: 2 }}>Looking for: {r.looking.slice(0, 140)}</div>}
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  <WaitingCall candidateId={r.id} first={r.name.split(" ")[0]} callEmail={callEmail} />
                  <form action={markReached.bind(null, r.id)}>
                    <button className="btn btn-small btn-ghost" type="submit" title="Take them off this list (for example, you already spoke)">
                      Done
                    </button>
                  </form>
                  <form action={giveWaiting.bind(null, r.id)} style={{ display: "flex", gap: 6 }}>
                    <select className="select" name="rep" required defaultValue="" style={{ padding: "4px 8px", fontSize: 14 }} aria-label="Give to">
                      <option value="" disabled>
                        Give to…
                      </option>
                      {people
                        .filter((p) => p.id !== r.repId)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.full_name}
                          </option>
                        ))}
                    </select>
                    <button className="btn btn-small btn-ghost" type="submit">
                      Give
                    </button>
                  </form>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
