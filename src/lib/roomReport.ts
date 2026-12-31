import { db, logActivity } from "@/lib/db";
import { getSetting, setSetting } from "@/lib/settings";
import { accessToken } from "@/lib/googleCalls";

// A one-time look inside Google for the last week's calls: who joined each room, when and how,
// and what Google kept. No video, transcript or notes content: only names, times and states.
const KEY = "room_report_v1";

export async function roomReportOnce(): Promise<{ rooms: number } | null> {
  if (await getSetting<unknown>(KEY, null)) return null;
  const token = await accessToken();
  if (!token) return null;
  await setSetting(KEY, { at: new Date().toISOString() });
  const get = async (url: string) => {
    const r = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
    if (!r.ok) return { error: `${r.status}: ${(await r.text()).slice(0, 160)}` } as Record<string, unknown>;
    return (await r.json()) as Record<string, unknown>;
  };
  const { data } = await db()
    .from("onboarding_calls")
    .select("id, candidate_id, meet_space, starts_at, status, created_at, staff(full_name, email), candidates(full_name)")
    .neq("status", "cancelled")
    .not("meet_space", "is", null)
    .gte("starts_at", new Date(Date.now() - 6 * 864e5).toISOString())
    .lte("starts_at", new Date().toISOString())
    .order("starts_at", { ascending: true })
    .limit(30);
  type P = { name: string; earliestStartTime?: string; latestEndTime?: string; signedinUser?: { displayName?: string }; anonymousUser?: { displayName?: string }; phoneUser?: { displayName?: string } };
  let rooms = 0;
  for (const k of (data ?? []) as unknown as { id: string; candidate_id: string; meet_space: string; starts_at: string; status: string; created_at: string; staff: { full_name: string | null; email: string } | null; candidates: { full_name: string } | null }[]) {
    try {
      const members = await get(`https://meet.googleapis.com/v2/${k.meet_space}/members`);
      const recs = (await get(`https://meet.googleapis.com/v2/conferenceRecords?filter=${encodeURIComponent(`space.name="${k.meet_space}"`)}`)) as { conferenceRecords?: { name: string; startTime?: string; endTime?: string }[]; error?: string };
      const conferences = [];
      for (const c of recs.conferenceRecords ?? []) {
        const [ps, r, t, n] = await Promise.all([
          get(`https://meet.googleapis.com/v2/${c.name}/participants?pageSize=100`),
          get(`https://meet.googleapis.com/v2/${c.name}/recordings`),
          get(`https://meet.googleapis.com/v2/${c.name}/transcripts`),
          get(`https://meet.googleapis.com/v2/${c.name}/smartNotes`),
        ]);
        conferences.push({
          start: c.startTime,
          end: c.endTime,
          people: ((ps.participants as P[] | undefined) ?? []).map((p) => ({
            name: p.signedinUser?.displayName ?? p.anonymousUser?.displayName ?? p.phoneUser?.displayName ?? "?",
            how: p.signedinUser ? "signed in" : p.phoneUser ? "phone dial-in" : "guest",
            from: p.earliestStartTime,
            to: p.latestEndTime,
          })),
          recordings: ((r.recordings as { state?: string; startTime?: string; endTime?: string }[] | undefined) ?? []).map((x) => ({ state: x.state, start: x.startTime, end: x.endTime })),
          transcripts: ((t.transcripts as { state?: string }[] | undefined) ?? []).map((x) => x.state),
          notes: ((n.smartNotes as { state?: string }[] | undefined) ?? []).map((x) => x.state),
          problems: [ps.error, r.error, t.error].filter(Boolean),
        });
      }
      await logActivity("system", "call_room_report", {
        call_id: k.id,
        candidate_id: k.candidate_id,
        candidate: k.candidates?.full_name,
        rep: k.staff?.full_name,
        rep_email: k.staff?.email,
        booked_for: k.starts_at,
        status: k.status,
        started_now: Date.parse(k.created_at) > Date.parse(k.starts_at) - 120e3,
        cohosts: ((members.members as { email?: string; role?: string }[] | undefined) ?? []).map((m) => `${m.email} (${m.role})`),
        members_problem: members.error,
        rooms_problem: recs.error,
        conferences,
      });
      rooms++;
    } catch (e) {
      await logActivity("system", "call_room_report", { call_id: k.id, candidate: k.candidates?.full_name, failed: String((e as Error).message ?? e) });
    }
  }
  return { rooms };
}
