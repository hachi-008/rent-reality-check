import { getSite } from "../../lib/load.ts";
import { ogSize, seoulAlt, seoulImage } from "../../lib/og.tsx";
import { contractsFor, wolse } from "../../lib/verdict.ts";
import { count } from "../../lib/words.ts";

export const alt = seoulAlt;
export const size = ogSize;
export const contentType = "image/png";
export const revalidate = 3600;

export default async function Image() {
  const site = await getSite();
  const total = wolse(contractsFor(site.book, { scope: "seoul" })).length;
  return seoulImage(site.book, "AI가 말한 월세를 대 본 계약", count(total));
}
