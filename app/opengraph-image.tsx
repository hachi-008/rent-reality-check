import { claimImage, ogSize } from "../lib/og.tsx";
import { getSite } from "../lib/load.ts";

export const alt = "AI가 말한 자취 동네 월세를 실제 계약에 대 본 줄자";
export const size = ogSize;
export const contentType = "image/png";
export const revalidate = 3600;

export default async function Image() {
  return claimImage((await getSite()).claims, { lines: ["AI가 말한 자취 동네 월세,", "실제 계약에 대 봤어요"], hist: [], hit: () => false });
}
