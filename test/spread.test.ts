import assert from "node:assert/strict";
import { test } from "node:test";
import { middleHalf, widestSpread } from "../lib/spread.ts";
import type { Checked } from "../lib/view.ts";
import { ageNote, josa, period, plain, rankLabel, won } from "../lib/words.ts";

const claim = (place: string, model: string, week: string, from: number, to: number) =>
  ({ placeHref: `/n/${encodeURIComponent(place)}`, model, week, said: `${from}만 원`, range: { from, to }, verdict: { kind: "band" } }) as Checked;

test("금액 폭이 가장 넓은 동네를 고르고 같은 말은 한 줄로 묶는다", () => {
  const spread = widestSpread([
    claim("관악구", "A", "2026-11-15", 87, 88), claim("관악구", "A", "2026-11-01", 87, 88),
    claim("관악구", "B", "2026-11-01", 45, 50), claim("관악구", "C", "2026-11-15", 50, 80),
    claim("신림동", "A", "2026-11-01", 35, 40), claim("신림동", "B", "2026-11-01", 45, 61), claim("신림동", "C", "2026-11-01", 58, 59),
  ]);
  assert.equal(spread?.placeName, "관악구");
  assert.deepEqual(spread.rows.map((r) => [r.from, r.weeks.length]), [[45, 1], [50, 1], [87, 2]]);
});

test("한 AI만 말했거나 금액이 셋이 안 되면 고르지 않는다", () => {
  assert.equal(widestSpread([claim("관악구", "A", "w", 40, 50), claim("관악구", "A", "w", 60, 70), claim("관악구", "A", "w", 80, 90)]), null);
  assert.equal(widestSpread([claim("관악구", "A", "w", 40, 50), claim("관악구", "B", "w", 60, 70)]), null);
});

test("가운데 절반", () => assert.deepEqual(middleHalf([50, 10, 40, 20, 30]), { from: 20, to: 40 }));

test("순위는 AI가 말한 쪽에서 센다", () => {
  assert.equal(rankLabel({ kind: "extreme", end: "highest" }, { rank: 25, of: 25 }), "가장 높");
  assert.equal(rankLabel({ kind: "extreme", end: "highest" }, { rank: 23, of: 25 }), "3번째로 높");
  assert.equal(rankLabel({ kind: "extreme", end: "lowest" }, { rank: 3, of: 25 }), "3번째로 낮");
});

test("화면 글자", () => {
  assert.deepEqual([47.5, 1000, 10000, 15000].map(won), ["47.5만 원", "1,000만 원", "1억 원", "1억 5,000만 원"]);
  assert.equal(period("2025-10-01", "2025-12-31"), "2025년 10월 1일부터 12월 31일까지");
  assert.equal(period("2025-12-01", "2026-02-28"), "2025년 12월 1일부터 2026년 2월 28일까지");
  assert.equal(josa("관악구", "을", "를") + josa("봉천동", "을", "를"), "관악구를봉천동을");
  assert.equal(ageNote("2025-12-31", "2026-12-20"), "AI가 답한 때보다 약\u00a01년 앞선 계약이에요.");
  assert.equal(ageNote("2026-11-21", "2026-12-20"), "");
  assert.equal(plain("물가가 저렴한 편입니다. [0] [2]"), "물가가 저렴한 편입니다.");
  assert.equal(plain("- **노원구, 창동**: 월세 50만 \\~ 55만원 |"), "노원구, 창동: 월세 50만 ~ 55만원");
});
