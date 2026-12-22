import { claimImage, ogSize } from "../../../lib/og.tsx";
import { contractsFor } from "../../../lib/verdict.ts";
import { getSite } from "../../../lib/load.ts";
import { histogram, wolse } from "../../../lib/view.ts";
import { count } from "../../../lib/words.ts";

export const alt = "이 동네에서 신고된 월세 분포";
export const size = ogSize;
export const contentType = "image/png";
export const revalidate = 3600;

export default async function Image({ params }: { params: Promise<{ name: string }> }) {
  const name = decodeURIComponent((await params).name);
  const site = await getSite();
  const page = site.places.find((p) => p.name === name);
  const rents = page ? wolse(contractsFor(site.book, page.place)) : [];
  const claims = site.claims.filter((c) => c.placeHref === `/n/${encodeURIComponent(name)}`);
  return claimImage(claims, { lines: [`${name} 월세, AI 말과 실제 계약`, `신고된 새 계약 ${count(rents.length)}`], hist: histogram(rents.map((c) => c.rent)), hit: () => false });
}
