import { db } from "@/lib/db";
import Link from "next/link";
import { requireStaff } from "@/lib/session";
import { greatPairs, skipped, RECRUITERS, recruiter, recruiterPositions, triaged, approvals } from "@/lib/recruiterOpenings";
import { aiMatches } from "@/lib/aiMatch";
import { manualMatches } from "@/lib/openings";
import { hiddenMatches, pairKey } from "@/lib/matchHidden";
import { rows } from "@/lib/recruiterList";
import { Board, type Card } from "./Board";
import { Send } from "./Send";
import { Great } from "./Great";
import { RecruiterTabs } from "../RecruiterTabs";
import { contactFor, portalLink, signedBy, activity } from "@/lib/recruiterPortal";

export const metadata = { title: "Recruiters" };
export const maxDuration = 300;
export const dynamic = "force-dynamic";

// Their posting's link and what it says (we keep both in the opening's description).
const postUrl = (d: string | null) => [...String(d ?? "").matchAll(/https?:\/\/\S+/g)].pop()?.[0] ?? "";
const postText = (d: string | null) =>
  String(d ?? "")
    .replace(/\n*Posted on [^\n]*job board: \S+\s*$/, "")
    .trim()
    .slice(0, 1500);
const k = (n: number | null) => (n ? `$${Math.round(n / 1000)}K` : "");

