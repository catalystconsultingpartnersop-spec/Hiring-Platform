import { currentStaff } from "@/lib/session";
import { recruiter, recruiterPositions, approvals } from "@/lib/recruiterOpenings";
import { groupsFor } from "@/lib/recruiterPortal";
import { sheetImage } from "@/lib/recruiterSheet";

// Heshy's preview of what's approved for a recruiter right now.
export async function GET(req: Request, ctx: { params: Promise<{ file: string }> }) {
  if (!(await currentStaff())) return new Response("Not found", { status: 404 });
  const m = /^([a-z]+)-(\d+)\.png$/.exec((await ctx.params).file);
  const r = m ? recruiter(m[1]) : null;
  if (!m || !r) return new Response("Not found", { status: 404 });
  const [ps, ok] = await Promise.all([recruiterPositions(r.key), approvals()]);
  const items = Object.fromEntries(ps.map((p) => [p.id, ok[p.id] ?? []]));
  return sheetImage(r, await groupsFor(r.key, items), Number(m[2]), new URL(req.url).origin, "Tap anyone who looks interesting to see them in full.");
}
