import { db, logActivity } from "./db";
import { getSetting, setSetting } from "./settings";
import { emailAdmin } from "./email";
import { kit, layout } from "./emailKit";
import { teamUrl } from "./format";
import { recruiter, recruiterPositions } from "./recruiterOpenings";
import type { Position } from "./matching";

// Jobs a recruiter advertised (a flyer, a status) that we want matched now, whether or not their board lists them.
// Each is found on the site by its job number or its title; one that isn't there is added. They jump the matching
// queue, and when all are done Heshy gets one email with who matched what.
type Flyer = { no: string; title: string; where: string; pay: number };
const BATCH = "mai-2026-12-06";
const REC = "mai";
const JOBS: Flyer[] = [
  { no: "5437", title: "Assistant Controller", where: "Williamsburg, NY", pay: 150000 },
  { no: "5427", title: "Director of Property Operations", where: "Brooklyn, NY", pay: 150000 },
  { no: "5417", title: "Luxury Travel Advisor", where: "Lakewood, NJ", pay: 150000 },
  { no: "4480", title: "Audit Accountant", where: "Monroe, NY", pay: 150000 },
  { no: "5457", title: "E-Commerce Operations Lead", where: "Brooklyn, NY", pay: 130000 },
  { no: "5459", title: "Administrative Assistant – VP of Logistics", where: "Newark, NJ", pay: 120000 },
  { no: "5422", title: "Assistant Project Manager - Construction", where: "Williamsburg, NY", pay: 120000 },
  { no: "5228", title: "Accounts Receivable (AR) Associate", where: "Lyndhurst, NJ", pay: 100000 },
  { no: "3831", title: "VP of Sales", where: "Brooklyn, NY (remote)", pay: 300000 },
  { no: "5318", title: "Chief Financial Officer", where: "Brooklyn, NY", pay: 300000 },
  { no: "4512", title: "Senior Data Scientist, Demand Forecasting (Production ML, Time Series)", where: "Newark, NJ (hybrid)", pay: 250000 },
  { no: "5460", title: "Director of EMR", where: "Brooklyn, NY", pay: 250000 },
  { no: "5222", title: "VP of Manufacturing Operations (Path to COO)", where: "Monroe, NY", pay: 250000 },
  { no: "5221", title: "VP of Ecommerce & Operations", where: "Brooklyn, NY (hybrid/remote considered)", pay: 225000 },
  { no: "5462", title: "Senior Software Developer - ERP & AI Automation", where: "Newark, NJ", pay: 200000 },
  { no: "5110", title: "CEO - Field Service & Multi-Entity Operations", where: "Brooklyn, NY", pay: 175000 },
];

const words = (s: string) =>
  new Set(
    s
      .toLowerCase()
      .replace(/chief executive officer/g, "ceo")
      .replace(/chief financial officer/g, "cfo")
      .replace(/vice president/g, "vp")
      .replace(/e-?commerce/g, "ecommerce")
      .replace(/\([^)]*\)/g, " ")
      .replace(/[^a-z0-9 ]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 1 && !["of", "and", "the", "to"].includes(w)),
  );
