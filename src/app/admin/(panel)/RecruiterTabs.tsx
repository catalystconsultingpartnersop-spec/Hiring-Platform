import Link from "next/link";
import { RECRUITERS } from "@/lib/recruiterOpenings";

// One place for recruiters: each recruiter's openings with our matches, plus the general teaser list.
export function RecruiterTabs({ on }: { on: string }) {
  return (
    <div style={{ display: "grid", gap: 10 }}>
      <div>
        <h1 style={{ margin: 0 }}>Recruiters</h1>
        <p className="muted" style={{ margin: "2px 0 0" }}>
          Recruiters&apos; job openings, matched to our candidates. Separate from Matches, which is our own listings.
        </p>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {RECRUITERS.map((x) => (
          <Link key={x.key} className={x.key === on ? "btn btn-gold btn-small" : "btn btn-ghost btn-small"} href={`/admin/recruiter-matches?r=${x.key}`}>
            {x.name}&apos;s openings
          </Link>
        ))}
        <Link className={on === "list" ? "btn btn-gold btn-small" : "btn btn-ghost btn-small"} href="/admin/recruiter-list">
          General teaser list
        </Link>
      </div>
    </div>
  );
}
