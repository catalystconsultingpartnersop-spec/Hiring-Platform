import Link from "next/link";
import { requireStaff } from "@/lib/session";
import { RECRUITERS, recruiter, recruiterPositions, approvals, skipped } from "@/lib/recruiterOpenings";
import { editsFor, groupsFor, sentItems } from "@/lib/recruiterPortal";
import { Editor } from "./Editor";

export const dynamic = "force-dynamic";
export const metadata = { title: "Edit their page" };

// The recruiter's page as they will read it, every word editable, before it's sent.
export default async function EditPage({ searchParams }: { searchParams: Promise<{ r?: string }> }) {
  await requireStaff();
  const r = recruiter((await searchParams).r ?? "") ?? RECRUITERS[0];
  const [ps, ok, skip, sent, ed] = await Promise.all([recruiterPositions(r.key), approvals(), skipped(), sentItems(r.key), editsFor(r.key)]);
  // Everything approved now, plus what they already have.
  const items = Object.fromEntries(ps.filter((p) => !skip[p.id]).map((p) => [p.id, [...new Set([...(sent[p.id] ?? []), ...(ok[p.id] ?? [])])]]));
  const groups = await groupsFor(r.key, items);
  return (
    <div style={{ display: "grid", gap: 14, maxWidth: 860 }}>
      <p className="small" style={{ margin: 0 }}>
        <Link href={`/admin/recruiter-matches?r=${r.key}&v=matched`}>← Back to {r.name}</Link>
      </p>
      <h1 style={{ margin: 0 }}>What {r.name} will read</h1>
      <p className="muted" style={{ margin: 0 }}>
        Change any word. Add a note on top and a comment on anyone. What you save here is exactly what they see, on the sheet and on their page.
      </p>
      {groups.length ? <Editor rec={r.key} name={r.name} note={ed.note ?? ""} groups={groups.map((g) => ({ id: g.id, job: g.job, jobCode: g.jobCode, people: g.people.map((x) => ({ id: x.id, code: x.code, role: x.role, why: x.why, exp: x.exp, comment: x.comment })) }))} /> : <p className="muted">Approve someone first.</p>}
    </div>
  );
}
