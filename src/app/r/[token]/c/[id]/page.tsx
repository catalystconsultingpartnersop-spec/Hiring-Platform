import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { byToken, groupsFor, introduce, recruiterAgreementText, sentItems, signedBy, UPDATES } from "@/lib/recruiterPortal";
import { recruiterThread, repFor } from "@/lib/ownerMessages";
import { describe } from "@/lib/strengths";
import { refCode } from "@/lib/format";
import { clipOf } from "@/lib/clipInfo";
import { clipChosen, letterFor } from "@/lib/recruiterLetters";
import { Thread } from "@/components/Thread";
import { SignForm, TalkForm, UpdateForm } from "../../Forms";

export const dynamic = "force-dynamic";
export const metadata = { title: "Candidate", robots: { index: false } };

const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York" });

// One candidate on a recruiter's page: sign once, then everything about them, plus talking to the rep who met them.
export default async function RecruiterCandidate({ params, searchParams }: { params: Promise<{ token: string; id: string }>; searchParams: Promise<{ p?: string }> }) {
  const { token, id } = await params;
  const p = await byToken(token);
  if (!p || !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const items = await sentItems(p.r.key);
  const posId = (await searchParams).p ?? Object.keys(items).find((k) => items[k].includes(id)) ?? null;
  if (!Object.values(items).some((ids) => ids.includes(id))) notFound();
  const groups = await groupsFor(p.r.key, items);
  const g = groups.find((x) => x.id === posId) ?? groups.find((x) => x.people.some((y) => y.id === id));
  const teaser = g?.people.find((x) => x.id === id);
  const letter = g ? await letterFor(p.r.key, g.id, id) : null;
  const signed = await signedBy(p.r.key);
  const back = (
    <p className="small" style={{ margin: 0 }}>
      <Link href={`/r/${token}`}>← All candidates for {p.r.name}</Link>
    </p>
  );

  if (!signed)
    return (
      <div className="wrap narrow" style={{ paddingBlock: "28px 60px", display: "grid", gap: 16 }}>
        {back}
        <h1 style={{ margin: 0 }}>
          {refCode(id)} {teaser?.role ?? ""}
        </h1>
        <p style={{ margin: 0 }}>
          Sign our referral agreement once, and you&apos;ll see this candidate&apos;s name, phone, email, résumé and 30-second video, and anyone else we send you. It takes a minute.
        </p>
        <SignForm token={token} company={p.r.name} text={recruiterAgreementText({ company: p.r.name, name: "[your name]", title: "" })} />
      </div>
    );

  const introAt = await introduce(p.r.key, id, g?.id ?? null);
  const [{ data: c }, rep, th, { data: ups }] = await Promise.all([
    db().from("candidates").select("full_name, phone, email, headline, summary, highlights, languages, working_genius, resume_path, application, linkedin_url").eq("id", id).maybeSingle(),
    repFor(id),
    recruiterThread(signed.email, id),
    db().from("activity_log").select("at, details").eq("action", "rec_update").eq("details->>rec", p.r.key).eq("details->>candidate_id", id).order("at", { ascending: false }),
  ]);
  if (!c) notFound();
  const d = describe(c.working_genius as string | null);
  // The clip shows only where we chose to include it.
  const hasClip = !!clipOf(c.application) && (await clipChosen(p.r.key, id));
  const highlights = ((c.highlights as string[] | null) ?? []).filter(Boolean);
  const last = ups?.[0]?.details as { status?: keyof typeof UPDATES; note?: string } | undefined;

  return (
    <div className="wrap narrow" style={{ paddingBlock: "28px 60px", display: "grid", gap: 16 }}>
      {back}
      <div style={{ display: "grid", gap: 4 }}>
        <span className="small muted" style={{ fontWeight: 700 }}>
          {refCode(id)}
          {g ? ` · for your “${g.job}” opening${g.jobCode ? ` (Job ${g.jobCode})` : ""}` : ""}
        </span>
        <h1 style={{ margin: 0 }}>{c.full_name}</h1>
        {c.headline && <p style={{ margin: 0, fontWeight: 700 }}>{c.headline}</p>}
        {teaser && (
          <span className="small" style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 4 }}>
            <span style={{ background: "#fef3c7", color: "#78350f", borderRadius: 6, padding: "2px 8px", fontWeight: 700 }}>{teaser.where}</span>
            {teaser.pay && <span style={{ background: "#f3f4f6", borderRadius: 6, padding: "2px 8px", fontWeight: 700 }}>{teaser.pay}</span>}
            {teaser.checks.map((c) => (
              <span key={c} style={{ background: "#ecfdf5", color: "#065f46", borderRadius: 6, padding: "2px 8px", fontWeight: 700 }}>
                ✓ {c}
              </span>
            ))}
          </span>
        )}
      </div>

      <div className="panel" style={{ display: "grid", gap: 6 }}>
        {c.phone && (
          <span>
            Phone: <a href={`tel:${String(c.phone).replace(/[^\d+]/g, "")}`}>{c.phone}</a>
          </span>
        )}
        <span>
          Email: <a href={`mailto:${c.email}`}>{c.email}</a>
        </span>
        {c.linkedin_url && (
          <span>
            <a href={c.linkedin_url} target="_blank" rel="noreferrer">
              LinkedIn
            </a>
          </span>
        )}
        {c.resume_path || (c.application as Record<string, string> | null)?.clean_resume ? (
          <a className="btn btn-gold btn-small" style={{ justifySelf: "start", marginTop: 4 }} href={`/r/${token}/file/${id}?kind=resume`} target="_blank">
            Open résumé
          </a>
        ) : null}
        <span className="small muted">Introduced to {p.r.name} on {day(introAt)}.</span>
      </div>

      {hasClip && (
        <div style={{ display: "grid", gap: 6 }}>
          <strong>Meet them in 30 seconds</strong>
          <video src={`/r/${token}/file/${id}?kind=video`} poster={`/r/${token}/file/${id}?kind=photo`} controls playsInline preload="none" style={{ width: "100%", maxWidth: 420, borderRadius: 14, background: "#000" }} />
        </div>
      )}

      {letter ? (
        <div className="panel panel-wash" style={{ display: "grid", gap: 6, fontFamily: "Georgia, serif", fontSize: 17, lineHeight: 1.6 }}>
          <span style={{ whiteSpace: "pre-wrap" }}>{letter.body}</span>
          <span style={{ fontStyle: "italic" }}>{letter.sign}</span>
        </div>
      ) : teaser?.why ? (
        <div className="panel panel-wash" style={{ display: "grid", gap: 4 }}>
          <strong>Why we thought of them{g ? ` for “${g.job}”` : ""}</strong>
          <span>{teaser.why}</span>
        </div>
      ) : null}

      {(d || highlights.length > 0 || c.summary) && (
        <div style={{ display: "grid", gap: 8 }}>
          {d && (
            <div>
              <strong>{d.title}</strong>
              <p style={{ margin: "4px 0 0" }}>{d.story}</p>
            </div>
          )}
          {c.summary && <p style={{ margin: 0 }}>{c.summary}</p>}
          {highlights.length > 0 && (
            <ul style={{ margin: 0, paddingLeft: 20 }}>
              {highlights.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div id="talk" className="panel" style={{ display: "grid", gap: 10 }}>
        <strong>Talk to {rep.first}, who met them</strong>
        <span className="small muted">Questions, setting up an interview, anything about this candidate. {rep.first} gets it right away and answers here.</span>
        {th && th.msgs.length > 0 && <Thread msgs={th.msgs} me="owner" />}
        <TalkForm token={token} id={id} rep={rep.first} />
      </div>

      <div className="panel" style={{ display: "grid", gap: 10 }}>
        <strong>Where things stand</strong>
        {last?.status && (
          <span className="small">
            Last update: <strong>{UPDATES[last.status]}</strong>
            {last.note ? ` (${last.note})` : ""}
          </span>
        )}
        <UpdateForm token={token} id={id} options={Object.entries(UPDATES)} />
      </div>
    </div>
  );
}
