import { getSite } from "../../lib/load.ts";
import { ogSize, seoulAlt, seoulImage } from "../../lib/og.tsx";

export const alt = seoulAlt;
export const size = ogSize;
export const contentType = "image/png";
export const revalidate = 3600;

export default async function Image() {
  const site = await getSite();
  return seoulImage(site.book, "AI가 말한 서울 자취 동네", `${site.places.length}곳`);
}
