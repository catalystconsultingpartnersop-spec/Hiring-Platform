import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { byToken, editsFor, groupsFor, noteVisit, sentItems, signedBy } from "@/lib/recruiterPortal";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }) {
  const p = await byToken((await params).token);
  if (!p) return { title: "Not found", robots: { index: false } };
  const img = `/r/${p.c.token}/sheet/1.png`;
  return { title: `Candidates for ${p.r.name}`, description: "Met and interviewed. Tap anyone to see them in full.", robots: { index: false }, openGraph: { images: [img] }, twitter: { card: "summary_large_image", images: [img] } };
}

// A recruiter's own page: the openings we matched, with our candidates (no names until they sign).
export default async function RecruiterPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const p = await byToken(token);
  if (!p) notFound();
  const [groups, signed] = await Promise.all([sentItems(p.r.key).then((it) => groupsFor(p.r.key, it)), signedBy(p.r.key)]);
  const note = (await editsFor(p.r.key)).note ?? "";
  // Link previews (WhatsApp, email scanners) aren't the recruiter looking.
  const ua = (await headers()).get("user-agent") ?? "";
  if (!/bot|crawl|spider|preview|whatsapp|facebookexternalhit|slack|telegram|skype|googleimageproxy|curl|wget/i.test(ua)) await noteVisit(p.r.key);
  return (
    <div className="wrap" style={{ paddingBlock: "28px 60px", display: "grid", gap: 18, maxWidth: 900 }}>
      <div style={{ display: "grid", gap: 4 }}>
        <span className="small muted" style={{ fontWeight: 700 }}>
          Prepared for {p.r.name}
        </span>
        <h1 style={{ margin: 0 }}>{(() => { const n = new Set(groups.flatMap((g) => g.people.map((x) => x.id))).size; return n ? `${n === 1 ? "1 person" : `${n} people`} for your open roles` : "Candidates for your open roles"; })()}</h1>
        <p className="muted" style={{ margin: 0 }}>
          Every candidate here was met and interviewed by our team. Tap anyone who looks interesting to see their name, résumé and a 30-second video.
          {signed ? "" : " You'll sign our referral agreement once, the first time."}
        </p>
      </div>
      {note && groups.length > 0 && <p style={{ margin: 0, borderLeft: "4px solid #f2b705", paddingLeft: 14, whiteSpace: "pre-wrap", fontSize: 17 }}>{note}</p>}
      {groups.length === 0 && <div className="panel">Nothing here yet. We&apos;ll add candidates as we match them.</div>}
      {groups.map((g) => (
        <div key={g.id} className="panel" style={{ display: "grid", gap: 12 }}>
          <div>
            <span className="small muted" style={{ fontWeight: 700 }}>
              Your opening{g.jobCode ? ` · Job ${g.jobCode}` : ""}{g.people.length > 1 ? ` · ${g.people.length} candidates` : ""}
            </span>
            <h2 style={{ margin: "2px 0 0", fontSize: 22 }}>{g.job}</h2>
            {g.jobMeta && <span className="muted">{g.jobMeta}</span>}
          </div>
          {g.people.map((x) => (
            <Link key={x.id} href={`/r/${token}/c/${x.id}?p=${g.id}`} className="rec-person" style={{ display: "grid", gap: 6, padding: 14, border: "1.5px solid var(--line, #e5e7eb)", borderRadius: 14, color: "inherit", textDecoration: "none" }}>
              <span style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                <strong style={{ background: "#f2b705", color: "#111827", borderRadius: 8, padding: "1px 9px" }}>{x.code}</strong>
                <strong style={{ fontSize: 19 }}>{x.role}</strong>
              </span>
              {x.exp && <span style={{ fontWeight: 700 }}>{x.exp}</span>}
              <span className="small" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <span style={{ background: "#fef3c7", color: "#78350f", borderRadius: 6, padding: "2px 8px", fontWeight: 700 }}>{x.where}</span>
                {x.pay && <span style={{ background: "#f3f4f6", borderRadius: 6, padding: "2px 8px", fontWeight: 700 }}>{x.pay}</span>}
              </span>
              {x.why && <span style={{ fontWeight: 700 }}>{x.why}</span>}
              {x.comment && <span style={{ background: "#fffbeb", borderLeft: "3px solid #f2b705", borderRadius: 4, padding: "6px 10px" }}>{x.comment}</span>}
              {x.checks.length > 0 && (
                <span className="small" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {x.checks.map((c) => (
                    <span key={c} style={{ background: "#ecfdf5", color: "#065f46", borderRadius: 6, padding: "2px 8px", fontWeight: 700 }}>
                      ✓ {c}
                    </span>
                  ))}
                </span>
              )}
              <span className="btn btn-gold btn-small" style={{ justifySelf: "start" }}>
                See this candidate
              </span>
            </Link>
          ))}
        </div>
      ))}
    </div>
  );
}
