import { notFound } from "next/navigation";
import { claimImage, ogSize } from "../../../lib/og.tsx";
import { contractsFor, histogram, wolse } from "../../../lib/verdict.ts";
import { getSite } from "../../../lib/load.ts";
import { count, nameIn } from "../../../lib/words.ts";

export const alt = "이 동네에서 신고된 월세 분포";
export const size = ogSize;
export const contentType = "image/png";
export const revalidate = 3600;

export default async function Image({ params }: { params: Promise<{ name: string }> }) {
  const name = nameIn((await params).name);
  const site = await getSite();
  const page = site.places.find((p) => p.name === name);
  // 아무 글이나 이 사이트 그림에 넣지 못하게 한다
  if (!page) notFound();
  const rents = wolse(contractsFor(site.book, page.place));
  const claims = site.claims.filter((c) => c.placeHref === `/n/${encodeURIComponent(page.name)}`);
  return claimImage(claims, { lines: [`${page.name} 월세, AI 말과 실제 계약`, `신고된 새 계약 ${count(rents.length)}`], hist: histogram(rents.map((c) => c.rent)), hit: () => false });
}
