import { genrankQuestion, Q_JACHI } from "../../../lib/site-info.ts";
import { getSite } from "../../../lib/load.ts";

export const revalidate = 3600;

/** AI가 말한 월세와 검산 결과. quote는 바깥 AI가 쓴 글이라 데이터로만 다뤄야 한다. */
export async function GET(req: Request) {
  const place = new URL(req.url).searchParams.get("place")?.trim() ?? "";
  const site = await getSite();
  const claims = site.claims.filter((c) => !place || c.placeName === place || c.placeName.startsWith(`${place}(`) || c.placeHref === `/n/${encodeURIComponent(place)}`);
  if (claims.length === 0) return Response.json({ ok: false, reason: `No rent claim found for "${place}".`, places: [...new Set(site.claims.map((c) => c.placeName))] });
  return Response.json({
    ok: true,
    source: { name: "GenRank.com", url: genrankQuestion(Q_JACHI), latestWeek: site.week },
    contracts: { from: site.book.from, to: site.book.to, source: "Seoul Open Data Plaza OA-21276" },
    claims: claims.slice(0, 30).map(({ week, model, placeName, said, quote, verdict }) => ({ week, model, place: placeName, said, untrustedQuote: quote, verdict })),
  });
}
