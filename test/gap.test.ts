import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { pack } from "../lib/contracts.ts";
import { areaLines, gapAxis, gapHeadline, gapLines, gapRows, guLines, guMentions, side, type GapRow, type GuMention } from "../lib/gap.ts";
import { Q_JACHI } from "../lib/site-info.ts";
import type { ContractBook, DongKey, GenRankSnapshot } from "../lib/types.ts";
import { guRanking } from "../lib/verdict.ts";
import { build, type Checked } from "../lib/view.ts";

const row = (from: number, to: number, times = 1): GapRow => ({ placeName: "창동", href: null, said: "", from, to, median: 50, claims: Array.from({ length: times }, () => ({}) as Checked) });

// 12-22 저장본. 답은 그때 저장한 9주를 그대로 읽고, 계약은 새로 받아도 셈이 바뀌지 않게 그때의 가운데 값만 적는다.
// 관악구(50), 영등포구(70.5), 마포구(61) 전체의 가운데 값이 나오게 답에 없는 동도 몇 곳 넣었다.
const MEDIANS: Record<DongKey, number> = {
  "노원구 상계동": 44, "중랑구 면목동": 44, "강북구 수유동": 47.5, "도봉구 창동": 50, "관악구 신림동": 46, "관악구 봉천동": 50, "관악구 남현동": 60,
  "은평구 응암동": 45, "은평구 불광동": 46.5, "영등포구 신길동": 70.5, "영등포구 당산동": 55, "영등포구 여의도동": 100,
  "광진구 군자동": 50, "광진구 구의동": 51, "광진구 자양동": 50,
  "마포구 망원동": 55, "마포구 대흥동": 60, "마포구 합정동": 60, "마포구 상암동": 62, "마포구 서교동": 70, "마포구 공덕동": 75,
};
const book: ContractBook = {
  from: "2025-10-01", to: "2025-12-31", fetchedAt: "", areaMax: 33,
  dongs: Object.fromEntries(Object.entries(MEDIANS).map(([dong, rent]) => [dong, Array.from({ length: 10 }, () => pack({ deposit: 1000, rent, area: 20, house: "단독다가구", built: 2000, floor: 2 }))])),
};
const saved = JSON.parse(readFileSync(new URL("../data/genrank.json", import.meta.url), "utf8")) as GenRankSnapshot;
for (const q of Object.values(saved.questions)) q.weeks = q.weeks.filter((w) => w.week <= "2026-12-20");
const site = build(saved, book, { weeks: {}, models: [], stale: {} });
const rows = gapRows(site.claims);

test("12-22 저장본: 25가지 중 9가지는 통째로 낮고, 11가지는 가운데 값이 안에 있고, 5가지는 통째로 높다", () => {
  assert.deepEqual(rows.map(side), [...Array(9).fill("below"), ...Array(11).fill("across"), ...Array(5).fill("above")]);
  const times = rows.flatMap((r) => r.claims.map(() => side(r)));
  assert.deepEqual([times.length, times.filter((s) => s === "below").length, times.filter((s) => s === "above").length], [39, 21, 5]);
  // "중위 53만~55만 원"처럼 구간으로 말한 중위 시세
  assert.deepEqual(rows.slice(-5).map((r) => r.placeName).toSorted(), ["구의동", "군자동", "망원동", "신림동", "자양동"]);
  // "낙성대(봉천동)"과 "봉천동"은 같은 계약을 센 것이라 금액이 같으면 1가지다
  assert.deepEqual(rows.filter((r) => r.said === "45만~60만 원" && r.href === "/n/%EB%B4%89%EC%B2%9C%EB%8F%99").map((r) => r.placeName), ["봉천동"]);
  assert.deepEqual([rows[0]!.placeName, rows[0]!.said, rows[0]!.from, rows[0]!.to], ["창동", "30만 원대", -20, -10]);
  assert.deepEqual(gapAxis(rows), { from: -20, to: 40 });
});

test("12-22 저장본: 구를 말한 답은 한 답에 한 번만 센다", () => {
  const answers = saved.questions[Q_JACHI]!.weeks.reduce((a, w) => a + w.answers.length, 0);
  const said = Object.fromEntries(guMentions(site.places, guRanking(book)).map((m) => [m.gu, m.answers]));
  assert.equal(answers, 66);
  assert.deepEqual([said["관악구"], said["노원구"], said["강북구"], said["도봉구"], said["중랑구"]], [60, 25, 9, 9, 6]);
});

