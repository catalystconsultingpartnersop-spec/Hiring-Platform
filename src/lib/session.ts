import { createHmac, timingSafeEqual, randomBytes, createHash, scryptSync } from "crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db, Owner } from "./db";

const ADMIN_COOKIE = "hp_admin";
const OWNER_COOKIE = "hp_owner";
const CANDIDATE_COOKIE = "hp_cand";
const ADMIN_DAYS = 30;
const OWNER_DAYS = 90;

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET must be set to a random string of at least 32 characters.");
  return s;
}

function sign(value: string) {
  return createHmac("sha256", secret()).update(value).digest("base64url");
}

function makeToken(subject: string, days: number) {
  const exp = Date.now() + days * 864e5;
  const body = `${subject}.${exp}`;
  return `${body}.${sign(body)}`;
}

function readToken(token: string | undefined): string | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [subject, exp, sig] = parts;
  const expected = sign(`${subject}.${exp}`);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  if (Number(exp) < Date.now()) return null;
  return subject;
}

const cookieOptions = (days: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: days * 86400,
});

// ---------- Staff (Heshy and reps) ----------
//
// Heshy (role "admin") sees everything. Reps (role "rep") add and edit
// candidates but never see fees, payments or refunds. Staff sign in with an
// emailed link; Heshy can also use the ADMIN_PASSWORD as a backup.

// owner: Heshy (the ADMIN_EMAIL). Always an admin, can't be switched off or
// demoted by anyone, and the only one who can make or remove other admins.
// manager: Heshy, admins and partners (like Shloimy). They see every rep's calls
// and candidates and can move them between reps.
export type Staff = { id: string | null; email: string; name: string; role: "admin" | "rep"; owner: boolean; manager: boolean };

// Check-only accounts (like Claude's site checks) can sign in and look around,
// but never show up as a rep: not on the application form, not in lists.
export function isCheckAccount(email: string | null | undefined) {
  return /\+claude@/i.test(email ?? "");
}

