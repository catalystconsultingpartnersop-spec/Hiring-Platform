import { db, logActivity } from "./db";
import { getSetting, setSetting } from "./settings";
import { askAI } from "./callDraft";
import type { Position } from "./matching";

// Recruiters we work with: their public job boards come in every morning as private openings,
// tagged rec:<key>:<their id>. Only the openings our candidates could plausibly fill get matched
// (one cheap AI pass first), then Heshy approves matches and makes each recruiter's sheet.

export type Recruiter = { key: string; name: string; kind: "recruiterflow" | "crelate"; slug?: string; org?: string; board: string };
export const RECRUITERS: Recruiter[] = [
  { key: "bhired", name: "Bhired", kind: "recruiterflow", slug: "bhired", board: "https://recruiterflow.com/bhired/jobs" },
  { key: "mai", name: "Mai Placement", kind: "crelate", org: "5452ce9c-fc75-4abc-a592-ab6d0104b18d", board: "https://jobs.crelate.com/portal/maiplacement" },
];
export const recruiter = (key: string) => RECRUITERS.find((r) => r.key === key) ?? null;

type FeedJob = { ext: string; title: string; location: string; min: number | null; max: number | null; desc: string; url: string };

const strip = (h: string) =>
  h
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>|<\/p>|<\/li>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&rsquo;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();

// "$100K-$120K", "$80,000–$120,000", "$35–$45/hour" → yearly numbers.
function payOf(s: string): [number | null, number | null] {
  const m = s.match(/\$\s?([\d.,]+)\s*(k)?\s*(?:[-–]|to)\s*\$?\s?([\d.,]+)\s*(k)?(\s*\/\s*h(ou)?r)?/i) || s.match(/\$\s?([\d.,]+)\s*(k)?(\s*\/\s*h(ou)?r)?/i);
  if (!m) return [null, null];
  const num = (v: string, k?: string) => {
    let n = Number(v.replace(/,/g, ""));
    if (k) n *= 1000;
    return n;
  };
  const hourly = /hour|\/hr/i.test(m[0]);
  let a = num(m[1], m[2]);
  let b = m[3] && !/^\s*\/\s*h/i.test(m[3]) ? num(m[3], m[4]) : a;
  if (a < 1000 && b >= 1000) a *= 1000; // "$80–85K"
  if (hourly) {
    a *= 2080;
    b *= 2080;
  }
  if (a < 1000 || a > 2_000_000) return [null, null];
  return [Math.round(a), Math.round(b || a)];
}

const KEEP = new Set(["IT", "HR", "CEO", "CFO", "COO", "CTO", "CRO", "VP", "AP", "AR", "PM", "ERP", "CRM", "PPC", "B2B", "DTC", "SCN", "PIM", "MCA", "P&C", "1P", "NYC", "NJ", "NY", "FL", "DOE", "IDR"]);
// Their titles come in ALL CAPS; "SENIOR BOOKKEEPER" → "Senior Bookkeeper", keeping CEO, HR and the like.
function niceCase(t: string) {
  if (t !== t.toUpperCase()) return t;
  return t
    .split(" ")
    .map((w) => (KEEP.has(w.replace(/[^A-Z0-9&]/g, "")) ? w : w.charAt(0) + w.slice(1).toLowerCase()))
    .join(" ");
}

