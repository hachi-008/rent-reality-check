import type { Gu } from "./types.ts";
import type { guRanking } from "./verdict.ts";
import type { Checked, PlacePage } from "./view.ts";

/** AI가 한 동네를 두고 말한 월세 구간 하나 */
export type GapRow = {
  placeName: string;
  href: string | null;
  said: string;
  /** 그 동네 가운데 값과의 차이. 만 원이고 [from, to) */
  from: number;
  to: number;
  median: number;
  /** 같은 동네 · 같은 금액을 되풀이한 말 */
  claims: Checked[];
};
export type Side = "below" | "across" | "above";
export type GuMention = { gu: Gu; median: number; n: number; answers: number };

const SIDES: Side[] = ["below", "across", "above"];

/** 구간이 통째로 가운데 값보다 낮은지, 가운데 값이 구간 안에 있는지, 통째로 높은지 */
export const side = ({ from, to }: Pick<GapRow, "from" | "to">): Side => (to <= 0 ? "below" : from > 0 ? "above" : "across");

/** "30만 원대"와 "중위 53만~55만 원"처럼 폭이 있는 말. 평균은 가운데 값과 견줄 수 없어 넣지 않는다. 통째로 낮은 것이 먼저, 그 안에서는 낮은 쪽부터 */
export function gapRows(claims: Checked[]): GapRow[] {
  const rows = new Map<string, GapRow>();
  for (const c of claims) {
    if (!c.range || c.range.to - c.range.from <= 1 || (c.verdict.kind !== "band" && c.verdict.kind !== "median")) continue;
    const median = c.verdict.rentMedian;
    const key = `${c.placeHref ?? c.placeName} ${c.said} ${"converted" in c.verdict && c.verdict.converted}`;
    const same = rows.get(key);
    if (same) {
      same.claims.push(c);
      // "낙성대(봉천동)"과 "봉천동"은 같은 계약을 센 것이라 짧은 이름으로 묶는다
      if (c.placeName.length < same.placeName.length) same.placeName = c.placeName;
    } else rows.set(key, { placeName: c.placeName, href: c.placeHref, said: c.said, from: c.range.from - median, to: c.range.to - median, median, claims: [c] });
  }
  return [...rows.values()].sort((a, b) => SIDES.indexOf(side(a)) - SIDES.indexOf(side(b)) || a.from + a.to - (b.from + b.to));
}

/** 그림의 양 끝. 10만 원 단위이고 가운데 값(0)이 늘 안에 있다. */
export const gapAxis = (rows: GapRow[]) => ({
  from: Math.min(-10, ...rows.map((r) => Math.floor(r.from / 10) * 10)),
  to: Math.max(10, ...rows.map((r) => Math.ceil(r.to / 10) * 10)),
});

function tally(sides: Side[]) {
  const [below, across, above] = SIDES.map((s) => sides.filter((x) => x === s).length) as [number, number, number];
  return { all: sides.length, below, across, above };
}

/** 제목과 공유 그림에 쓰는 결론. 두 줄로 나눠 쓴다. */
export function gapHeadline(rows: GapRow[]): [string, string] {
  const { all, below, above } = tally(rows.map(side));
  const said = `AI가 말한 월세 구간 ${all}가지`;
  if (below > 0) return [`${said} 중 ${below}가지는`, above > 0 ? `실제 가운데 값에 못 미치고, ${above}가지는 넘어요` : "실제 가운데 값에 못 미쳐요"];
  if (above > 0) return [`${said} 중 ${above}가지는`, "실제 가운데 값을 통째로 넘어요"];
  return [`${said} 모두`, "실제 가운데 값이 안에 들어 있어요"];
}

/** 가짓수로 센 문장과, 되풀이한 말까지 센 문장 */
export function gapLines(rows: GapRow[]): [string, string] {
  const { all, below, across, above } = tally(rows.map(side));
  const times = tally(rows.flatMap((r) => r.claims.map(() => side(r))));
  const parts = [
    ...(below ? [`${below}가지는 구간 전체가 더 낮고`] : []),
    ...(across ? [`${across}가지는 가운데 값이 구간 안에 있고`] : []),
    above ? `${above}가지는 구간 전체가 더 높아요` : "구간 전체가 더 높은 것은 없어요",
  ];
  return [
    `그 동네에서 신고된 계약의 가운데 값과 견주면 ${all}가지 중 ${parts.join(", ")}.`,
    `되풀이한 말까지 세면 ${times.all}번 중 전체가 더 낮은 것이 ${times.below}번, 전체가 더 높은 것이 ${times.above}번이에요.`,
  ];
}

/** 동네나 구의 월세를 금액으로 말한 답과, 방 넓이를 숫자로 적은 답. "가장 낮음"처럼 금액이 없거나 서울 전체 평균만 말한 답은 월세 쪽에서 뺀다. */
export function areaLines(texts: string[], claims: Pick<Checked, "week" | "model" | "placeName" | "range">[]): [string, string] {
  const area = texts.filter((t) => /㎡|m²|\d\s*평(?!균)/.test(t)).length;
  const rent = new Set(claims.filter((c) => c.range && c.placeName !== "서울").map((c) => `${c.week} ${c.model}`)).size;
  return [
    `AI 답 ${texts.length}개 중 방 넓이를 적은 답은 ${area}개예요`,
    `동네나 구의 월세를 금액으로 말한 답은 ${rent}개예요. 고시원이 섞인 값은 뺐어요. 넓이는 ㎡나 평이 적힌 답을 모두 셌어요.`,
  ];
}

/** 구마다 그 구나 그 안의 동네를 말한 답 수. 한 답이 여러 동을 말해도 한 번만 센다. 순서는 ranking(월세가 낮은 구 먼저) 그대로다. */
export const guMentions = (places: PlacePage[], ranking: ReturnType<typeof guRanking>): GuMention[] =>
  ranking.map((r) => ({
    ...r,
    answers: new Set(places.filter((p) => p.place.gu === r.gu).flatMap((p) => p.answers.map((a) => `${a.week} ${a.modelId}`))).size,
  }));

/** 가장 많이 말한 구, 그리고 그보다 월세가 낮은 구를 얼마나 말했는지 */
export function guLines(mentions: GuMention[], answers: number): [string, string] {
  const most = mentions.reduce((a, b) => (b.answers > a.answers ? b : a));
  const cheaper = mentions.filter((m) => m.median < most.median);
  const fewest = cheaper.toSorted((a, b) => a.answers - b.answers).slice(0, 3);
  return [
    `AI 답 ${answers}개 중 ${most.answers}개가 ${most.gu}나 그 안의 동네를 말했어요`,
    cheaper.length === 0
      ? `${most.gu}는 월세 가운데 값이 가장 낮은 구예요.`
      : `월세 가운데 값이 ${most.gu}보다 낮은 구는 ${cheaper.length}곳이에요. ${cheaper.length > fewest.length ? "그중 말한 답이 적은 곳은" : "말한 답은"} ${fewest.map((m) => `${m.gu} ${m.answers}개`).join(", ")}예요.`,
  ];
}
