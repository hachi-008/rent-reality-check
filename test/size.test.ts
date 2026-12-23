import assert from "node:assert/strict";
import { test } from "node:test";
import { readShared, sameMoney, shareHash, sizeOf, startSizes, widerThan, widest, type SizeRow } from "../lib/size.ts";
import type { Contract, House, Place } from "../lib/types.ts";
import { sizeLine } from "../lib/words.ts";

const home = (rent: number, area = 20, more: Partial<Contract> = {}): Contract => ({ deposit: 1000, rent, area, house: "단독다가구", built: 2000, floor: 2, ...more });
const money = { house: "단독다가구" as House, deposit: 1000, rent: 50 };
const row = (name: string, n: number, area: number | null, built: number | null = 2000): SizeRow => ({ name, n, room: area === null ? null : { area, built } });

test("같은 돈은 집 종류가 같고 맞춘 월세가 3만 원 안쪽으로 차이 나는 월세 계약이다", () => {
  const near = [home(47), home(50), home(53)];
  assert.deepEqual(sameMoney([...near, home(46.9), home(53.1), home(50, 20, { house: "오피스텔" }), home(0, 20, { deposit: 9000 })], money), near);
  // 보증금이 달라도 맞춘 월세가 같으면 같은 돈이고, 딱 3만 원 차이는 넣는다
  assert.equal(sameMoney([home(65, 20, { deposit: 2000 }), home(71, 20, { deposit: 2000 })], { ...money, deposit: 2000, rent: 68 }).length, 2);
});

test("방 크기와 지은 해는 가운데 값이고, 10건이 안 되면 재지 않는다", () => {
  const nine = Array.from({ length: 9 }, (_, i) => home(50, 15 + i, { built: 1990 + i }));
  assert.deepEqual(sizeOf(nine, money), { n: 9, room: null });
  assert.deepEqual(sizeOf([...nine, home(50, 30, { built: null })], money), { n: 10, room: { area: 19.5, built: 1994 } });
  assert.deepEqual(sizeOf(Array.from({ length: 10 }, () => home(50, 20, { built: null })), money).room, { area: 20, built: null });
});

test("가장 넓은 동네는 30건이 넘는 곳에서 먼저 고르고, 없으면 10건이 넘는 곳에서 고른다", () => {
  const rows = [row("봉천동", 163, 18), row("면목동", 40, 28), row("화곡동", 30, 22), row("응암동", 12, 31), row("증산동", 3, null)];
  assert.equal(widest(rows, "봉천동")?.name, "면목동");
  assert.equal(widest(rows, "면목동")?.name, "화곡동");
  assert.equal(widest(rows.filter((r) => r.n < 30), "봉천동")?.name, "응암동");
  assert.equal(widest([row("봉천동", 163, 18), row("증산동", 3, null)], "봉천동"), undefined);
});

test("더 넓다는 말과 더 오래됐다는 말을 함께 한다", () => {
  const here = row("봉천동", 163, 18, 2007);
  assert.equal(sizeLine(here, row("면목동", 40, 28, 1994)), "같은 돈인데 면목동 방이 10㎡ 더 넓고 13년 더 오래됐어요.");
  assert.equal(sizeLine(here, row("가산동", 20, 16.5, 2015)), "같은 돈인데 가산동 방이 1.5㎡ 더 좁고 8년 더 새 건물이에요.");
  assert.equal(sizeLine(here, row("신림동", 20, 18, 2007)), "같은 돈인데 신림동 방이 크기가 같고 지은 해도 같아요.");
  assert.equal(sizeLine(here, row("신림동", 20, 18.3, null)), "같은 돈인데 신림동 방이 0.3㎡ 더 넓어요.");
  assert.equal(sizeLine(here, row("면목동", 40, 28, 1994), true), "같은 돈인데 면목동 방이 봉천동 방보다 10㎡ 더 넓고 13년 더 오래됐어요.");
  assert.equal(sizeLine(row("증산동", 3, null), row("면목동", 40, 28)), "증산동은 이 돈으로 신고된 계약이 3건이라 재지 않았어요. 면목동은 40건이에요.");
  assert.equal(sizeLine(row("봉천동", 9, null), row("증산동", 0, null)), "이 돈으로 신고된 계약이 봉천동은 9건, 증산동은 0건이라 재지 않았어요. 월세를 바꿔 보세요.");
  assert.equal(sizeLine(here, row("증산동", 0, null)), "증산동은 이 돈으로 신고된 계약이 0건이라 재지 않았어요. 봉천동은 163건이에요.");
});

test("보낸 주소를 열면 같은 숫자가 나오고, 모르는 꼴이면 읽지 않는다", () => {
  const shared = { here: "봉천동", there: "면목동", house: "단독다가구" as House, deposit: 1000, rent: 47.5 };
  assert.deepEqual(readShared(shareHash(shared)), shared);
  for (const bad of ["", "#paper", "#봉천동", "#%E0%A4%A", "#봉천동,아파트,1000,50,면목동", "#봉천동,오피스텔,-1,50,면목동", "#봉천동,오피스텔,1000,0,면목동", "#봉천동,오피스텔,1000,abc,면목동"]) assert.equal(readShared(bad), null, bad);
});

test("50은 이면, 45는 면을 붙인다", () => {
});

test("처음 화면은 AI가 가장 많이 말한 동과 같은 돈으로 가장 넓은 동을 견주고, 구는 견줄 동네로 쓰지 않는다", () => {
  const packed = (area: number) => Array.from({ length: 30 }, () => [1000, 50, area, 0, 2000, 2] as [number, number, number, number, number, number]);
  const at = (name: string, place: Place) => ({ name, names: [name], place, entity: { slug: name, name }, answers: [] });
  const { sizes, here, there } = startSizes({
    places: [at("관악구", { scope: "gu", gu: "관악구" }) as never, at("봉천동", { scope: "dongs", gu: "관악구", dongs: ["관악구 봉천동"] }) as never, at("면목동", { scope: "dongs", gu: "중랑구", dongs: ["중랑구 면목동"] }) as never],
    book: { from: "2025-10-01", to: "2025-12-31", fetchedAt: "", areaMax: 33, dongs: { "관악구 봉천동": packed(18), "관악구 신림동": packed(33), "중랑구 면목동": packed(28) } },
  });
  assert.deepEqual([sizes.length, here.name, here.room?.area, there?.name], [3, "봉천동", 18, "면목동"]);
});

test("같은 돈으로 계약된 방 중 본 방보다 넓은 방만 센다", () => {
  const ten = [12, 14, 16, 16, 18, 20, 22, 24, 26, 28].map((area) => home(50, area));
  assert.deepEqual(widerThan(ten, { ...money, area: 16 }), { n: 10, wider: 6 });
  assert.equal(widerThan(ten, { ...money, area: null }), null);
  assert.equal(widerThan(ten.slice(1), { ...money, area: 16 }), null);
});
