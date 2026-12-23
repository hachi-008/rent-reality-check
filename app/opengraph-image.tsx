import { claimImage, ogSize, roomsImage } from "../lib/og.tsx";
import { getSite } from "../lib/load.ts";
import { newestTold, opening } from "../lib/size.ts";

export const alt = "같은 돈으로 계약된 두 동네의 방을 줄자로 잰 그림";
export const size = ogSize;
export const contentType = "image/png";
export const revalidate = 3600;

export default async function Image() {
  const site = await getSite();
  const { money, here, there } = opening(site, newestTold(site.claims));
  if (here.room && there) return roomsImage(money, here, there);
  return claimImage(site.claims, { lines: ["AI가 말한 자취 동네,", "같은 돈이면 방이 얼마나 클까"], hist: [], hit: () => false });
}