export default async function RecruiterMatches({ searchParams }: { searchParams: Promise<{ r?: string; v?: string }> }) {
  await requireStaff();
  const sp = await searchParams;
  const r = recruiter(sp.r ?? "") ?? RECRUITERS[0];
  const view = sp.v === "matched" ? "matched" : sp.v === "open" ? "open" : "great";
  const [all, t, ai, ok, hidden, people, contact, signed, events, skip] = await Promise.all([
    recruiterPositions(r.key),
    triaged(r.key),
    aiMatches(),
    approvals(),
    hiddenMatches(),
    rows(),
    contactFor(r.key),
    signedBy(r.key),
    activity(r.key),
    skipped(),
  ]);
  const sentPitch = await (await import("@/lib/recruiterLetters")).sentPairs(r.key);
  const manual = await manualMatches();
  // People who aren't on the site yet: shown in the add box with the reason, so nobody wonders where they went.
  const { data: offSite } = await db().from("candidates").select("id, full_name, status").neq("status", "listed").limit(2000);
  const notYet = (offSite ?? []).map((c) => ({ id: c.id as string, name: (c.full_name as string) ?? "", status: String(c.status ?? "").replace(/_/g, " ") }));
  const chosen = new Set(await greatPairs(r.key));
  const ps = all.filter((p) => !skip[p.id]);
  const gone = all.filter((p) => skip[p.id]).map((p) => ({ id: p.id, title: p.title }));
  const who = new Map(people.rows.map((x) => [x.id, x]));
  const worth = new Set(t?.yes ?? []);
  const cards: Card[] = ps
    .filter((p) => ai[p.id] || (ok[p.id]?.length ?? 0) > 0 || manual[p.id]?.length)
    .map((p) => {
      const m = ai[p.id];
      // Our own picks first (with our reason), then the matching's.
      const mine = (manual[p.id] ?? []).map((x) => ({ id: x.id, fit: "yours", why: x.why, flag: "" }));
      const picks = [...mine, ...(m?.list ?? []).filter((x) => !mine.some((y) => y.id === x.id))]
        .filter((x) => !hidden[pairKey(p.id, x.id)] && who.has(x.id))
        .map((x) => {
          const c = who.get(x.id)!;
          return {
            id: c.id,
            no: c.no,
            name: c.name,
            exp: c.teaser?.exp || c.more.headline || c.role,
            code: c.code,
            where: c.where,
            pay: c.pay,
            fit: x.fit,
            why: x.why,
            flag: x.flag ?? "",
            approved: (ok[p.id] ?? []).includes(c.id),
            pitched: sentPitch.has(`${p.id}:${c.id}`),
          };
        });
      return {
        id: p.id,
        title: p.title,
        url: postUrl(p.description),
        details: postText(p.description),
        meta: [p.location, [k(p.salary_min), p.salary_max !== p.salary_min ? k(p.salary_max) : ""].filter(Boolean).join("–")].filter(Boolean).join(" · "),
        matched: !!m,
        picks,
      };
    })
    .sort((a, b) => Number(b.picks.some((x) => x.fit === "strong")) - Number(a.picks.some((x) => x.fit === "strong")) || b.picks.length - a.picks.length);
  // Only the matches the AI would bet on, not yet answered, newest first.
  const great = ps
    .filter((p) => ai[p.id])
    .flatMap((p) =>
      ai[p.id].list
        .filter((x) => (x.sure || chosen.has(`${p.id}:${x.id}`)) && who.has(x.id) && !hidden[pairKey(p.id, x.id)] && !(ok[p.id] ?? []).includes(x.id))
        .map((x) => {
          const c = who.get(x.id)!;
          return {
            positionId: p.id,
            candidateId: c.id,
            job: p.title,
            url: postUrl(p.description),
            details: postText(p.description),
            jobMeta: [p.location, [k(p.salary_min), p.salary_max !== p.salary_min ? k(p.salary_max) : ""].filter(Boolean).join("–")].filter(Boolean).join(" · "),
            name: c.name,
            no: c.no,
            exp: c.teaser?.exp || c.more.headline || c.role,
            why: x.why,
            flag: x.flag ?? "",
            at: ai[p.id].at,
          };
        }),
    )
    .sort((a, b) => b.at.localeCompare(a.at));
  const approved = cards.reduce((n, c) => n + c.picks.filter((x) => x.approved).length, 0);
  // Everything not matched yet, the ones worth matching first, for Heshy to tick.
  const others = ps
    .filter((p) => !ai[p.id] && !manual[p.id]?.length)
    .map((p) => ({
      id: p.id,
      title: p.title,
      url: postUrl(p.description),
      details: postText(p.description),
      meta: [p.location, [k(p.salary_min), p.salary_max !== p.salary_min ? k(p.salary_max) : ""].filter(Boolean).join("–")].filter(Boolean).join(" · "),
      worth: worth.has(p.id),
    }))
    .sort((a, b) => Number(b.worth) - Number(a.worth));
  const waiting = others.filter((o) => o.worth).length;
  return (
    <div
      style={{
        display: "grid",
        gap: 14,
        paddingBlock: "8px 40px",
        maxWidth: 900,
      }}
    >
      <RecruiterTabs on={r.key} />
      <p className="muted small" style={{ margin: 0 }}>
        {all.length} open jobs on{" "}
        <a href={r.board} target="_blank" rel="noreferrer">
          {r.name}&apos;s board
        </a>
        {t ? ` · ${[...worth].filter((id) => ai[id]).length} of ${worth.size} worth a look checked so far (board read ${new Date(t.at).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" })})` : " · not checked yet"}
      </p>
      <div
        style={{
          display: "flex",
          gap: 0,
          borderBottom: "2px solid var(--line, #e5e7eb)",
        }}
      >
        {(
          [
            ["great", `Great matches (${great.length})`],
            ["matched", `Matched (${cards.length})${approved ? ` · ${approved} approved` : ""}`],
            ["open", `All open jobs (${others.length})`],
          ] as const
        ).map(([v, label]) => (
          <Link
            key={v}
            href={`/admin/recruiter-matches?r=${r.key}&v=${v}`}
            style={{
              padding: "8px 16px",
              fontWeight: 700,
              color: "inherit",
              textDecoration: "none",
              marginBottom: -2,
              borderBottom: view === v ? "3px solid #e6b333" : "3px solid transparent",
              opacity: view === v ? 1 : 0.6,
            }}
          >
            {label}
          </Link>
        ))}
      </div>
      {view === "great" && <Great items={great} notYet={notYet} everyone={people.rows.map((x) => ({ id: x.id, no: x.no, name: x.name, exp: x.teaser?.exp || x.more.headline || x.role }))} jobs={all.map((p) => ({ id: p.id, title: p.title, meta: [p.location, [k(p.salary_min), p.salary_max !== p.salary_min ? k(p.salary_max) : ""].filter(Boolean).join("–")].filter(Boolean).join(" · ") }))} />}
      {view !== "great" && <Board notYet={notYet} everyone={people.rows.map((x) => ({ id: x.id, no: x.no, name: x.name, exp: x.teaser?.exp || x.more.headline || x.role }))} gone={gone} view={view} rec={r.key} name={r.name} cards={cards} others={others} approved={approved} waiting={waiting} checked={!!t} />}
      {view === "matched" && (
        <Send
          rec={r.key}
          name={r.name}
          approved={approved}
          contact={{
            person: contact.person,
            email: contact.email,
            phone: contact.phone,
          }}
          link={portalLink(contact)}
          signed={
            signed
              ? `Agreement signed by ${signed.name}${signed.title ? `, ${signed.title}` : ""} on ${new Date(signed.at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" })}.`
              : ""
          }
          events={events.map((e) => ({ at: e.at, what: e.what }))}
        />
      )}
    </div>
  );
}
