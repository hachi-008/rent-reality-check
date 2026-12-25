import type { Verdict } from "../lib/types.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { middleHalf } from "../lib/spread.ts";
import { ageNote, josa, keep, monthSpan, nameIn, newsLine, percent, period, plain, rankLabel, won, countedBy } from "../lib/words.ts";

test("가운데 절반", () => assert.deepEqual(middleHalf([50, 10, 40, 20, 30]), { from: 20, to: 40 }));

test("순위는 AI가 말한 쪽에서 센다", () => {
  assert.equal(rankLabel({ kind: "extreme", end: "highest" }, { rank: 25, of: 25 }), "가장 높");
  assert.equal(rankLabel({ kind: "extreme", end: "highest" }, { rank: 23, of: 25 }), "3번째로 높");
  assert.equal(rankLabel({ kind: "extreme", end: "lowest" }, { rank: 3, of: 25 }), "3번째로 낮");
});

test("화면 글자", () => {
  assert.deepEqual([47.5, 1000, 10000, 15000].map(won), ["47.5만 원", "1,000만 원", "1억 원", "1억 5,000만 원"]);
  assert.deepEqual([-0.55, -20000].map(won), ["−0.6만 원", "−2억 원"]);
  assert.deepEqual([0, 0.0001, 0.7206, 0.9997, 1].map(percent), ["0.0%", "0.1%", "72.1%", "99.9%", "100.0%"]);
  assert.deepEqual([nameIn("%EC%B0%BD%EB%8F%99"), nameIn("%"), nameIn("%E0%A4")], ["창동", null, null]);
  assert.equal(newsLine({ place: "창동", before: 5, now: 4 }), "창동을 말한 답은 5개에서 4개로 줄었어요.");
  assert.equal(period("2025-10-01", "2025-12-31"), "2025년 10월 1일부터 12월 31일까지");
  assert.equal(period("2025-12-01", "2026-02-28"), "2025년 12월 1일부터 2026년 2월 28일까지");
  assert.equal(monthSpan("2025-10-01", "2025-12-31"), "2025년 10월부터 12월까지");
  assert.equal(monthSpan("2025-12-01", "2026-02-28"), "2025년 12월부터 2026년 2월까지");
  assert.equal(josa("관악구", "을", "를") + josa("봉천동", "을", "를"), "관악구를봉천동을");
  assert.equal(ageNote("2025-12-31", "2026-12-20"), "AI가 답한 때보다 약\u00a01년 앞선 계약이에요.");
  assert.equal(ageNote("2026-11-21", "2026-12-20"), "");
  assert.equal(plain("물가가 저렴한 편입니다. [0] [2]"), "물가가 저렴한 편입니다.");
  assert.equal(plain("- **노원구, 창동**: 월세 50만 \\~ 55만원 |"), "노원구, 창동: 월세 50만 ~ 55만원");
});

test("한 덩어리로 읽는 말은 줄이 갈라지지 않게 묶고, 다른 빈칸은 그대로 둔다", () => {
  const parts = (line: string) => keep(line).replaceAll("\u2060", "").split(" ").map((w) => w.replaceAll("\u00a0", "_"));
  assert.deepEqual(parts("보증금 2,000만 원에 새 월세 계약"), ["보증금_2,000만_원에", "새_월세", "계약"]);
  assert.deepEqual(parts("답은 6개 중 4개예요. 가운데 값은 월 60만 원"), ["답은", "6개_중_4개예요.", "가운데_값은", "월_60만_원"]);
  assert.equal(keep("면적 26.4㎡"), "면적 26.4\u2060㎡");
  assert.equal(keep("넓이는 ㎡나 평"), "넓이는 ㎡\u2060나 평");
  assert.deepEqual(parts("특약에 넣어 달라고 하면 한 달에 몇 %인지"), ["특약에", "넣어_달라고", "하면", "한_달에", "몇_%인지"]);
});

test("보증금을 맞춰 센 값과 월세만 보고 센 값을 다르게 적는다", () => {
  assert.match(countedBy({ kind: "average", n: 1, mean: 1, villaMean: 1, atOrBelow: 1 }), /1,000만 원으로 맞춰/);
  assert.match(countedBy({ kind: "band", converted: false } as Verdict), /보증금은 가리지 않고/);
  assert.match(countedBy({ kind: "band", converted: true } as Verdict), /1,000만 원으로 맞춰/);
  assert.equal(countedBy({ kind: "tooFew", n: 3 }), "");
});
