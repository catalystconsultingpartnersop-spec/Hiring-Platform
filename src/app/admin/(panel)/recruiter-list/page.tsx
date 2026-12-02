import { requireAdmin } from "@/lib/session";
import { rows } from "@/lib/recruiterList";
import { Picker } from "./Picker";

export const metadata = { title: "Recruiter list" };
export const maxDuration = 300;
export const dynamic = "force-dynamic";

export default async function RecruiterList() {
  await requireAdmin();
  const { rows: list } = await rows();
  return (
    <div style={{ display: "grid", gap: 14, paddingBlock: "8px 40px", maxWidth: 860 }}>
      <h1 style={{ margin: 0 }}>Recruiter list</h1>
      <p className="muted" style={{ margin: 0 }}>
        Tick who goes on the sheet, one or all of them. Recruiters see a short teaser and a number, never a name.
      </p>
      <Picker rows={list} />
    </div>
  );
}
