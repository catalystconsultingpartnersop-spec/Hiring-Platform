import { NextResponse } from "next/server";
import { byToken } from "@/lib/recruiterPortal";
import { lettersPdf, packetById, packetLink } from "@/lib/recruiterLetters";

// The same letters as one PDF, every page in one file.
export async function GET(_: Request, ctx: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await ctx.params;
  const p = await byToken(token);
  const k = p ? await packetById(id) : null;
  if (!p || !k || k.rec !== p.r.key || !k.pages.length) return new NextResponse("Not found", { status: 404 });
  const pdf = await lettersPdf(k, await packetLink(k));
  return new NextResponse(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="The Candidate Collection - ${p.r.name}.pdf"`, "Cache-Control": "private, no-store" } });
}
