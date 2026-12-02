import { createHash } from "crypto";
import { db } from "./db";
import { getSetting, setSetting } from "./settings";
import { askAI } from "./callDraft";
import { memoryOf } from "./memory";
import { clipOf } from "./clipInfo";
import { profileOf, TRAITS } from "./strengths";

function strengthsOf(raw: string | null) {
  const p = profileOf(raw);
  return p.primary.map((l) => TRAITS[l].label).join(" + ");
}

// A plain, unbranded list of our listed candidates for recruiter friends: what they do,
// how long, pay, availability. No names, no employers, no link to the site.
// Each candidate keeps the same number for good, so "number 18" always means the same person.

export type Level = "experienced" | "beginner";
export type Teaser = { title: string; industry: string; years: string; hook: string; exp?: string; mine?: boolean; did?: string[]; skills?: string[]; line?: string; sig: string };
export type Row = {
  id: string;
  no: number;
  name: string; // admin page only, never on the sheet
  level: string | null;
  role: string;
  strengths: string; // top two from the Strengths Assessment, for choosing (never on the sheet)
  teaser: Teaser | null;
  fresh: boolean;
  clip: boolean; // has a 30-second clip
  code: string; // the six letters, strongest first (choosing only)
  more: { headline: string; phone: string; email: string; rep: string; listed: string; highlights: string[] }; // for Heshy when ticked, never on the sheet
  pay: string;
  when: string;
  where: string;
  langs: string;
};

const NUM_KEY = "recruiter_numbers";
const TEASE_KEY = "recruiter_teasers";

const money = (n: number) => (n >= 1000 ? `$${Math.round(n / 1000)}k` : `$${n}`);
function payOf(min: number | null, max: number | null) {
  if (min && max && max !== min) return `${money(min)}–${money(max)}`;
  if (min || max) return money((min || max)!);
  return "Pay: open";
}
const HOURS: Record<string, string> = { full: "Full-time", part: "Part-time", either: "Full or part-time" };
const MODE: Record<string, string> = { "on-site": "On-site", hybrid: "Hybrid", remote: "Remote", flexible: "Flexible" };

type Cand = Record<string, unknown> & {
  id: string;
  full_name: string;
  level: string | null;
  application: Record<string, string> | null;
  updated_at: string;
};

