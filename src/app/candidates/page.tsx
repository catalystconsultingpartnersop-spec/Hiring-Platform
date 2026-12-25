import { TellMeWhen } from "./TellMeWhen";
import { WATCH_WORDS } from "@/lib/roleWatch";
import { ROLE_LIST } from "@/lib/writingHelp";
import { Seen } from "@/components/Seen";
import { HelpPill } from "./HelpPill";
import type { Metadata } from "next";
import Link from "next/link";
import { currentOwner } from "@/lib/session";
import { OwnerMatchNote } from "@/components/OwnerMatchNote";
import { CandidateCard } from "@/components/CandidateCard";
import {
  allListed,
  applyFilters,
  CatalogFilters,
  facetCounts,
  getTiers,
  industriesOf,
  interviewingIds,
  rolesOf,
} from "@/lib/catalog";
import { CompareTray } from "@/components/Compare";
import { BudgetSlider } from "./BudgetSlider";
import { feeFor, LEVEL_LABEL, WORK_MODE_LABEL } from "@/lib/format";
import { TRAIT_LIST, TRAITS } from "@/lib/strengths";
import styles from "./catalog.module.css";
import { FiltersToggle } from "./FiltersToggle";
import { ParamSelect } from "./SortSelect";

export const dynamic = "force-dynamic";

const KEYS = ["q", "role", "level", "mode", "region", "strength", "pay", "maxpay", "industry", "hours", "saved", "sort"] as const;

function href(f: CatalogFilters, change: Partial<CatalogFilters>) {
  const next = { ...f, ...change };
  const sp = new URLSearchParams();
  for (const k of KEYS) if (next[k]) sp.set(k, next[k]!);
  const s = sp.toString();
  return s ? `/candidates?${s}` : "/candidates";
}

// Every filter combination is its own address, and Google was reading over a thousand of them as copies of one page.
// So: the plain page and each role page ("bookkeeper candidates") are real pages Google may list. Any other mix of
// filters points back to its role page (or the plain page) and is marked "don't list", while its links stay followable.
export async function generateMetadata({ searchParams }: PageProps<"/candidates">): Promise<Metadata> {
  const sp = await searchParams;
  const used = KEYS.filter((k) => typeof sp[k] === "string" && sp[k]);
  const asked = typeof sp.role === "string" ? sp.role : "";
  // Only a role that listed candidates actually have gets its own page; a made-up ?role=… never does.
  const real = asked ? (await allListed()).rows.some((c) => rolesOf(c).includes(asked)) : false;
  const role = real ? asked : "";
  const main = role ? `/candidates?role=${encodeURIComponent(role)}` : "/candidates";
  const plain = used.length === 0 || (used.length === 1 && used[0] === "role" && real);
  return {
    title: role ? `${role} candidates` : "Browse candidates",
    alternates: { canonical: main, types: { "application/json": "/candidates.json", "text/plain": "/llms.txt" } },
    ...(plain ? {} : { robots: { index: false, follow: true } }),
    // A "plain" link (/b/<rep>) sends as a simple link, with no big picture in the preview.
    ...(sp.plain !== undefined ? { openGraph: { type: "website" as const, title: "Browse candidates", images: [] }, twitter: { card: "summary" as const, images: [] }, robots: { index: false, follow: true } } : {}),
  };
}