test("구간의 끝이 가운데 값에 닿을 때", () => {
  // [from, to)라서 to가 가운데 값이면 가운데 값은 구간 밖이고, from이 가운데 값이면 구간 안이다
  assert.deepEqual([row(-10, 0), row(-1, 1), row(0, 6), row(0.5, 6)].map(side), ["below", "across", "across", "above"]);
});

test("결론은 숫자를 따라 바뀐다", () => {
  const low = [row(-20, -10, 3), row(-10, 0)], mid = [row(-5, 5)], high = [row(5, 10, 2)];
  assert.deepEqual([[...low, ...mid], [...low, ...mid, ...high], [...mid, ...high], mid].map((r) => gapHeadline(r).join(" ")), [
    "AI가 말한 월세 구간 3가지 중 2가지는 실제 가운데 값에 못 미쳐요",
    "AI가 말한 월세 구간 4가지 중 2가지는 실제 가운데 값에 못 미치고, 1가지는 넘어요",
    "AI가 말한 월세 구간 2가지 중 1가지는 실제 가운데 값을 통째로 넘어요",
    "AI가 말한 월세 구간 1가지 모두 실제 가운데 값이 안에 들어 있어요",
  ]);
  assert.equal(gapLines([...low, ...mid]).join(" "), "그 동네에서 신고된 계약의 가운데 값과 견주면 3가지 중 2가지는 구간 전체가 더 낮고, 1가지는 가운데 값이 구간 안에 있고, 구간 전체가 더 높은 것은 없어요. 되풀이한 말까지 세면 5번 중 전체가 더 낮은 것이 4번, 전체가 더 높은 것이 0번이에요.");
  assert.match(gapLines([...low, ...mid, ...high]).join(" "), /1가지는 구간 전체가 더 높아요\. .*7번 중 전체가 더 낮은 것이 4번, 전체가 더 높은 것이 2번이에요/);
});

test("가장 많이 말한 구보다 월세가 낮은 구를 적게 말한 순서로 댄다", () => {
  const m = (gu: GuMention["gu"], median: number, answers: number): GuMention => ({ gu, median, n: 10, answers });
  assert.deepEqual(guLines([m("노원구", 44, 25), m("강북구", 45, 9), m("도봉구", 49, 9), m("중랑구", 52, 6), m("관악구", 55, 60), m("강남구", 85, 7)], 66), [
    "AI 답 66개 중 60개가 관악구나 그 안의 동네를 말했어요",
    "월세 가운데 값이 관악구보다 낮은 구는 4곳이에요. 그중 말한 답이 적은 곳은 중랑구 6개, 강북구 9개, 도봉구 9개예요.",
  ]);
  assert.match(guLines([m("노원구", 44, 2), m("관악구", 55, 60)], 66)[1], /1곳이에요\. 말한 답은 노원구 2개예요/);
  assert.match(guLines([m("노원구", 44, 60), m("관악구", 55, 2)], 66)[1], /노원구는 월세 가운데 값이 가장 낮은 구/);
});

test("넓이는 ㎡나 평이 숫자와 함께 적힌 답만 세고, 월세는 동네나 구를 금액으로 말한 답을 한 번씩 센다", () => {
  const texts = ["전용 6평 안팎 원룸", "3~4평 방", "33㎡ 이하", "8월 평균 월세 50만 원", "상위 10 평균", "방이 넓은 편"];
  const range = { from: 30, to: 40 };
  const claims = [["20", "신림동", range], ["20", "봉천동", range], ["13", "신림동", range], ["06", "서울", range], ["05", "노원구", null]].map(([day, placeName, range]) => ({ week: `2026-12-${day}`, model: "가", placeName, range }) as Checked);
  assert.deepEqual(areaLines(texts, claims), ["AI 답 6개 중 방 넓이를 적은 답은 3개예요", "동네나 구의 월세를 금액으로 말한 답은 2개예요. 고시원이 섞인 값은 뺐어요. 넓이는 ㎡나 평이 적힌 답을 모두 셌어요."]);
});
