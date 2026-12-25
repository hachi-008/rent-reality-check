import type { MetadataRoute } from "next";
import { Q_JACHI, Q_LOAN, SITE_URL } from "../lib/site-info.ts";
import { getSite } from "../lib/load.ts";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const site = await getSite();
  const paths = ["/", "/gap", "/ask", "/n", "/how", `/q/${Q_JACHI}`, `/q/${Q_LOAN}`, ...site.places.map((p) => `/n/${encodeURIComponent(p.name)}`)];
  return paths.map((path) => ({ url: `${SITE_URL}${path}`, lastModified: site.week }));
}
