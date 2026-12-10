import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/format";

// What search engines may read. Private pages (team, candidates' own pages,
// accounts, calls) stay out of search.
// /login, /share and /strengths are NOT blocked here on purpose: each carries its own "don't list me" tag, and
// Google can only obey that tag if it is allowed to read the page. Blocked, it listed their bare addresses anyway.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/api", "/me", "/call", "/account", "/auth"] }],
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
