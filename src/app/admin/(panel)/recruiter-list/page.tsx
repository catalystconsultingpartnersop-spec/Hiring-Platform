import { requireAdmin } from "@/lib/session";
import { rows } from "@/lib/recruiterList";
import { Picker } from "./Picker";
import { RecruiterTabs } from "../RecruiterTabs";

export const metadata = { title: "Recruiters" };
export const maxDuration = 300;
export const dynamic = "force-dynamic";

export default async function RecruiterList() {
  await requireAdmin();
  const { rows: list } = await rows();
  return (
    <div style={{ display: "grid", gap: 14, paddingBlock: "8px 40px", maxWidth: 860 }}>
      <RecruiterTabs on="list" />
      <p className="muted" style={{ margin: 0 }}>
        A sheet of teasers not tied to any opening. Tick who goes on it, one or all of them. Recruiters see a short teaser and a number, never a name.
      </p>
      <Picker rows={list} />
    </div>
  );
}