export function isOwnerEmail(email: string | null | undefined) {
  const owner = (process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
  return !!owner && (email ?? "").trim().toLowerCase() === owner;
}

export function checkAdminPassword(input: string) {
  const real = process.env.ADMIN_PASSWORD;
  if (!real) return false;
  const a = createHash("sha256").update(input).digest();
  const b = createHash("sha256").update(real).digest();
  return timingSafeEqual(a, b);
}

// subject is "admin" for the password login, or the staff member's id.
export async function startStaffSession(subject: string) {
  (await cookies()).set(ADMIN_COOKIE, makeToken(subject, ADMIN_DAYS), cookieOptions(ADMIN_DAYS));
}

export async function endAdminSession() {
  (await cookies()).delete(ADMIN_COOKIE);
}

export async function currentStaff(): Promise<Staff | null> {
  const subject = readToken((await cookies()).get(ADMIN_COOKIE)?.value);
  if (!subject) return null;
  if (subject === "admin") {
    return { id: null, email: process.env.ADMIN_EMAIL ?? "", name: "Admin", role: "admin", owner: true, manager: true };
  }
  try {
    const { data } = await db().from("staff").select("*").eq("id", subject).maybeSingle();
    if (!data) return null;
    const owner = isOwnerEmail(data.email);
    if (!data.active && !owner) return null;
    const role = owner ? "admin" : data.role;
    return { id: data.id, email: data.email, name: data.full_name || data.email, role, owner, manager: role === "admin" || !!data.is_partner };
  } catch {
    return null;
  }
}

// Any signed-in staff member (admin or rep).
export async function requireStaff(): Promise<Staff> {
  const s = await currentStaff();
  if (!s) redirect("/admin/login");
  return s;
}

// Admin only: money, fees, refunds, the team.
export async function requireAdmin(): Promise<Staff> {
  const s = await requireStaff();
  if (s.role !== "admin") redirect("/admin");
  return s;
}

export async function isAdmin() {
  return (await currentStaff())?.role === "admin";
}

export function staffActor(s: Staff) {
  return s.role === "admin" && !s.id ? "admin" : `staff:${s.email}`;
}

// ---------- Team passwords ----------

export function hashPassword(pw: string) {
  const salt = randomBytes(16).toString("base64url");
  const hash = scryptSync(pw, salt, 32).toString("base64url");
  return `scrypt$${salt}$${hash}`;
}

export function checkPasswordHash(pw: string, stored: string | null | undefined) {
  if (!stored) return false;
  const [kind, salt, hash] = stored.split("$");
  if (kind !== "scrypt" || !salt || !hash) return false;
  const a = Buffer.from(scryptSync(pw, salt, 32).toString("base64url"));
  const b = Buffer.from(hash);
  return a.length === b.length && timingSafeEqual(a, b);
}

// ---------- Signed links (no sign-in needed) ----------
// e.g. the link in a candidate's email that lets them reschedule their call.

export function signedToken(subject: string, days: number) {
  return makeToken(subject, days);
}

export function readSignedToken(token: string | null | undefined, prefix: string) {
  const subject = readToken(token ?? undefined);
  if (!subject || !subject.startsWith(prefix)) return null;
  return subject.slice(prefix.length);
}

// ---------- Owners ----------

export async function startOwnerSession(ownerId: string) {
  (await cookies()).set(OWNER_COOKIE, makeToken(ownerId, OWNER_DAYS), cookieOptions(OWNER_DAYS));
}

export async function endOwnerSession() {
  (await cookies()).delete(OWNER_COOKIE);
}

// A rep working a candidate for a business owner. The rep sees the owner's own
// pages and can move the hiring steps along; every step is recorded under the
// rep's name and the owner is emailed. Paying, signing and the owner's account
// stay with the owner (see ownerOnly).
const ACT_COOKIE = "tcc_act";
export function actingToken(staffId: string, ownerId: string, days = 0.5) {
  return makeToken(`act_${staffId}_${ownerId}`, days);
}
// The cookie to set for a valid pass (or null). The route puts it on its own response.
export function actingCookie(token: string): { name: string; value: string; options: ReturnType<typeof cookieOptions> } | null {
  const subject = readToken(token);
  if (!subject || !/^act_[0-9a-f-]{36}_[0-9a-f-]{36}$/.test(subject)) return null;
  return { name: ACT_COOKIE, value: makeToken(subject, 0.5), options: cookieOptions(0.5) };
}
export const ACTING_COOKIE = ACT_COOKIE;
async function actingOwner(): Promise<Owner | null> {
  const subject = readToken((await cookies()).get(ACT_COOKIE)?.value);
  const m = subject ? /^act_([0-9a-f-]{36})_([0-9a-f-]{36})$/.exec(subject) : null;
  if (!m) return null;
  const [{ data: staff }, { data: owner }] = await Promise.all([
    db().from("staff").select("id, email, full_name, active").eq("id", m[1]).maybeSingle(),
    db().from("owners").select("*").eq("id", m[2]).maybeSingle(),
  ]);
  if (!staff?.active || !owner) return null;
  return { ...(owner as Owner), acting: { staffId: staff.id, email: staff.email, name: staff.full_name || staff.email } };
}
// Who did it, for the record: the rep when working for the owner, else the owner.
export function ownerActor(owner: Owner) {
  return owner.acting ? `staff:${owner.acting.email}` : `owner:${owner.email}`;
}

export async function currentOwner(): Promise<Owner | null> {
  const acting = await actingOwner().catch(() => null);
  if (acting) return acting;
  const id = readToken((await cookies()).get(OWNER_COOKIE)?.value);
  if (!id) return null;
  // "*" so the page keeps working even before newer columns exist.
  const { data } = await db().from("owners").select("*").eq("id", id).maybeSingle();
  return (data as Owner) ?? null;
}

export async function requireOwner(nextPath: string): Promise<Owner> {
  const owner = await currentOwner();
  if (!owner) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  if (!owner.acting && (!owner.full_name || !owner.company)) redirect(`/account/setup?next=${encodeURIComponent(nextPath)}`);
  return owner;
}

// ---------- Candidates (their own page, /me) ----------

export async function startCandidateSession(candidateId: string) {
  (await cookies()).set(CANDIDATE_COOKIE, makeToken(`cand_${candidateId}`, OWNER_DAYS), cookieOptions(OWNER_DAYS));
}

export async function endCandidateSession() {
  (await cookies()).delete(CANDIDATE_COOKIE);
}

export async function currentCandidateId(): Promise<string | null> {
  const subject = readToken((await cookies()).get(CANDIDATE_COOKIE)?.value);
  return subject?.startsWith("cand_") ? subject.slice(5) : null;
}

// ---------- One-time sign-in links ----------

export function newLoginToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashToken(token) };
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

// Only allow redirects to paths on this site.
export function safeNext(next: string | null | undefined, fallback = "/account") {
  // No "//", no backslashes or control characters: those can point browsers off-site.
  if (!next || !next.startsWith("/") || next.startsWith("//") || /[\\\u0000-\u001f]/.test(next)) return fallback;
  return next;
}
