import Link from "next/link";
import { requireStaff } from "@/lib/session";
import { LuachReader } from "./LuachReader";

export const metadata = { title: "Hiring ads from the Luach" };
export const maxDuration = 300;

export default async function Luach() {
  await requireStaff();
  return (
    <div style={{ display: "grid", gap: 14, paddingBlock: "8px 40px", maxWidth: 760 }}>
      <Link href="/admin/matches" className="small muted">
        Matches
      </Link>
      <h1 style={{ margin: 0 }}>Hiring ads from the Luach</h1>
      <p className="muted" style={{ margin: 0 }}>
        Drop in this week&apos;s Luach HaTzibur. We find every business that&apos;s hiring and add them to Matches, where we find who fits. Nothing is sent to anyone from here.
      </p>
      <LuachReader />
    </div>
  );
}
