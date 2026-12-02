import { byToken, groupsFor, sentItems } from "@/lib/recruiterPortal";
import { sheetImage } from "@/lib/recruiterSheet";

// The picture of what we sent: the email shows it and WhatsApp previews it. No names.
export async function GET(req: Request, ctx: { params: Promise<{ token: string; n: string }> }) {
  const { token, n } = await ctx.params;
  const p = await byToken(token);
  if (!p) return new Response("Not found", { status: 404 });
  const groups = await groupsFor(p.r.key, await sentItems(p.r.key));
  if (!groups.length) return new Response("Not found", { status: 404 });
  return sheetImage(p.r, groups, Number(n.replace(/\.png$/, "")) || 1, new URL(req.url).origin, "See anyone in full at the link we sent: name, résumé and a 30-second video.");
}
