import assert from "node:assert/strict";
import { test } from "node:test";
import { checkRoom, newsSince, readNotebook, writeNotebook, type Room, type SavedRoom } from "../lib/room.ts";
import type { Contract } from "../lib/types.ts";

const home = (deposit: number, rent: number, house: Contract["house"] = "연립다세대"): Contract => ({ deposit, rent, area: 20, house, built: 2000, floor: 2 });
const room = (more: Partial<Room> = {}): Room => ({ place: "수유동", house: "연립다세대", deposit: 1000, rent: 45, area: null, ...more });
const RENTS = [29, 30, 35, 39, 40, 45, 50, 55, 60, 70];
const ten = [...RENTS.map((r) => home(1000, r)), home(9000, 0), home(9000, 0)];

test("내 방보다 싼 월세 계약만 세고, 같은 금액과 전세는 세지 않는다", () => {
  assert.deepEqual(checkRoom(ten, room()), { kind: "share", n: 10, below: 5, share: 0.5, converted: 45, median: 42.5, same: null, size: null });
  assert.deepEqual([29, 71].map((rent) => { const c = checkRoom(ten, room({ rent })); return c.kind === "share" && c.share; }), [0, 1]);
});

test("보증금이 다른 방은 1,000만 원으로 맞춰서 견준다", () => {
  const c = checkRoom(ten, room({ deposit: 2200, rent: 45 })); // 1,200 × 4.58% ÷ 12 = 4.58
  assert.ok(c.kind === "share");
  assert.ok(Math.abs(c.converted - 49.58) < 1e-9);
  assert.equal(c.below, 6);
  // 보증금도 집 종류도 같은 계약은 맞춘 뒤에도 같은 금액이라 싼 쪽에 들지 않는다
  const same = checkRoom(Array.from({ length: 10 }, () => home(3300, 41, "오피스텔")), room({ house: "오피스텔", deposit: 3300, rent: 41 }));
  assert.ok(same.kind === "share" && same.below === 0);
});

test("집 종류가 같은 계약만 센 비율을 따로 내고, 10건이 안 되거나 모두 같은 종류면 내지 않는다", () => {
  const mixed = [...ten, ...Array.from({ length: 10 }, (_, i) => home(1000, i < 9 ? 44 : 46, "오피스텔"))];
  const same = (house: Room["house"]) => { const c = checkRoom(mixed, room({ house })); return c.kind === "share" ? c.same : c; };
  assert.deepEqual(same("오피스텔"), { house: "오피스텔", n: 10, share: 0.9, median: 44 });
  assert.deepEqual(same("연립다세대"), { house: "연립다세대", n: 10, share: 0.5, median: 42.5 });
  assert.equal(same("단독다가구"), null);
});

test("월세 계약이 10건이 안 되면 비율을 내지 않는다", () => {
  assert.deepEqual(checkRoom(ten.slice(1), room()), { kind: "tooFew", n: 9 });
  assert.deepEqual(checkRoom([], room()), { kind: "tooFew", n: 0 });
});

const names = new Map([["수유동", "수유동"], ["홍대입구", "홍대"], ["홍대", "홍대"]]);
const kept: SavedRoom = { ...room(), id: "a", fee: 7.5, visit: "2026-12-26", done: ["fee"] };
const read = (value: unknown) => readNotebook(JSON.stringify(value), names);

test("적어 둔 방을 쓴 그대로 읽는다", () => {
  assert.deepEqual(read({ seenWeek: "2026-12-20", rooms: [kept] }), { seenWeek: "2026-12-20", rooms: [kept], unread: [] });
});

test("아직 적은 것이 없거나 글이 깨졌으면 빈 공책이다", () => {
  for (const text of [null, "", "{\"rooms\":[", "null", "3", "[]", "{\"rooms\":{}}"]) assert.deepEqual(readNotebook(text, names), { seenWeek: "", rooms: [], unread: [] }, String(text));
});

test("모르는 꼴인 방은 보여 주지 않되, 다시 적을 때 지우지 않는다", () => {
  const broken = [null, 7, "방", {}, { ...kept, place: "없는동" }, { ...kept, house: "아파트" }, { ...kept, rent: "45" }, { ...kept, rent: 0 }, { ...kept, deposit: -1 }, { ...kept, id: undefined }];
  assert.deepEqual(read({ seenWeek: "2026-12-20", rooms: [...broken, kept] }).rooms, [kept]);
  const away = { ...kept, id: "b", place: "새로 나온 동" };
  const now = read({ seenWeek: "2026-12-20", rooms: [away, kept] });
  assert.deepEqual(JSON.parse(writeNotebook({ ...now, rooms: [{ ...kept, fee: 5 }] })), { seenWeek: "2026-12-20", rooms: [{ ...kept, fee: 5 }, away] });
});

test("덜 적힌 옛 방은 빈칸으로 채우고, 바뀐 동네 이름은 지금 이름으로 읽는다", () => {
  const bare = { ...kept, fee: null, visit: null, done: [] };
  assert.deepEqual(read({ rooms: [{ id: "a", ...room() }] }).rooms, [bare]);
  assert.deepEqual(read({ rooms: [{ ...kept, fee: "7", visit: "12/26", done: "fee" }, { ...kept, visit: "2026-13-40", fee: null, done: [3] }] }).rooms, [bare, bare]);
  assert.equal(read({ rooms: [{ ...kept, place: "홍대입구" }] }).rooms[0]!.place, "홍대");
  assert.deepEqual([16.5, 0, "16", undefined].map((area) => read({ rooms: [{ ...kept, area }] }).rooms[0]!.area), [16.5, null, null, null]);
});

test("새 주가 나오면 적어 둔 동네마다 말한 답 수의 앞뒤를 낸다", () => {
  const weeks = ["2026-12-27", "2026-12-20", "2026-12-13"];
  const said: Record<string, number[]> = { 수유동: [3, 2, 0], 홍대: [1, 1, 4] };
  const news = (seen: string) => newsSince(seen, weeks, [room(), room({ rent: 50 }), room({ place: "홍대" })], (p) => said[p]!);
  assert.deepEqual(news("2026-12-20"), [{ place: "수유동", before: 2, now: 3 }, { place: "홍대", before: 1, now: 1 }]);
  assert.deepEqual(news("2026-12-13").map((n) => n.before), [0, 4]);
  assert.deepEqual(news("2026-10-04").map((n) => n.before), [null, null]); // 목록에 없는 옛 주
  assert.deepEqual([news("2026-12-27"), news("")], [[], []]);
});
