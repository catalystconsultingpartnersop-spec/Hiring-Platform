import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { byToken, jobCode, noteVisit } from "@/lib/recruiterPortal";
import { bundleById, bundleNotes } from "@/lib/recruiterPitch";
import { recruiterPositions } from "@/lib/recruiterOpenings";

export const dynamic = "force-dynamic";

async function load(token: string, id: string) {
  const p = await byToken(token);
  const b = p ? await bundleById(id) : null;
  if (!p || !b || b.rec !== p.r.key) return null;
  const [notes, jobs] = await Promise.all([bundleNotes(b), recruiterPositions(p.r.key)]);
  return { p, notes, jobs };
}

export async function generateMetadata({ params }: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await params;
  const x = await load(token, id);
  if (!x) return { title: "Not found", robots: { index: false } };
  const t = x.notes.length === 1 ? "Someone for your opening" : `${x.notes.length} people for your openings`;
  return { title: t, robots: { index: false }, openGraph: { title: t } };
}

// Several notes, one after another, each a person for one of their openings.
export default async function BundleView({ params, searchParams }: { params: Promise<{ token: string; id: string }>; searchParams: Promise<{ preview?: string }> }) {
  const { token, id } = await params;
  const x = await load(token, id);
  if (!x) notFound();
  const ua = (await headers()).get("user-agent") ?? "";
  if (!(await searchParams).preview && !/bot|crawl|spider|preview|whatsapp|facebookexternalhit|slack|telegram|skype|googleimageproxy|curl|wget/i.test(ua)) await noteVisit(x.p.r.key);
  return (
    <div className="wrap narrow" style={{ paddingBlock: "36px 60px", display: "grid", gap: 34, maxWidth: 640, fontSize: 17, lineHeight: 1.6 }}>
      {x.notes.map((n, i) => {
        const job = x.jobs.find((j) => j.id === n.positionId);
        const code = job ? jobCode(job) : null;
        return (
          <section key={n.id} style={{ display: "grid", gap: 12, paddingTop: i ? 30 : 0, borderTop: i ? "1px solid var(--line, #e5e7eb)" : "0" }}>
            <span className="small muted">
              For your {job?.title ?? ""} opening{code ? ` · Job ${code}` : ""}
            </span>
            <h2 style={{ margin: 0, fontSize: 26 }}>{n.headline}</h2>
            {n.did && <p style={{ margin: 0 }}>{n.did}</p>}
            {n.whyHim && (
              <p style={{ margin: 0 }}>
                <strong>Why I thought of them for this:</strong> {n.whyHim}
              </p>
            )}
            {n.basics && <p className="small muted" style={{ margin: 0 }}>{n.basics}</p>}
            <Link className="btn btn-gold btn-small" style={{ justifySelf: "start" }} href={`/r/${token}/c/${n.candidateId}?p=${n.positionId}`}>
              See them in full
            </Link>
          </section>
        );
      })}
      <p className="small muted" style={{ margin: 0 }}>
        The first time, you&apos;ll sign a short agreement. After that you&apos;ll have their name, phone and résumé.
      </p>
    </div>
  );
}