export async function readBoard(r: Recruiter): Promise<FeedJob[]> {
  if (r.kind === "recruiterflow") {
    const html = await (await fetch(r.board, { headers: { "user-agent": "Mozilla/5.0" }, cache: "no-store" })).text();
    const i = html.indexOf("window.jobsList");
    if (i < 0) throw new Error("job list not found");
    const start = html.indexOf("{", i);
    let depth = 0,
      end = start;
    for (; end < html.length; end++) {
      if (html[end] === "{") depth++;
      else if (html[end] === "}" && --depth === 0) break;
    }
    const data = JSON.parse(html.slice(start, end + 1)) as { department?: [string, { job_id: number; job_name: string; details: string; apply_link: string }[]][] };
    const out: FeedJob[] = [];
    const seen = new Set<number>();
    for (const [, jobs] of data.department ?? [])
      for (const j of jobs) {
        if (seen.has(j.job_id) || /general application|candidate application/i.test(j.job_name)) continue;
        seen.add(j.job_id);
        const [min, max] = payOf(j.job_name);
        const title = j.job_name.split("|")[0].replace(/\s*-\s*\d+\s*$/, "").replace(/\s*[·~].*$/, "").trim();
        out.push({ ext: String(j.job_id), title: niceCase(title), location: j.details || "", min, max, desc: j.job_name, url: `https://recruiterflow.com/${j.apply_link}` });
      }
    return out;
  }
  const env = encodeURIComponent(JSON.stringify({ Locations: null, OrganizationId: r.org, SearchText: null, Tags: null }));
  const res = (await (await fetch(`https://jobs.crelate.com/api/candidateportal/GetAllJobs?requestEnvelope=${env}`, { cache: "no-store" })).json()) as {
    Jobs?: { Id: string; Title: string; City?: string; State?: string; Description?: string; Compensation?: string; CompensationMinimum?: number; CompensationMaximum?: number; Url?: string }[];
  };
  return (res.Jobs ?? []).map((j) => {
    const desc = strip(j.Description ?? "");
    const [pmin, pmax] = payOf(`${j.Compensation ?? ""} ${desc.slice(0, 600)}`);
    return {
      ext: j.Id,
      title: j.Title.trim(),
      location: [j.City, j.State].filter(Boolean).join(", "),
      min: j.CompensationMinimum || pmin,
      max: j.CompensationMaximum || pmax,
      desc: desc.slice(0, 3000),
      url: j.Url || r.board,
    };
  });
}

// Bring a recruiter's board up to date: new jobs in, jobs they took down closed.
export async function syncRecruiter(r: Recruiter) {
  const jobs = await readBoard(r);
  const prefix = `rec:${r.key}:`;
  const { data } = await db().from("positions").select("id, source, status").like("source", `${prefix}%`);
  const have = new Map((data ?? []).map((p) => [String(p.source).slice(prefix.length), p]));
  let added = 0;
  for (const j of jobs) {
    const cur = have.get(j.ext);
    if (cur) {
      if (cur.status !== "open") await db().from("positions").update({ status: "open" }).eq("id", cur.id);
      continue;
    }
    const { error } = await db()
      .from("positions")
      .insert({ title: j.title.slice(0, 200), company: r.name, location: j.location || null, salary_min: j.min, salary_max: j.max, description: `${j.desc}\n\nPosted on ${r.name}'s job board: ${j.url}`.slice(0, 4000), source: `${prefix}${j.ext}`, status: "open", added_by: "system" });
    if (!error) added++;
  }
  const live = new Set(jobs.map((j) => j.ext));
  // Jobs we added from a flyer aren't on the board; they stay open until we close them.
  const gone = (data ?? []).filter((p) => p.status === "open" && !String(p.source).slice(prefix.length).startsWith("flyer-") && !live.has(String(p.source).slice(prefix.length))).map((p) => p.id);
  if (gone.length) await db().from("positions").update({ status: "closed" }).in("id", gone);
  await logActivity("system", "recruiter_sync", { recruiter: r.key, jobs: jobs.length, added, closed: gone.length });
  return { jobs: jobs.length, added, closed: gone.length };
}

export async function recruiterPositions(key: string): Promise<Position[]> {
  const { data } = await db().from("positions").select("*").eq("status", "open").like("source", `rec:${key}:%`).order("created_at", { ascending: false });
  return (data ?? []) as Position[];
}

