import { notFound } from "next/navigation";
import { getSite } from "../../../lib/load.ts";
import { perMonth, YOUTH_RATES } from "../../../lib/loan-facts.ts";
import { ogImage, ogSize, saidImage } from "../../../lib/og.tsx";
import { Q_JACHI, Q_LOAN } from "../../../lib/site-info.ts";
import { CONVERSION_RATES } from "../../../lib/verdict.ts";
import { won } from "../../../lib/words.ts";

export const alt = "AI가 한 말과 실제 숫자";
export const size = ogSize;
export const contentType = "image/png";
export const revalidate = 3600;

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (slug === Q_LOAN) {
    const between = (rates: number[]) => `${perMonth(1000, Math.min(...rates)).toFixed(1)}만~${won(perMonth(1000, Math.max(...rates)))}`;
    return ogImage({
      lines: ["청년 버팀목으로 1,000만 원을 더 빌리면 한 달에"],
      big: { size: 84, lines: [
        `이자는 ${between(YOUTH_RATES.map((r) => r.ratePercent))} 늘고`,
        `월세는 ${between(Object.values(CONVERSION_RATES).map((r) => r * 100))} 줄어요`,
      ] },
      hist: [], hit: () => false,
    });
  }
  if (slug !== Q_JACHI) notFound();
  const site = await getSite();
  return saidImage(site.claims, `AI가 ${site.weeks.length}주 동안 말한 자취 월세`);
}
