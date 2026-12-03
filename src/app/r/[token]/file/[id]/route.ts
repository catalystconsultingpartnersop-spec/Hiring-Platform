import { NextResponse } from "next/server";
import { clipPath } from "@/lib/clipInfo";
import { db } from "@/lib/db";
import { byToken, sentItems, signedBy } from "@/lib/recruiterPortal";

// The 30-second video, its picture, or the résumé, for a recruiter who signed, and only for candidates we sent them.
export async function GET(req: Request, ctx: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await ctx.params;
  const p = await byToken(token);
  if (!p || !/^[0-9a-f-]{36}$/i.test(id) || !(await signedBy(p.r.key))) return new NextResponse("Not found", { status: 404 });
  const sent = Object.values(await sentItems(p.r.key)).some((ids) => ids.includes(id));
  if (!sent) return new NextResponse("Not found", { status: 404 });
  const kind = new URL(req.url).searchParams.get("kind");
  if (kind === "resume") {
    const { data: c } = await db().from("candidates").select("full_name, resume_path, application").eq("id", id).maybeSingle();
    const who = (c?.full_name ?? "").replace(/[^\p{L}\p{N} .'-]/gu, "").trim() || "Candidate";
    const app = (c?.application ?? {}) as Record<string, string>;
    let pdf: Buffer | null = null;
    let type = "application/pdf";
    let ext = "pdf";
    if (app.clean_resume && app.owner_resume === "clean") {
      const { cleanResumePdf } = await import("@/lib/cleanResumePdf");
      pdf = Buffer.from(await cleanResumePdf(app.clean_resume));
    } else if (c?.resume_path) {
      const { data } = await db().storage.from("resumes").download(c.resume_path);
      if (data) {
        const raw = Buffer.from(await data.arrayBuffer());
        if (/\.docx$/i.test(c.resume_path)) {
          const { wordResumeToPdf } = await import("@/lib/resumePdf");
          const { brandName } = await import("@/lib/format");
          pdf = await wordResumeToPdf(raw, `${who} - Resume`, brandName())
            .then((b) => Buffer.from(b))
            .catch(() => {
              ext = "docx";
              type = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
              return raw;
            });
        } else {
          pdf = raw;
          ext = (c.resume_path.split(".").pop() ?? "pdf").toLowerCase();
          if (ext !== "pdf") type = ext === "docx" ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : ext === "doc" ? "application/msword" : "application/octet-stream";
        }
      }
    }
    if (!pdf) return new NextResponse("No résumé", { status: 404 });
    const filename = `${who} - Resume.${ext}`;
    return new NextResponse(new Uint8Array(pdf), { headers: { "Content-Type": type, "Content-Disposition": `${ext === "pdf" ? "inline" : "attachment"}; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`, "Cache-Control": "private, no-store" } });
  }
  const k = kind === "photo" ? "photo" : "video";
  const { clipChosen } = await import("@/lib/recruiterLetters");
  if (!(await clipChosen(p.r.key, id))) return new NextResponse("Not found", { status: 404 });
  const { data } = await db().storage.from("resumes").download(clipPath(id, k));
  if (!data) return new NextResponse("Not found", { status: 404 });
  const buf = Buffer.from(await data.arrayBuffer());
  const base = { "Content-Type": k === "video" ? "video/mp4" : "image/jpeg", "Accept-Ranges": "bytes", "Cache-Control": "private, max-age=3600" };
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (m && (m[1] || m[2])) {
    const start = m[1] ? Number(m[1]) : Math.max(0, buf.length - Number(m[2]));
    const end = m[1] && m[2] ? Math.min(Number(m[2]), buf.length - 1) : buf.length - 1;
    if (start > end || start >= buf.length) return new NextResponse(null, { status: 416, headers: { "Content-Range": `bytes */${buf.length}` } });
    return new NextResponse(buf.subarray(start, end + 1), { status: 206, headers: { ...base, "Content-Range": `bytes ${start}-${end}/${buf.length}`, "Content-Length": String(end - start + 1) } });
  }
  return new NextResponse(buf, { headers: { ...base, "Content-Length": String(buf.length) } });
}
