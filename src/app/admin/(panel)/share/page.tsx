import type { Metadata } from "next";
import { KitPicker } from "@/components/ShareTools";
import { db } from "@/lib/db";
import { siteUrl } from "@/lib/format";
import { requireStaff } from "@/lib/session";
import { candidateKits, ownerKits, refSlug, shelf } from "@/lib/shareKit";
import { joinedKits } from "@/lib/joined";
import { deletePoster, setPosterHidden, setPosterLabel } from "./shelf";
import { NetworkerLink } from "./NetworkerLink";
import { CopyLink } from "./CopyLink";

export const metadata: Metadata = { title: "Share kit" };

export default async function ShareKit() {
  const me = await requireStaff();
  const admin = me.role === "admin";
  // Each person's link carries their name, so we know who brought each owner in.
  const ref = me.id ? refSlug(me.name.split(" ")[0] || me.email.split("@")[0]) : "";
  const owner = await shelf(ownerKits(ref));
  const cand = await shelf(candidateKits(ref));
  const fresh = await joinedKits(ref).catch(() => []);
  const { data: owners } = ref ? await db().from("owners").select("id").eq("referred_by", ref) : { data: null };
  const { data: candidates } = !admin && me.id ? await db().from("candidates").select("id").eq("added_by", me.id) : { data: null };
  // Everyone who agreed on a quick link: a rep sees their own, the admin sees all.
  const { data: quickRows } = await db().from("activity_log").select("at, action, details").in("action", ["owner_quick_agreed", "candidate_quick_confirmed"]).order("at", { ascending: false }).limit(200);
  const quick = ((quickRows ?? []) as { at: string; action: string; details: Record<string, string> }[]).filter((q) => admin || (me.id && q.details?.rep_id === me.id));
  return (
    <div style={{ paddingBottom: 48 }}>
      <div className="page-head" style={{ paddingBottom: 8 }}>
        <h1>Share kit</h1>
        <p>
          One picture, one short message, your link. On your phone, tap &ldquo;Share&rdquo; and pick the person.
          {ref && " Your links carry your name, so the people who join through them are credited to you."}
        </p>
      </div>

      <nav aria-label="Sections" style={{ display: "flex", flexWrap: "wrap", gap: 8, margin: "4px 0 20px" }}>
        <a className="btn btn-small btn-ghost" href="#owners">For business owners</a>
        <a className="btn btn-small btn-ghost" href="#joined">Just joined{fresh.length ? ` (${fresh.length})` : ""}</a>
        <a className="btn btn-small btn-ghost" href="#candidates">For candidates</a>
      </nav>

      {ref && (
        <section className="panel" style={{ margin: "8px 0 16px", display: "grid", gap: 16 }}>
          <h2 style={{ fontSize: 19, margin: 0 }}>Plain links</h2>
          <CopyLink label="For someone looking for work" hint="Just a link, no big picture. They sign up and pick a time. Credited to you." link={`${siteUrl()}/j/${ref}`} />
          <CopyLink label="For a business owner" hint="Just a link, no big picture. They land on the home page. Credited to you." link={`${siteUrl()}/b/${ref}`} />
        </section>
      )}
      {ref && (
        <section className="panel" style={{ margin: "8px 0 28px", display: "grid", gap: 16 }}>
          <h2 style={{ fontSize: 19, margin: 0 }}>Quick confirm links</h2>
          <CopyLink label="For a business owner with open jobs" hint="One page, no sign-in: they type in their open positions. Every rep gets the new-job email and it shows in Matches." link={`${siteUrl()}/n/${ref}`} />
          <CopyLink label="For a business owner" hint="One paragraph: they agree to the fee before you send anyone. You get an email when they agree." link={`${siteUrl()}/o/${ref}`} />
          <CopyLink label="For a candidate asking about a job" hint="One paragraph: they confirm we represent them. Send it before you name the company. You get an email when they confirm." link={`${siteUrl()}/ok/${ref}`} />
          <div>
            <strong>Who agreed{admin ? "" : " on your links"}</strong>
            {quick.length === 0 ? (
              <p className="small muted" style={{ margin: "4px 0 0" }}>Nobody yet. They show here the moment they agree.</p>
            ) : (
              <ul style={{ listStyle: "none", padding: 0, margin: "6px 0 0", display: "grid", gap: 8 }}>
                {quick.map((q, i) => (
                  <li key={i} style={{ borderTop: "1px solid rgba(23,33,58,.12)", paddingTop: 8 }}>
                    <strong>{q.details.name}</strong>
                    {q.details.business ? `, ${q.details.business}` : ""} · {q.action === "owner_quick_agreed" ? "Business owner" : "Candidate"}
                    <br />
                    <span className="small muted">
                      {q.details.phone} · {q.details.email} · {new Date(q.at).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                      {admin ? ` · ${q.details.rep}'s link` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}
      <h2 id="candidates" style={{ fontSize: 24, margin: "16px 0 6px", scrollMarginTop: 16 }}>
        Posters to attract candidates
      </h2>
      <p className="small muted" style={{ margin: "0 0 16px" }}>
        Pick a picture and send it to your network. Candidates who sign up through your link are added as yours
        {candidates?.length ? ` (${candidates.length} so far)` : ""}.
      </p>
      <KitPicker
        kits={cand.shown}
        removed={me.manager ? cand.removed : []}
        setHidden={me.manager ? setPosterHidden : undefined}
        setLabel={me.manager ? setPosterLabel : undefined}
        setDeleted={me.manager ? deletePoster : undefined}
      />

      <h2 id="owners" style={{ fontSize: 24, margin: "48px 0 6px", scrollMarginTop: 16 }}>
        Posters to attract business owners
      </h2>
      <p className="small muted" style={{ margin: "0 0 16px" }}>
        Know someone who owns a business? Pick a picture and send it
        {owners?.length ? `. ${owners.length} owner${owners.length === 1 ? " has" : "s have"} joined through you so far` : ""}.
      </p>
      <KitPicker
        kits={owner.shown}
        removed={me.manager ? owner.removed : []}
        setHidden={me.manager ? setPosterHidden : undefined}
        setLabel={me.manager ? setPosterLabel : undefined}
        setDeleted={me.manager ? deletePoster : undefined}
      />
      <h2 id="joined" style={{ fontSize: 24, margin: "48px 0 6px", scrollMarginTop: 16 }}>
        Just joined
      </h2>
      <p className="small muted" style={{ margin: "0 0 16px" }}>
        A fresh poster for each candidate who joined in the last two weeks, made automatically. No names, only what&rsquo;s
        already on their public card. Each link opens that candidate&rsquo;s card. They drop off here after two weeks.
      </p>
      {fresh.length ? <KitPicker kits={fresh} /> : <p className="panel panel-wash">No one new in the last two weeks. The next candidate who&rsquo;s listed shows up here.</p>}
      {admin && (
        <section className="panel" style={{ marginTop: 32 }}>
          <h2 style={{ fontSize: 19, margin: 0 }}>Give the kit to a networker</h2>
          <p className="small muted" style={{ margin: "6px 0 12px" }}>
            Type their name to make their own page. Send them the page link. They get the picture, the message and a link
            tagged with their name, so you can see which owners came from them on the Clients page.
          </p>
          <NetworkerLink base={`${siteUrl()}/share`} />
        </section>
      )}
    </div>
  );
}
