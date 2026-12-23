import { gapRows } from "../../lib/gap.ts";
import { getSite } from "../../lib/load.ts";
import { gapImage, ogSize } from "../../lib/og.tsx";

export const alt = "AI가 말한 월세 구간을 그 동네 가운데 값에 맞춰 놓은 줄자";
export const size = ogSize;
export const contentType = "image/png";
export const revalidate = 3600;

export default async function Image() {
  return gapImage(gapRows((await getSite()).claims));
}
