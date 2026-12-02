import Link from "next/link";
import { notFound } from "next/navigation";
import { openJob } from "@/lib/jobApply";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const j = await openJob((await params).id);
  return j ? { title: `Open position: ${j.title}`, description: [j.meta, "Apply in a couple of minutes."].filter(Boolean).join(" · ") } : { title: "Open position" };
}

// One opening, shared from a post. Apply goes straight into our usual application, tied to this job.
export default async function JobPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ applied?: string }> }) {
  const j = await openJob((await params).id);
  if (!j) notFound();
  const applied = (await searchParams).applied === "1";
  return (
    <div className="wrap narrow" style={{ paddingBlock: "28px 60px", display: "grid", gap: 18 }}>
      <span className="small muted" style={{ fontWeight: 700 }}>
        Open position
      </span>
      <h1 style={{ margin: 0 }}>{j.title}</h1>
      {j.meta && <p style={{ margin: 0, fontWeight: 700 }}>{j.meta}</p>}
      {j.lines.length > 0 && (
        <div className="panel" style={{ display: "grid", gap: 8 }}>
          <strong>Do you have the personality for this?</strong>
          {j.lines.map((l) => (
            <span key={l}>✓ {l}</span>
          ))}
        </div>
      )}
      {applied ? (
        <div className="panel panel-wash" style={{ display: "grid", gap: 6 }}>
          <strong>You applied for this job.</strong>
          <span>We&apos;ll be in touch about it. Your own page shows where things stand.</span>
          <div>
            <Link className="btn btn-ghost" href="/me">
              Go to my page
            </Link>
          </div>
        </div>
      ) : (
        <>
          <p style={{ margin: 0 }}>
            Tell us a little about yourself. It takes a couple of minutes. The company&apos;s name is shared once you&apos;re a match.
          </p>
          <div>
            <Link className="btn btn-gold" href={`/apply?job=${j.id}`}>
              Apply for this job
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