// Which openings are worth a full match: one quick pass over every opening against a line per candidate.
const TRIAGE = "rec_triage";
export async function triage(r: Recruiter) {
  const ps = await recruiterPositions(r.key);
  if (!ps.length) return 0;
  const { data: cs } = await db().from("candidates").select("headline, role_category, also_roles, level, location_region, application").eq("status", "listed");
  const people = (cs ?? []).map((c, i) => `P${i + 1}: ${[c.role_category, ...((c.also_roles as string[] | null) ?? [])].filter(Boolean).join("/")} · ${c.level ?? ""} · ${c.location_region ?? ""} · ${c.headline ?? ""}${(c.application as Record<string, string> | null)?.rep_take ? ` · rep: ${String((c.application as Record<string, string>).rep_take).slice(0, 120)}` : ""}`);
  const list = ps.map((p, i) => `J${i + 1}: ${p.title} · ${p.location ?? ""}${p.salary_min ? ` · $${Math.round(p.salary_min / 1000)}k` : ""}`);
  const { text } = await askAI(`A recruiter has these open jobs. We have these candidates. List the jobs where at least one of our candidates could realistically be a good fit (same kind of work or clearly transferable, right level, reachable location). Skip jobs nobody fits (doctors, attorneys, senior specialists we don't have, far-away cities).

JOBS
${list.join("\n")}

OUR CANDIDATES
${people.join("\n")}

Reply with only JSON: {"jobs":["J3","J7"]}`);
  let pick: string[] = [];
  try {
    pick = (JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)).jobs ?? []) as string[];
  } catch {}
  const yes = new Set(pick.map((x) => ps[Number(String(x).slice(1)) - 1]?.id).filter(Boolean));
  const all = await getSetting<Record<string, { at: string; yes: string[] }>>(TRIAGE, {});
  all[r.key] = { at: new Date().toISOString(), yes: [...yes] as string[] };
  await setSetting(TRIAGE, all);
  return yes.size;
}
export async function triaged(key: string) {
  return (await getSetting<Record<string, { at: string; yes: string[] }>>(TRIAGE, {}))[key] ?? null;
}

// Match the next few worth-matching openings that don't have a current match yet.
export async function matchNext(r: Recruiter, max = 3) {
  const t = await triaged(r.key);
  if (!t?.yes.length) return 0;
  const { aiMatches, runMatch, matchPool } = await import("./aiMatch");
  const done = await aiMatches();
  if (max <= 0) return 0;
  const skip = await skipped();
  const ps = (await recruiterPositions(r.key)).filter((p) => t.yes.includes(p.id) && !done[p.id] && !skip[p.id]).slice(0, max);
  if (!ps.length) return 0;
  const pool = await matchPool();
  await Promise.all(ps.map((p) => runMatch(p, pool).catch(() => null)));
  return ps.length;
}

// The openings Heshy ticked, matched side by side (up to 10 at a time).
export async function matchThese(r: Recruiter, ids: string[]) {
  const want = new Set(ids.slice(0, 10));
  const ps = (await recruiterPositions(r.key)).filter((p) => want.has(p.id));
  if (!ps.length) return 0;
  const { runMatch, matchPool } = await import("./aiMatch");
  const pool = await matchPool();
  const done = await Promise.all(ps.map((p) => runMatch(p, pool).catch(() => null)));
  return done.filter(Boolean).length;
}

// Openings Heshy isn't interested in: hidden from both lists until brought back.
const SKIP = "rec_skip";
export async function skipped(): Promise<Record<string, true>> {
  return getSetting<Record<string, true>>(SKIP, {});
}
export async function setSkipped(positionId: string, on: boolean) {
  const all = await skipped();
  if (on) all[positionId] = true;
  else delete all[positionId];
  await setSetting(SKIP, all);
}

