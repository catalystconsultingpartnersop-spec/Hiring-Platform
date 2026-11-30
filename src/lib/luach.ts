import { db, logActivity } from "./db";
import type { Position } from "./matching";
import { ROLE_LIST } from "./writingHelp";

// Hiring ads from a community paper (the Luach HaTzibur): read page by page, each ad
// becomes a private opening with the owner's contact, and the usual matching runs.
// Nothing is sent to anyone from here; a person still presses send on each note.

export type HiringAd = {
  title: string;
  company: string;
  location: string;
  phone: string;
  email: string;
  contact_name: string;
  hours: string;
  pay: string;
  description: string;
};

const MODELS = ["claude-sonnet-5-5", "claude-sonnet-4-5"];

export async function readAdsFromPage(image: string): Promise<{ ads: HiringAd[]; error?: string }> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return { ads: [], error: "The AI key isn't set up yet." };
  const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(image);
  if (!m) return { ads: [], error: "That page didn't come through." };
  const prompt = `This is one page of a community classifieds paper. Find every ad where a business is HIRING someone (help wanted, "looking for", "now hiring", "seeking", in English, Yiddish or Hebrew).
Skip ads from people looking for work, and anything that isn't a job.

For each hiring ad, reply with only a JSON array (empty [] if none). Write every field in English. Use "" when the ad doesn't say. Never guess a phone or email.
[{"title":"the job, e.g. Bookkeeper (closest of: ${ROLE_LIST.join(", ")} when it fits)","company":"business name or type, e.g. Boro Park accounting office","location":"area/city","phone":"as printed","email":"as printed","contact_name":"","hours":"e.g. Full-time","pay":"as printed","description":"1-2 sentences on the job, in English"}]`;
  let last = "";
  for (const model of MODELS) {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model,
        max_tokens: 4000,
        messages: [{ role: "user", content: [{ type: "image", source: { type: "base64", media_type: m[1], data: m[2] } }, { type: "text", text: prompt }] }],
      }),
    });
    if (r.ok) {
      const j = (await r.json()) as { content: { text?: string }[] };
      const raw = j.content.map((x) => x.text ?? "").join("");
      try {
        const arr = JSON.parse(raw.slice(raw.indexOf("["), raw.lastIndexOf("]") + 1)) as Record<string, unknown>[];
        const s = (v: unknown, n = 300) => String(v ?? "").trim().slice(0, n);
        const ads = arr
          .map((a) => ({ title: s(a.title, 200), company: s(a.company), location: s(a.location), phone: s(a.phone, 40), email: s(a.email, 120).toLowerCase(), contact_name: s(a.contact_name, 80), hours: s(a.hours, 60), pay: s(a.pay, 80), description: s(a.description, 1000) }))
          .filter((a) => a.title.length >= 3 && (a.phone || a.email));
        return { ads };
      } catch {
        return { ads: [] };
      }
    }
    last = `${r.status}`;
    if (r.status !== 404 && r.status !== 400) break;
  }
  return { ads: [], error: `The AI didn't answer (${last}).` };
}

const digits = (p: string) => p.replace(/\D/g, "").slice(-10);
export const adKey = (a: HiringAd) => `${a.title.toLowerCase().replace(/[^a-z]+/g, " ").trim()}|${digits(a.phone) || a.email}`;

// Already on our list? (same job + same phone or email, still open)
export async function knownAdKeys(): Promise<Set<string>> {
  const { data } = await db().from("positions").select("id, title, contact_email, source").eq("status", "open").like("source", "luach:%");
  return new Set((data ?? []).map((p) => String(p.source).slice(6)));
}

export async function addAds(ads: HiringAd[], by: string): Promise<Position[]> {
  const known = await knownAdKeys();
  const { saveOpeningPhone } = await import("./openings");
  const out: Position[] = [];
  for (const a of ads.slice(0, 60)) {
    const key = adKey(a);
    if (known.has(key)) continue;
    known.add(key);
    const extra = [a.hours, a.pay && `Pay: ${a.pay}`, a.phone && `Phone: ${a.phone}`].filter(Boolean).join(" · ");
    const { data, error } = await db()
      .from("positions")
      .insert({
        title: a.title,
        company: a.company || null,
        location: a.location || null,
        contact_name: a.contact_name || null,
        contact_email: a.email || null,
        description: [a.description, extra].filter(Boolean).join("\n").slice(0, 4000) || null,
        source: `luach:${key}`.slice(0, 200),
        status: "open",
        added_by: by,
      })
      .select("*")
      .single();
    if (error || !data) continue;
    const p = data as Position;
    if (a.phone) await saveOpeningPhone(p.id, a.phone);
    out.push(p);
  }
  if (out.length) await logActivity(by, "luach_import", { added: out.length, ids: out.map((p) => p.id) });
  return out;
}
