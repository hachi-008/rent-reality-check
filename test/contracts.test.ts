import assert from "node:assert/strict";
import { test } from "node:test";
import { fromApi, fromCsv, pack, readLease, unpack } from "../lib/contracts.ts";
import type { Contract } from "../lib/types.ts";

const csv = (over: Record<number, string> = {}) => {
  const f = ['"2025"', '"11305"', "강북구", '"10300"', "수유동", '"1"', "대지", '"0741"', '"0000"', "4", '"20251202"', "월세", "19.8", '"500"', '"38"', "하늘빌", '"2004"', "연립다세대", '"25.12~27.12"', "신규", "", "", ""];
  for (const [i, v] of Object.entries(over)) f[Number(i)] = v;
  return `${f.join(",")}\r`;
};
const api = {
  RCPT_YR: "2025", CGG_CD: "11305", CGG_NM: "강북구", STDG_CD: "10300", STDG_NM: "수유동", FLR: 4.0, CTRT_DAY: "20251202", RENT_SE: "월세",
  RENT_AREA: 19.8, GRFE: "500", RTFE: "38", BLDG_NM: "하늘빌", ARCH_YR: "2004", BLDG_USG: "연립다세대", NEW_UPDT_YN: "신규",
};
const readCsv = (over?: Record<number, string>) => {
  const raw = fromCsv(csv(over));
  return raw && readLease(raw, "20251001", "20251231");
};
const expected = { dong: "강북구 수유동", contract: { deposit: 500, rent: 38, area: 19.8, house: "연립다세대", built: 2004, floor: 4 } };

test("CSV 한 줄과 API 한 행이 같은 계약이 된다", () => {
  assert.deepEqual(readCsv(), expected);
  assert.deepEqual(readLease(fromApi(api), "20251001", "20251231"), expected);
});

test("층과 건축년도가 비어 있어도 같은 계약이 된다", () => {
  const bare = { ...expected, contract: { ...expected.contract, built: null, floor: null } };
  assert.deepEqual(readCsv({ 9: "", 16: "" }), bare);
  assert.deepEqual(readLease(fromApi({ ...api, FLR: null, ARCH_YR: "" }), "20251001", "20251231"), bare);
});

test("건물명에 쉼표와 따옴표가 있어도 칸이 밀리지 않는다", () => {
  assert.deepEqual(readCsv({ 15: '"하늘빌 ""가"", 나동"' }), expected);
});

test("비교 대상이 아닌 계약", () => {
  const cases: Record<number, string>[] = [{ 17: "아파트" }, { 19: "갱신" }, { 19: "" }, { 12: "33.01" }, { 10: '"20250930"' }, { 10: '"20260101"' }];
  for (const over of cases) assert.equal(readCsv(over), "out", JSON.stringify(over));
  assert.notEqual(readCsv({ 12: "33" }), "out");
});

test("값이 깨진 계약", () => {
  const cases: Record<number, string>[] = [{ 2: "" }, { 4: "" }, { 10: '"2025"' }, { 12: "0" }, { 12: "" }, { 13: '"-1"' }, { 13: "" }, { 14: '"0"' }, { 11: "전세" }, { 11: "" }, { 17: "상가" }];
  for (const over of cases) assert.equal(readCsv(over), "dirty", JSON.stringify(over));
  assert.equal(fromCsv("2025,강북구"), null);
});

test("줄여 담았다가 풀어도 그대로다", () => {
  const contracts: Contract[] = [
    { deposit: 500, rent: 38, area: 19.8, house: "연립다세대", built: 2004, floor: 4 },
    { deposit: 0, rent: 60, area: 32.99, house: "오피스텔", built: null, floor: null },
    { deposit: 9000, rent: 0, area: 12, house: "단독다가구", built: 1975, floor: -1 },
  ];
  assert.deepEqual(JSON.parse(JSON.stringify(contracts.map(pack))).map(unpack), contracts);
});
