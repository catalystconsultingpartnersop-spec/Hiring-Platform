import Link from "next/link";
import { requireAdmin } from "@/lib/session";
import { rows, type Level } from "@/lib/recruiterList";
import { WriteButton, CopyText } from "./WriteButton";
import { asText, PER_SHEET } from "./text";

export const metadata = { title: "Recruiter list" };
export const maxDuration = 300;
export const dynamic = "force-dynamic";

export default async function RecruiterList({ searchParams }: { searchParams: Promise<{ level?: string }> }) {
  await requireAdmin();
  const level: Level = (await searchParams).level === "beginner" ? "beginner" : "experienced";
  const { rows: list, missing } = await rows(level);
  const ready = list.filter((r) => r.teaser);
  const sheets = Math.ceil(ready.length / PER_SHEET);
  return (
    <div style={{ display: "grid", gap: 16, paddingBlock: "8px 40px", maxWidth: 820 }}>
      <h1 style={{ margin: 0 }}>Recruiter list</h1>
      <p className="muted" style={{ margin: 0 }}>
        A plain list of who&apos;s available, for recruiters you know. No names, no employers, no link to the site. Each person keeps the same number, so when someone asks for &quot;number 18&quot; you can see who it is below.
      </p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <Link className={level === "experienced" ? "btn btn-gold" : "btn btn-ghost"} href="/admin/recruiter-list">
          With experience
        </Link>
        <Link className={level === "beginner" ? "btn btn-gold" : "btn btn-ghost"} href="/admin/recruiter-list?level=beginner">
          Beginners
        </Link>
      </div>
      {missing > 0 && (
        <div className="panel" style={{ display: "grid", gap: 8 }}>
          <span>
            {missing} {missing === 1 ? "person needs" : "people need"} a write-up (new, or their profile changed).
          </span>
          <div>
            <WriteButton level={level} missing={missing} />
          </div>
        </div>
      )}
      {ready.length > 0 && (
        <div className="panel" style={{ display: "grid", gap: 10 }}>
          <strong>
            Send it ({ready.length} {ready.length === 1 ? "person" : "people"})
          </strong>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {Array.from({ length: sheets }, (_, i) => (
              <a key={i} className="btn btn-ghost" href={`/admin/recruiter-list/sheet/${level}-${i + 1}.png`} target="_blank">
                Sheet {i + 1} of {sheets}
              </a>
            ))}
            <CopyText text={asText(ready)} />
          </div>
          <span className="small muted">Open a sheet, then save or share the picture.</span>
        </div>
      )}
      <div style={{ display: "grid", gap: 8 }}>
        <span className="small muted">Only you see the names below.</span>
        {list.map((r) => (
          <div key={r.id} className="panel" style={{ display: "grid", gap: 4 }}>
            <div>
              <strong>#{r.no}</strong> · <Link href={`/admin/candidates/${r.id}`}>{r.name}</Link>
              {r.teaser ? (
                <span className="muted">
                  {" "}
                  · {r.teaser.title}
                  {r.teaser.industry ? ` · ${r.teaser.industry}` : ""}
                  {r.teaser.years ? ` · ${r.teaser.years}` : ""}
                </span>
              ) : (
                <span className="muted"> · no write-up yet</span>
              )}
            </div>
            {r.teaser && <span className="small">{r.teaser.line}</span>}
            <span className="small muted">{[r.pay, r.when, r.where].filter(Boolean).join(" · ")}</span>
          </div>
        ))}
        {!list.length && <p className="muted">No one listed at this level yet.</p>}
      </div>
    </div>
  );
}
