import { createHash } from "crypto";
import { db } from "./db";
import { getSetting, setSetting } from "./settings";
import { askAI } from "./callDraft";
import { memoryOf } from "./memory";

// A plain, unbranded list of our listed candidates for recruiter friends: what they do,
// how long, pay, availability. No names, no employers, no link to the site.
// Each candidate keeps the same number for good, so "number 18" always means the same person.

export type Level = "experienced" | "beginner";
export type Teaser = { title: string; industry: string; years: string; did: string[]; skills: string[]; line: string; sig: string };
export type Row = {
  id: string;
  no: number;
  name: string; // admin page only, never on the sheet
  level: string | null;
  teaser: Teaser | null;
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

async function listed(level: Level): Promise<Cand[]> {
  const levels = level === "experienced" ? ["experienced", "senior"] : ["beginner"];
  const { data } = await db().from("candidates").select("*").eq("status", "listed").in("level", levels).order("listed_at", { ascending: true });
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
const sigOf = (s: string) => createHash("sha1").update(s).digest("hex").slice(0, 12);

export async function rows(level: Level): Promise<{ rows: Row[]; missing: number }> {
  const cs = await listed(level);
  const nums = await numbers(cs.map((c) => c.id));
  const teasers = await getSetting<Record<string, Teaser>>(TEASE_KEY, {});
  let missing = 0;
  const out = cs.map((c) => {
    const t = teasers[c.id];
    const fresh = t && t.sig === sigOf(source(c)) ? t : null;
    if (!fresh) missing++;
    const a = c.application ?? {};
    return {
      id: c.id,
      no: nums[c.id],
      name: c.full_name,
      level: c.level,
      teaser: t ?? null,
      pay: payOf(c.salary_min as number | null, c.salary_max as number | null),
      when: [a.available ? `Starts ${a.available}` : "", HOURS[a.hours ?? ""] ?? ""].filter(Boolean).join(" · ") || "Available now",
      where: `Based in ${(c.location_region as string | null) || "(ask)"}${MODE[(c.work_mode as string) ?? ""] ? ` · ${MODE[c.work_mode as string]}` : ""}`,
      langs: ((c.languages as string[] | null) ?? []).join(", "),
    };
  });
  out.sort((x, y) => x.no - y.no);
  return { rows: out, missing };
}

async function writeOne(c: Cand): Promise<Teaser | null> {
  const src = source(c);
  const prompt = `You're writing one entry on a plain list of available candidates that goes to a recruiter. Recruiters care about: what role and industry, how many years, what the person has actually done, key skills or software, and that they're good at it. Not personality.

Write it from what we know below. Rules:
- Never include the person's name, any employer or company name, school name, or anything that would identify them. Describe past employers generically ("a regional construction supplier", "a busy dental office").
- Only state what the information supports. Don't invent numbers, years or tools. If the years aren't clear, give your best honest range from what's there, or "" if there's nothing.
- Plain, confident, specific. No fluff words like "dynamic" or "passionate".

Reply with only JSON:
{"title":"the role, 2-4 words, e.g. Customer service specialist","industry":"1-3 words, e.g. Construction","years":"e.g. 6+ yrs, or ''","did":["2-3 short lines on what they've done, each under 9 words"],"skills":["up to 3 short skills or software, 1-3 words each"],"line":"one sentence, under 18 words, why a recruiter would want them"}

What we know:
${src}`;
  try {
    const { text } = await askAI(prompt);
    const j = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
    const s = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
    return {
      title: s(j.title, 60) || String(c.role_category ?? ""),
      industry: s(j.industry, 40) || String(c.industry ?? ""),
      years: s(j.years, 20),
      did: (Array.isArray(j.did) ? j.did : []).map((x: unknown) => s(x, 110)).filter(Boolean).slice(0, 3),
      skills: (Array.isArray(j.skills) ? j.skills : []).map((x: unknown) => s(x, 30)).filter(Boolean).slice(0, 4),
      line: s(j.line, 160),
      sig: sigOf(src),
    };
  } catch {
    return null;
  }
}

// Write (or redo) the write-ups that are missing or out of date, a few at a time.
export async function writeMissing(level: Level, max = 20) {
  const cs = await listed(level);
  const teasers = await getSetting<Record<string, Teaser>>(TEASE_KEY, {});
  const todo = cs.filter((c) => teasers[c.id]?.sig !== sigOf(source(c))).slice(0, max);
  for (let i = 0; i < todo.length; i += 5) {
    const done = await Promise.all(todo.slice(i, i + 5).map(async (c) => [c.id, await writeOne(c)] as const));
    const cur = await getSetting<Record<string, Teaser>>(TEASE_KEY, {});
    for (const [id, t] of done) if (t) cur[id] = t;
    await setSetting(TEASE_KEY, cur);
  }
  return todo.length;
}
