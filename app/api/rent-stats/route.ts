import { middleHalf } from "../../../lib/spread.ts";
import { contractsFor, median, MIN_CONTRACTS } from "../../../lib/verdict.ts";
import { getSite } from "../../../lib/load.ts";
import { wolse } from "../../../lib/view.ts";

export const revalidate = 3600;

/** 동네 하나의 신고 계약 통계. 금액 단위는 만 원(10,000 KRW). */
export async function GET(req: Request) {
  const place = new URL(req.url).searchParams.get("place")?.trim() ?? "";
  const site = await getSite();
  const page = site.places.find((p) => p.name === place);
  if (!page) return Response.json({ ok: false, reason: `Unknown place "${place}".`, places: site.places.slice(0, 60).map((p) => p.name) });
  const rents = wolse(contractsFor(site.book, page.place));
  const base = { place, period: { from: site.book.from, to: site.book.to }, sampleSize: rents.length, unit: "10,000 KRW" };
  if (rents.length < MIN_CONTRACTS) return Response.json({ ok: false, reason: "Fewer than 10 reported contracts.", ...base });
  const rent = rents.map((c) => c.rent);
  const { from: p25, to: p75 } = middleHalf(rent);
  return Response.json({ ok: true, ...base, monthlyRent: { p25, median: median(rent), p75 }, deposit: { median: median(rents.map((c) => c.deposit)) } });
}