export default async function Catalog({ searchParams }: PageProps<"/candidates">) {
  const sp = await searchParams;
  const owner = await currentOwner().catch(() => null);
  const signedIn = !!owner;
  const f: CatalogFilters = {};
  for (const k of KEYS) if (typeof sp[k] === "string" && sp[k]) f[k] = sp[k] as string;

  const [{ rows: all }, tiers, busy] = await Promise.all([allListed(), getTiers(), interviewingIds()]);
  const feeOf = (c: (typeof all)[number]) => feeFor(c, tiers);
  const rows = applyFilters(all, f, feeOf);

  const roleCounts = facetCounts(all, f, "role");
  const allRoles = [...new Set(all.flatMap(rolesOf))].sort();
  const regions = [...facetCounts(all, f, "region").entries()].sort((a, b) => a[0].localeCompare(b[0]));
  const industryCounts = facetCounts(all, f, "industry");
  const allIndustries = [...new Set(all.flatMap(industriesOf))].sort();
  const shortlistView = !!f.saved;
  // Saved candidates who have since been hired (or taken down) drop out of the list; say so.
  const goneFromShortlist = shortlistView
    ? (f.saved ?? "").split(",").filter((id) => id && id !== "none" && !all.some((c) => c.id === id)).length
    : 0;

  const active: [keyof CatalogFilters, string][] = [];
  if (f.strength && f.strength in TRAITS) active.push(["strength", `Best at: ${TRAITS[f.strength as keyof typeof TRAITS].label}`]);
  if (f.level) active.push(["level", LEVEL_LABEL[f.level] ?? f.level]);
  if (Number(f.maxpay) > 0) active.push(["maxpay", `Up to $${Math.round(Number(f.maxpay) / 1000)}k`]);
  if (f.mode) active.push(["mode", WORK_MODE_LABEL[f.mode] ?? f.mode]);
  if (f.hours) active.push(["hours", f.hours === "part" ? "Part-time" : "Full-time"]);
  if (f.region) active.push(["region", f.region]);
  if (f.industry) active.push(["industry", f.industry]);
  if (f.q) active.push(["q", `“${f.q}”`]);

  return (
    <>
      <HelpPill roles={ROLE_LIST} words={WATCH_WORDS} />
      <Seen step="browse" />
      <div className={styles.searchBand}>
        <div className="wrap">
          <form className={styles.search} method="get" action="/candidates" role="search">
            {f.role && <input type="hidden" name="role" value={f.role} />}
            <label className="sr-only" htmlFor="q">
              Search candidates
            </label>
            <input
              id="q"
              className={styles.searchInput}
              type="search"
              name="q"
              defaultValue={f.q ?? ""}
              placeholder="Search by role, strength or industry, e.g. “numbers” or “closer”"
            />
            <button className="btn btn-gold" type="submit">
              Search
            </button>
          </form>
          <nav className={styles.departments} aria-label="Departments">
            <Link href={href(f, { role: undefined, saved: undefined })} aria-current={!f.role && !shortlistView ? "page" : undefined}>
              All candidates
            </Link>
            {allRoles.map((r) => (
              <Link key={r} href={href(f, { role: r, saved: undefined })} aria-current={f.role === r ? "page" : undefined}>
                {r} <span>{roleCounts.get(r) ?? 0}</span>
              </Link>
            ))}
          </nav>
        </div>
      </div>

      <div className="card-shelf shelf-warm">
      <div className={`wrap ${styles.layout}`}>
        <FiltersToggle active={active.length} count={rows.length} sort={<SortBy value={f.sort ?? ""} />}>
          <aside className={styles.rail} aria-label="Filters">
            <Facet title="Best at">
              {TRAIT_LIST.map((t) => (
                <FacetLink
                  key={t.key}
                  on={f.strength === t.key}
                  n={facetCounts(all, f, "strength").get(t.key) ?? 0}
                  href={href(f, { strength: f.strength === t.key ? undefined : t.key })}
                >
                  <span title={t.short}>{t.label}</span>
                </FacetLink>
              ))}
            </Facet>
            <Facet title="Experience">
              {Object.entries(LEVEL_LABEL).map(([v, label]) => (
                <FacetLink
                  key={v}
                  on={f.level === v}
                  n={facetCounts(all, f, "level").get(v) ?? 0}
                  href={href(f, { level: f.level === v ? undefined : v })}
                >
                  {label}
                </FacetLink>
              ))}
            </Facet>
            {allIndustries.length > 0 && (
              <Facet title="Industry">
                {allIndustries.map((v) => (
                  <FacetLink
                    key={v}
                    on={f.industry === v}
                    n={industryCounts.get(v) ?? 0}
                    href={href(f, { industry: f.industry === v ? undefined : v })}
                  >
                    {v}
                  </FacetLink>
                ))}
              </Facet>
            )}
            <Facet title="Your budget">
              <li style={{ listStyle: "none" }}>
                <BudgetSlider value={Number(f.maxpay) > 0 ? Number(f.maxpay) : null} />
              </li>
            </Facet>
            <Facet title="Work setting">
              {Object.entries(WORK_MODE_LABEL).map(([v, label]) => (
                <FacetLink
                  key={v}
                  on={f.mode === v}
                  n={facetCounts(all, f, "mode").get(v) ?? 0}
                  href={href(f, { mode: f.mode === v ? undefined : v })}
                >
                  {label}
                </FacetLink>
              ))}
            </Facet>
            <Facet title="Hours">
              {[
                ["full", "Full-time"],
                ["part", "Part-time"],
              ].map(([v, label]) => (
                <FacetLink key={v} on={f.hours === v} n={facetCounts(all, f, "hours").get(v) ?? 0} href={href(f, { hours: f.hours === v ? undefined : v })}>
                  {label}
                </FacetLink>
              ))}
            </Facet>
            <Facet title="Location">
              {regions.map(([v, n]) => (
                <FacetLink key={v} on={f.region === v} n={n} href={href(f, { region: f.region === v ? undefined : v })}>
                  {v}
                </FacetLink>
              ))}
            </Facet>
          </aside>
        </FiltersToggle>

        <section aria-live="polite">
          {goneFromShortlist > 0 && (
            <p className="notice notice-gold" role="status" style={{ marginBottom: 16 }}>
              {goneFromShortlist === 1
                ? "One person you saved is no longer available."
                : `${goneFromShortlist} people you saved are no longer available.`}{" "}
              Here&rsquo;s who&rsquo;s still on your list.
            </p>
          )}
          {shortlistView && !signedIn && (
            <p className="small muted" style={{ marginBottom: 12 }}>
              <Link href="/login">Sign in</Link> to keep your shortlist on any device. We&rsquo;ll email you if someone you saved
              is hired.
            </p>
          )}
          {owner && !shortlistView && !Object.keys(f).length && <OwnerMatchNote ownerId={owner.id} />}
          <div className={styles.resultsHead}>
            <h1>
              {shortlistView ? "Your shortlist" : f.role ?? "Meet the candidates"}
              <span>
                {rows.length} {rows.length === 1 ? "candidate" : "candidates"}
              </span>
            </h1>
            <div className={`${styles.tools} ${styles.wideOnly}`}>
              <SortBy value={f.sort ?? ""} />
            </div>
          </div>
          {!shortlistView && (
            <p className={styles.under}>
              Every one sat down one-on-one with our team. <strong>$5,000 flat fee</strong>, only if you hire.{" "}
              <Link href="/billing">Our billing philosophy</Link>
            </p>
          )}
          {active.length > 0 && (
            <div className={styles.chips}>
              {active.map(([k, label]) => (
                <Link key={k} href={href(f, { [k]: undefined })} className={styles.chip} aria-label={`Remove filter ${label}`}>
                  {label} <span aria-hidden="true">×</span>
                </Link>
              ))}
              <Link href={href({}, { role: f.role, sort: f.sort })} className="small">
                Clear all
              </Link>
            </div>
          )}
          {rows.length > 0 ? (
            <div className="cards">
              {rows.map((c) => (
                <CandidateCard key={c.id} c={c} fee={feeOf(c)} href={`/candidates/${c.id}`} store interviewing={busy.has(c.id)} />
              ))}
            </div>
          ) : (
            <div className="panel panel-wash">
              <p>
                {shortlistView
                  ? "Your shortlist is empty. Tap the heart on any candidate to save them here while you browse."
                  : all.length === 0
                    ? "New candidates are being coached and will be listed here soon. Check back shortly."
                    : f.q
                      ? `Nobody listed for “${f.q}” right now. Tell us what you need on the Contact us page, and we'll let you know when someone fits.`
                      : "No one matches all of those filters. Remove one to see more people."}
              </p>
              <Link className="btn btn-small" href="/candidates" style={{ marginTop: 14 }}>
                See all candidates
              </Link>
            </div>
          )}
          {!shortlistView && <TellMeWhen roles={ROLE_LIST} words={WATCH_WORDS} />}
        </section>
      </div>
      </div>
      <CompareTray />
    </>
  );
}

function SortBy({ value }: { value: string }) {
  return (
    <ParamSelect
      param="sort"
      label="Sort by"
      value={value}
      options={[
        ["", "Newest"],
        ["pay", "Salary: low to high"],
        ["pay-desc", "Salary: high to low"],
        ["experience", "Most experienced"],
        ["fee", "Fee: low to high"],
      ]}
    />
  );
}

function Facet({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <div className={styles.facet}>
      <h2>{title}</h2>
      {note && <p className={styles.facetNote}>{note}</p>}
      <ul>{children}</ul>
    </div>
  );
}

function FacetLink({ on, n, href, children }: { on: boolean; n: number; href: string; children: React.ReactNode }) {
  if (!on && n === 0) {
    return (
      <li className={styles.facetEmpty}>
        <span className={styles.box} aria-hidden="true" />
        <span className={styles.facetLabel}>{children}</span>
      </li>
    );
  }
  return (
    <li>
      <Link href={href} aria-current={on ? "true" : undefined} className={on ? styles.facetOn : undefined}>
        <span className={styles.box} aria-hidden="true" />
        <span className={styles.facetLabel}>{children}</span>
        <span className={styles.count}>{n}</span>
      </Link>
    </li>
  );
}
