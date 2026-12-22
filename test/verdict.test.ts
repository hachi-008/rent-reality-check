import assert from "node:assert/strict";
import { test } from "node:test";
import { pack } from "../lib/contracts.ts";
import type { Contract, ContractBook, DongKey, Place, Said } from "../lib/types.ts";
import { contractsFor, convertedRent, guRanking, judge, profileOf } from "../lib/verdict.ts";

const home = (deposit: number, rent: number, more: Partial<Contract> = {}): Contract => ({ deposit, rent, area: 20, house: "연립다세대", built: 2000, floor: 2, ...more });
const book = (dongs: Record<DongKey, Contract[]>): ContractBook => ({
  from: "2025-10-01", to: "2025-12-31", fetchedAt: "", areaMax: 33,
  dongs: Object.fromEntries(Object.entries(dongs).map(([k, v]) => [k, v.map(pack)])),
});
const near = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);

const suyu: Place = { scope: "dongs", gu: "강북구", dongs: ["강북구 수유동"] };
const band: Said = { kind: "band", from: 30, to: 40 };
const RENTS = [29, 30, 35, 39, 40, 45, 50, 55, 60, 70];
const ten = book({ "강북구 수유동": [...RENTS.map((r) => home(1000, r)), home(9000, 0), home(9000, 0)] });

test("환산 월세는 집 종류마다 다른 전환율을 쓴다", () => {
  near(convertedRent(home(1000, 50)), 50);
  near(convertedRent(home(1600, 50, { house: "단독다가구" })), 53.33); // 600 × 6.66% ÷ 12
  near(convertedRent(home(2200, 50, { house: "오피스텔" })), 56.25); // 1,200 × 6.25% ÷ 12
  near(convertedRent(home(2200, 50, { house: "연립다세대" })), 54.58); // 1,200 × 4.58% ÷ 12
  near(convertedRent(home(0, 40, { house: "단독다가구" })), 34.45); // 보증금 없는 집은 월세가 내려간다
});

test("구간은 월세 그대로 세고 끝값은 빼며 전세는 세지 않는다", () => {
  const v = judge(ten, { place: suyu, said: band });
  assert.equal(v.kind, "band");
  if (v.kind !== "band") return;
  assert.deepEqual([v.n, v.hits, v.share, v.rentMedian, v.depositMedian], [10, 3, 0.3, 42.5, 1000]);
  assert.equal(v.profile?.house, "연립다세대");
});

test("구간에 든 계약이 없으면 그 집들의 모습도 없다", () => {
  const v = judge(ten, { place: suyu, said: { kind: "band", from: 10, to: 20 } });
  assert.ok(v.kind === "band" && v.hits === 0 && v.share === 0 && v.profile === null);
});

test("월세 계약이 10건이면 견주고 9건이면 견주지 않는다", () => {
  const nine = book({ "강북구 수유동": [...RENTS.slice(1).map((r) => home(1000, r)), home(9000, 0)] });
  assert.deepEqual(judge(nine, { place: suyu, said: band }), { kind: "tooFew", n: 9 });
  assert.deepEqual(judge(nine, { place: { scope: "dongs", gu: "중구", dongs: ["중구 명동1가"] }, said: band }), { kind: "tooFew", n: 0 });
});

test("평균은 환산 월세로 견준다", () => {
  const average = (said: Said) => {
    const v = judge(ten, { place: suyu, said });
    assert.ok(v.kind === "average");
    return v;
  };
  const v = average({ kind: "average", value: 40 });
  near(v.mean, 45.3);
  assert.deepEqual([v.n, v.atOrBelow], [10, 0.5]);
  assert.equal(average({ kind: "average", value: 40, to: 50 }).atOrBelow, 0.6); // 50만 원은 "40만 원대" 밖
  // 보증금 2,200만 원은 4.58만 원을 더한 값으로 센다
  const deep = book({ "강북구 수유동": RENTS.map((r) => home(2200, r)) });
  const w = judge(deep, { place: suyu, said: { kind: "average", value: 40 } });
  assert.ok(w.kind === "average");
  near(w.mean, 49.88);
  assert.equal(w.atOrBelow, 0.3);
});

test("중위 시세는 신고된 월세 그대로의 가운데 값과 견준다", () => {
  const deep = book({ "강북구 수유동": RENTS.map((r) => home(2200, r)) });
  assert.deepEqual(judge(deep, { place: suyu, said: { kind: "median", value: 40, to: 46 } }), { kind: "median", n: 10, rentMedian: 42.5, depositMedian: 2200, atOrBelow: 0.6 });
});

test("순위는 계약이 충분한 구끼리 싼 쪽부터 센다", () => {
  const of = (rent: number, n = 10) => Array.from({ length: n }, () => home(1000, rent));
  const b = book({ "노원구 상계동": of(42), "관악구 신림동": of(50, 5), "관악구 봉천동": of(52, 5), "강남구 역삼동": of(90), "중구 신당동": of(10, 9) });
  assert.deepEqual(guRanking(b).map((r) => [r.gu, r.median, r.n]), [["노원구", 42, 10], ["관악구", 51, 10], ["강남구", 90, 10]]);
  assert.deepEqual(judge(b, { place: { scope: "gu", gu: "관악구" }, said: { kind: "extreme", end: "lowest" } }), { kind: "rank", n: 10, rank: 2, of: 3, median: 51 });
  assert.deepEqual(judge(b, { place: { scope: "gu", gu: "중구" }, said: { kind: "extreme", end: "lowest" } }), { kind: "tooFew", n: 9 });
});

test("중구를 찾을 때 중랑구가 섞이지 않고, 서울은 전부다", () => {
  const b = book({ "중구 신당동": [home(1000, 50)], "중랑구 면목동": [home(1000, 40), home(5000, 0)] });
  assert.deepEqual(contractsFor(b, { scope: "gu", gu: "중구" }), [home(1000, 50)]);
  assert.equal(contractsFor(b, { scope: "seoul" }).length, 3);
});

test("견줄 수 없는 곳", () => {
  assert.deepEqual(judge(ten, { place: { scope: "outside" }, said: band }), { kind: "notCompared", reason: "outside" });
  assert.deepEqual(judge(ten, { place: { scope: "unknown" }, said: band }), { kind: "notCompared", reason: "unknown" });
  assert.deepEqual(judge(ten, { place: { scope: "seoul" }, said: { kind: "extreme", end: "highest" } }), { kind: "notCompared", reason: "seoul-rank" });
});

test("집들의 모습", () => {
  assert.deepEqual(
    profileOf([home(500, 30, { area: 15, built: 1990, house: "단독다가구" }), home(300, 35, { area: 17, built: null, house: "단독다가구" }), home(1000, 38, { area: 25, built: 2010 })]),
    { depositMedian: 500, areaMedian: 17, builtMedian: 2000, house: "단독다가구", houseShare: 2 / 3 },
  );
  assert.equal(profileOf([]), null);
});