const city = (s: string | null | undefined) => String(s ?? "").split(",")[0].replace(/\(.*$/, "").trim().toLowerCase();

function find(f: Flyer, ps: Position[]) {
  const num = new RegExp(`(^|[^0-9])${f.no}([^0-9]|$)`);
  const byNo = ps.find((p) => String(p.source ?? "").endsWith(`:flyer-${f.no}`) || num.test(p.title) || num.test(String(p.description ?? "").slice(0, 400)));
  if (byNo) return byNo;
  const a = words(f.title);
  let best: { p: Position; score: number } | null = null;
  for (const p of ps) {
    // Only their own board's jobs can match by title; a job we added from the flyer matches by its number alone.
    if (String(p.source ?? "").includes(":flyer-")) continue;
    const b = words(p.title);
    const both = [...a].filter((w) => b.has(w)).length;
    const score = both / Math.max(a.size, b.size);
    const sameCity = !city(p.location) || city(p.location) === city(f.where) || (city(f.where) === "williamsburg" && city(p.location) === "brooklyn");
    if (score >= 0.75 && sameCity && (!best || score > best.score)) best = { p, score };
  }
  return best?.p ?? null;
}

// Called by the 10-minute job. Does nothing once this batch is finished.
export async function flyerTick(max: number): Promise<number> {
  const done = await getSetting<Record<string, string>>("rec_flyers_done", {});
  if (done[BATCH]) return 0;
  const r = recruiter(REC);
  if (!r) return 0;
  let ps = await recruiterPositions(REC);
  const map = new Map<string, Position>();
  for (const f of JOBS) {
    let p = find(f, ps);
    if (!p) {
      // Not on their board: add it from the flyer.
      const { data } = await db()
        .from("positions")
        .insert({ title: f.title, company: r.name, location: f.where, salary_min: null, salary_max: f.pay, description: `${f.title} - ${f.no} | ${f.where}\n\nFrom ${r.name}'s flyer (Job #${f.no}).`, source: `rec:${REC}:flyer-${f.no}`, status: "open", added_by: "system" })
        .select("*")
        .maybeSingle();
      p = (data as Position | null) ?? null;
      if (p) ps = [...ps, p];
    }
    if (p) map.set(f.no, p);
  }
  const { aiMatches, runMatch, matchPool } = await import("./aiMatch");
  let ai = await aiMatches();
  const todo = [...new Map([...map.values()].filter((p) => !ai[p.id]).map((p) => [p.id, p])).values()].slice(0, Math.max(0, max));
  if (todo.length) {
    const pool = await matchPool();
    await Promise.all(todo.map((p) => runMatch(p, pool).catch(() => null)));
    ai = await aiMatches();
  }
  if ([...map.values()].some((p) => !ai[p.id])) return todo.length;

  // All matched: one email with the results.
  const ids = [...new Set([...map.values()].flatMap((p) => ai[p.id].list.map((x) => x.id)))];
  const { data: cs } = ids.length ? await db().from("candidates").select("id, full_name").in("id", ids) : { data: [] };
  const name = new Map((cs ?? []).map((c) => [c.id as string, c.full_name as string]));
  const k = kit;
  const rows = JOBS.map((f) => {
    const p = map.get(f.no);
    const list = p ? ai[p.id].list.filter((x) => name.has(x.id)) : [];
    const head = `<p style="margin:14px 0 4px"><strong>Job #${f.no} · ${k.esc(f.title)}</strong> <span style="color:#6b7280">${k.esc(f.where)}${p && String(p.source).includes(":flyer-") ? " · not on their board, added from the flyer" : ""}</span></p>`;
    if (!list.length) return head + `<p style="margin:0;color:#6b7280">No one of ours fits this one.</p>`;
    return head + list.map((x) => `<p style="margin:0 0 6px"><strong>${k.esc(name.get(x.id)!)}</strong> (${x.fit}${x.sure ? ", sure" : ""}): ${k.esc(x.why)}${x.flag ? `<br><span style="color:#92400e">Check: ${k.esc(x.flag)}</span>` : ""}</p>`).join("");
  });
  const withMatch = JOBS.filter((f) => map.get(f.no) && ai[map.get(f.no)!.id].list.some((x) => name.has(x.id))).length;
  await emailAdmin(`Mai's 16 flyer jobs: ${withMatch} have a match`, layout(k.big(`${withMatch} of ${JOBS.length} of Mai's flyer jobs have someone`) + rows.join("") + k.button(`${teamUrl()}/admin/recruiter-matches?r=${REC}&v=matched`, "Open Mai's matches")));
  await setSetting("rec_flyers_done", { ...done, [BATCH]: new Date().toISOString() });
  await logActivity("system", "rec_flyer_done", { batch: BATCH, jobs: JOBS.length, with_match: withMatch });
  return todo.length;
}