async function listed(ids?: string[]): Promise<Cand[]> {
  let q = db().from("candidates").select("*").eq("status", "listed");
  if (ids) q = q.in("id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
  const { data } = await q.order("listed_at", { ascending: true });
  return (data ?? []) as Cand[];
}

async function numbers(ids: string[]) {
  const map = await getSetting<Record<string, number>>(NUM_KEY, {});
  let next = Math.max(0, ...Object.values(map)) + 1;
  let changed = false;
  for (const id of ids)
    if (!map[id]) {
      map[id] = next++;
      changed = true;
    }
  if (changed) await setSetting(NUM_KEY, map);
  return map;
}

// What the write-up is based on; when this changes, the write-up is redone.
function source(c: Cand) {
  const a = c.application ?? {};
  const m = memoryOf(c as never);
  return [
    `Role: ${c.role_category ?? ""}${(c.also_roles as string[] | null)?.length ? ` (also: ${(c.also_roles as string[]).join(", ")})` : ""}`,
    `Industry: ${c.industry ?? ""}${(c.also_industries as string[] | null)?.length ? ` (also: ${(c.also_industries as string[]).join(", ")})` : ""}`,
    `Level: ${c.level ?? ""}`,
    `Headline: ${c.headline ?? ""}`,
    `Summary: ${c.summary ?? ""}`,
    `Highlights: ${((c.highlights as string[] | null) ?? []).join(" | ")}`,
    `Memory card: ${m.hook} | ${m.bullets.join(" | ")}`,
    `Full profile: ${String(c.full_profile ?? "").slice(0, 6000)}`,
    `Rep's line: ${c.rep_word ?? ""}`,
    `Team notes: ${String(c.admin_notes ?? "").slice(0, 2000)}`,
    `What they're looking for: ${a.looking_for ?? a.lookingFor ?? ""}`,
  ].join("\n");
}
const sigOf = (s: string) => createHash("sha1").update("v3" + s).digest("hex").slice(0, 12);

export async function rows(ids?: string[]): Promise<{ rows: Row[]; missing: number }> {
  const cs = await listed(ids);
  const nums = await numbers(cs.map((c) => c.id));
  const teasers = await getSetting<Record<string, Teaser>>(TEASE_KEY, {});
  const { data: staff } = await db().from("staff").select("id, full_name, email");
  const repName = new Map((staff ?? []).map((x) => [x.id as string, ((x.full_name as string | null) || (x.email as string)).split(" ")[0]]));
  let missing = 0;
  const out = cs.map((c) => {
    const t = teasers[c.id];
    const fresh = t && (t.mine || t.sig === sigOf(source(c))) ? t : null;
    if (!fresh) missing++;
    const a = c.application ?? {};
    return {
      id: c.id,
      no: nums[c.id],
      name: c.full_name,
      level: c.level,
      role: [c.role_category, c.industry].filter(Boolean).join(" · ") as string,
      strengths: strengthsOf(c.working_genius as string | null),
      teaser: t?.hook ? t : null,
      fresh: !!fresh,
      clip: !!clipOf(c.application),
      code: String(c.working_genius ?? "").toUpperCase().replace(/[^WIDGET]/g, "").slice(0, 6),
      more: {
        headline: String(c.headline ?? ""),
        phone: String(c.phone ?? ""),
        email: String(c.email ?? ""),
        rep: repName.get(String(c.added_by ?? "")) ?? "",
        listed: c.listed_at ? new Date(String(c.listed_at)).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" }) : "",
        highlights: ((c.highlights as string[] | null) ?? []).slice(0, 3),
      },
      pay: payOf(c.salary_min as number | null, c.salary_max as number | null),
      when: [a.available ? `Starts ${a.available}` : "", HOURS[a.hours ?? ""] ?? ""].filter(Boolean).join(" · ") || "Available now",
      where: `Based in ${(c.location_region as string | null) || "(ask)"}${MODE[(c.work_mode as string) ?? ""] ? ` · ${MODE[c.work_mode as string]}` : ""}`,
      langs: ((c.languages as string[] | null) ?? []).join(", "),
    };
  });
  out.sort((x, y) => x.no - y.no);
  return { rows: out, missing };
}

async function writeOne(c: Cand, words = ""): Promise<Teaser | null> {
  const src = source(c);
  const prompt = `Write a teaser for one candidate on a list we send to recruiters. It must make a recruiter want this person in a glance. Few words, all signal.

Rules:
- Never include the person's name, any employer or company name, school, or anything that identifies them. Describe past employers generically ("a building supplier").
- Only state what the information supports. Don't invent numbers, years or tools.
- No fluff ("dynamic", "passionate", "hard-working", "team player").

Reply with only JSON:
{"title":"the role, 2-4 words, e.g. Customer service rep","industry":"1-2 words, e.g. Construction","years":"e.g. 6 yrs, or '' if unclear","exp":"for us, not the recruiter: their actual experience and for how long, max 12 words, e.g. '8 yrs account management at a construction supplier'","hook":"ONE line, max 10 words: their strongest concrete proof, e.g. 'Ran the phones for a 60-call-a-day supply house' or 'Grew a new store to $1.5M a year'"}

${words ? `IMPORTANT: Heshy wrote what he wants it to say. Build the hook from HIS words, not from the profile: keep every point he made, in his order, only tightened for a recruiter. The hook may run up to 20 words for this. Don't fall back to the old wording.\nHis words:\n${words}\n\n` : ""}What we know:\n${src}`;
  try {
    const { text } = await askAI(prompt);
    const j = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
    const s = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
    return {
      title: s(j.title, 40) || String(c.role_category ?? ""),
      industry: s(j.industry, 40) || String(c.industry ?? ""),
      years: s(j.years, 20),
      hook: s(j.hook, words ? 160 : 90),
      exp: s(j.exp, 110),
      sig: sigOf(src),
    };
  } catch {
    return null;
  }
}

// Write (or redo) the write-ups that are missing or out of date, a few at a time.
export async function writeMissing(ids: string[], max = 20) {
  const cs = await listed(ids);
  const teasers = await getSetting<Record<string, Teaser>>(TEASE_KEY, {});
  const todo = cs.filter((c) => !teasers[c.id]?.mine && teasers[c.id]?.sig !== sigOf(source(c))).slice(0, max);
  for (let i = 0; i < todo.length; i += 5) {
    const done = await Promise.all(todo.slice(i, i + 5).map(async (c) => [c.id, await writeOne(c)] as const));
    const cur = await getSetting<Record<string, Teaser>>(TEASE_KEY, {});
    for (const [id, t] of done) if (t) cur[id] = t;
    await setSetting(TEASE_KEY, cur);
  }
  return todo.length;
}

// Heshy's own change to one teaser: his exact words, or a rewrite built on them. Either way it stays his.
export async function editTeaser(id: string, how: "exact" | "rewrite", words: string, title?: string) {
  const [c] = await listed([id]);
  if (!c) return null;
  const cur = (await getSetting<Record<string, Teaser>>(TEASE_KEY, {}))[id];
  let t: Teaser | null;
  if (how === "exact") {
    t = { title: (title || cur?.title || String(c.role_category ?? "")).slice(0, 40), industry: cur?.industry ?? String(c.industry ?? ""), years: cur?.years ?? "", exp: cur?.exp, hook: words.trim().slice(0, 160), sig: sigOf(source(c)) };
  } else {
    t = await writeOne(c, words.trim().slice(0, 600));
    if (t && title) t.title = title.slice(0, 40);
  }
  if (!t) return null;
  t.mine = true;
  const all = await getSetting<Record<string, Teaser>>(TEASE_KEY, {});
  all[id] = t;
  await setSetting(TEASE_KEY, all);
  // Heshy's words become their headline on the site too, where business owners browse.
  // The old one is kept, and a hand-written headline is never rewritten by the system.
  const app = (c.application ?? {}) as Record<string, string>;
  if (t.hook && t.hook !== c.headline) {
    await db()
      .from("candidates")
      .update({ headline: t.hook.slice(0, 140), application: { ...app, headline_before: String(c.headline ?? "") } })
      .eq("id", id);
    const { clearCatalog } = await import("./catalog");
    clearCatalog();
    const { logActivity } = await import("./db");
    await logActivity("heshy", "headline_from_teaser", { candidate_id: id, before: c.headline, after: t.hook });
  }
  return t;
}