// Great matches: one short pass over every strong pick for a recruiter, keeping only what they'd be excited about.
// A detail to confirm is fine; a real mismatch (pay far off, part-time for full-time, wrong level, too far) is not.
const GREAT = "rec_great";
export type GreatStore = Record<string, { at: string; sig: string; pairs: string[] }>;
export async function greatPairs(key: string): Promise<string[]> {
  return (await getSetting<GreatStore>(GREAT, {}))[key]?.pairs ?? [];
}
export async function rankGreat(r: Recruiter) {
  const { aiMatches } = await import("./aiMatch");
  const [ps, ai, skip] = await Promise.all([recruiterPositions(r.key), aiMatches(), skipped()]);
  const { data: cs } = await db().from("candidates").select("id, salary_min, salary_max, location_region, application").eq("status", "listed");
  const cand = new Map((cs ?? []).map((c) => [c.id as string, c]));
  const k = (n: number | null | undefined) => (n ? `$${Math.round(n / 1000)}k` : "?");
  const rows: { pair: string; line: string }[] = [];
  for (const p of ps) {
    if (skip[p.id] || !ai[p.id]) continue;
    for (const x of ai[p.id].list) {
      const c = cand.get(x.id);
      if (x.fit !== "strong" || !c) continue;
      const a = (c.application ?? {}) as Record<string, string>;
      rows.push({
        pair: `${p.id}:${x.id}`,
        line: `JOB "${p.title}" · ${p.location ?? "?"} · pays ${k(p.salary_min)}-${k(p.salary_max)} || PERSON wants ${k(c.salary_min as number | null)}-${k(c.salary_max as number | null)} · lives ${c.location_region ?? "?"} · ${a.hours === "part" ? "wants part-time" : a.hours === "full" ? "full-time" : "hours ?"} || WHY: ${x.why} || CATCH: ${x.flag || "none"}`,
      });
    }
  }
  const sig = rows.map((x) => x.pair).sort().join(",");
  const store = await getSetting<GreatStore>(GREAT, {});
  if (store[r.key]?.sig === sig) return store[r.key].pairs.length;
  let pairs: string[] = [];
  if (rows.length) {
    const { text } = await askAI(`These are candidate-to-job matches for a recruiter. Pick only the ones the recruiter would be excited to see: the person has clearly done this kind of work or is plainly built for it, and pay, location and hours can work. A catch that is only a missing detail to confirm is fine. Leave out any real mismatch: pay far apart, wants part-time for a full-time job, wrong level, too far away, or a stretch. Be strict; it's fine to pick none.

${rows.map((x, i) => `M${i + 1}: ${x.line}`).join("\n")}

Reply with only JSON: {"great":["M2","M7"]}`);
    try {
      const got = (JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)).great ?? []) as string[];
      pairs = got.map((m) => rows[Number(String(m).slice(1)) - 1]?.pair).filter(Boolean);
    } catch {
      return store[r.key]?.pairs.length ?? 0;
    }
  }
  await setSetting(GREAT, { ...store, [r.key]: { at: new Date().toISOString(), sig, pairs } });
  return pairs.length;
}

// Approved pairs (opening → candidates) that go on a recruiter's sheet.
const OK = "rec_approved";
export async function approvals(): Promise<Record<string, string[]>> {
  return getSetting<Record<string, string[]>>(OK, {});
}
export async function setApproved(positionId: string, candidateId: string, on: boolean) {
  const all = await approvals();
  const cur = new Set(all[positionId] ?? []);
  if (on) cur.add(candidateId);
  else cur.delete(candidateId);
  all[positionId] = [...cur];
  await setSetting(OK, all);
}

// Every morning: refresh both boards, re-check which openings are worth matching, start matching.
export async function dailyRecruiters() {
  const out: Record<string, unknown> = {};
  for (const r of RECRUITERS) {
    try {
      const s = await syncRecruiter(r);
      const yes = await triage(r);
      out[r.key] = { ...s, worth: yes };
    } catch (e) {
      out[r.key] = { error: (e as Error).message };
    }
  }
  return out;
}
export async function matchBacklog(max = 2) {
  let n = 0;
  for (const r of RECRUITERS) if (n < max) n += await matchNext(r, max - n).catch(() => 0);
  return n;
}

// Called by the 10-minute job: the boards refresh once a day (around 9am New York), then every opening worth a look is matched, 6 per run.
export async function recruitersTick() {
  const last = await getSetting<string>("rec_last_sync", "");
  const hourNY = Number(new Date().toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: "America/New_York" }));
  if ((!last || Date.now() - new Date(last).getTime() > 20 * 3600e3) && hourNY >= 8) {
    await setSetting("rec_last_sync", new Date().toISOString());
    await dailyRecruiters();
  }
  // Every opening worth a look gets matched in the background, a few at a time; only the sure ones reach Great matches.
  // Jobs from a recruiter's flyer go first.
  let n = await (await import("./recruiterFlyer")).flyerTick(8).catch((e) => {
    console.error("flyer jobs", e);
    return 0;
  });
  for (const r of RECRUITERS) n += await matchNext(r, 6 - n);
  // Then re-pick the great ones (only when the strong picks changed).
  for (const r of RECRUITERS) await rankGreat(r).catch((e) => console.error("great matches", e));
  return n;
}
