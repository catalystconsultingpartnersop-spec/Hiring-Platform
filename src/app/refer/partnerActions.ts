"use server";

import { revalidatePath } from "next/cache";
import { db, logActivity } from "@/lib/db";
import { teamUrl } from "@/lib/format";
import { fileCallback } from "@/lib/ownerLeads";
import { sendEmail } from "@/lib/email";
import { kit } from "@/lib/emailKit";
import { ownerKnown, partnerPage, referrerByToken, signPartner } from "@/lib/referrers";
import { allow, SLOW_DOWN } from "@/lib/throttle";

export type PartnerState = { ok?: string; known?: boolean; error?: string; fields?: Record<string, string> };

// The partner signs the agreement on their page: their typed name is the signature.
export async function signPartnerAgreement(token: string, _: PartnerState, form: FormData): Promise<PartnerState> {
  const r = await referrerByToken(token);
  if (!r || !r.leads || r.off) return { error: "This page isn't active. Reach us through the Contact page." };
  if (r.signed) return {};
  const name = String(form.get("name") ?? "").trim().slice(0, 120);
  if (name.split(/\s+/).length < 2) return { error: "Type your full name to sign." };
  const email = String(form.get("email") ?? "").trim().slice(0, 160).toLowerCase();
  const phone = String(form.get("phone") ?? "").trim().slice(0, 40);
  const pay = String(form.get("pay") ?? "").trim().slice(0, 160);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Add your email, so we can reach you and send you this page." };
  if (!form.get("agree")) return { error: "Tick the box to agree." };
  if (!(await allow("partner-sign", 8, 60))) return { error: SLOW_DOWN };
  await signPartner(r.code, name, { email, phone, pay });
  // Their page, in their own inbox, so it's never lost.
  await sendEmail({
    to: email,
    subject: "Your page at The Candidate Collection",
    audience: "owner",
    html:
      kit.hi(name) +
      kit.p("Thank you for signing. This is your own page: your link to send to business owners who are hiring, everyone you've brought, and what you've earned.") +
      kit.button(partnerPage(r), "Open my page") +
      kit.quiet("Keep this email. The button takes you to your page any time."),
  }).catch(() => null);
  // Tell whoever looks after them, and the admins, that the agreement is signed.
  try {
    const { data: staff } = await db().from("staff").select("id, email, full_name, role, active").eq("active", true);
    const tell = ((staff ?? []) as { id: string; email: string; full_name: string | null; role: string }[]).filter((x) => x.id === r.rep_id || x.role === "admin");
    for (const t of tell) {
      await sendEmail({
        to: t.email,
        audience: "team",
        subject: `${name} signed the partner agreement`,
        html: kit.hi(t.full_name ?? "") + kit.p(`<strong>${kit.esc(name)}</strong> signed the referral partner agreement. Their link is ready to use.`) + kit.button(`${teamUrl()}/admin/partners`, "Open Partners"),
      }).catch(() => null);
    }
  } catch {}
  await logActivity(`partner:${r.code}`, "partner_signed", { code: r.code, name });
  revalidatePath(`/refer/${token}`);
  return {};
}

const MODES = ["on-site", "hybrid", "remote"];
const LEVELS = ["beginner", "experienced", "senior"];
const HOURS: Record<string, string> = { full: "Full-time", part: "Part-time" };

// "$60k-$70k", "65,000", "25/hr": the yearly numbers when there are any, else left as written.
function salaryOf(raw: string): { min: number | null; max: number | null } {
  if (/hour|\/\s*hr|\bhr\b|an hour/i.test(raw)) return { min: null, max: null };
  const nums = [...raw.matchAll(/\$?\s*(\d[\d,]*(?:\.\d+)?)\s*(k)?/gi)]
    .map((m) => Number(m[1].replace(/,/g, "")) * (m[2] ? 1000 : 1))
    .map((n) => (n > 0 && n < 1000 ? n * 1000 : n))
    .filter((n) => n >= 15000 && n <= 2000000);
  if (!nums.length) return { min: null, max: null };
  return { min: Math.min(...nums), max: nums.length > 1 ? Math.max(...nums) : null };
}

// The partner sends us a business owner who is hiring.
export async function sendIntroduction(token: string, _: PartnerState, form: FormData): Promise<PartnerState> {
  const t = (k: string, n = 160) => String(form.get(k) ?? "").trim().slice(0, n);
  const fields: Record<string, string> = {};
  for (const k of ["name", "business", "phone", "email", "role", "location", "hours", "mode", "level", "industry", "description", "starts", "salary"]) fields[k] = t(k, k === "description" ? 3000 : 160);
  const r = await referrerByToken(token);
  if (!r || !r.leads || r.off) return { error: "This page isn't active. Reach us through the Contact page.", fields };
  if (!r.signed) return { error: "Sign the agreement first.", fields };
  if (form.get("website")) return { ok: "sent" }; // spam trap
  if (fields.name.length < 2) return { error: "Add the owner's name.", fields };
  if (fields.business.length < 2) return { error: "Add the name of the business.", fields };
  if (fields.phone.replace(/\D/g, "").length < 10) return { error: "Add the best number to reach the owner.", fields };
  if (fields.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email)) return { error: "That email doesn't look quite right.", fields };
  if (fields.role.length < 3) return { error: "Add the position they're hiring for.", fields };
  if (!form.get("expected")) return { error: "Check with the owner first, then tick the box: we only call owners who know to expect us.", fields };
  if (!(await allow(`partner-lead:${r.code}`, 30, 60))) return { error: SLOW_DOWN, fields };

  const known = await ownerKnown({ email: fields.email, phone: fields.phone }, r.code);
  const pay = salaryOf(fields.salary);
  const needs = [HOURS[fields.hours], fields.salary && pay.min == null ? `Pay: ${fields.salary}` : ""].filter(Boolean).join(". ");
  await fileCallback({
    role: fields.role,
    name: fields.name,
    phone: fields.phone,
    email: fields.email || undefined,
    business: fields.business,
    from: "partner",
    partner: { code: r.code, name: r.name, known, expected: true },
    job: {
      location: fields.location || null,
      work_mode: MODES.includes(fields.mode) ? fields.mode : null,
      level: LEVELS.includes(fields.level) ? fields.level : null,
      industry: fields.industry || null,
      starts: fields.starts || null,
      description: fields.description || null,
      salary_min: pay.min,
      salary_max: pay.max,
      needs: needs || null,
    },
  });
  revalidatePath(`/refer/${token}`);
  return { ok: fields.business, known };
}
