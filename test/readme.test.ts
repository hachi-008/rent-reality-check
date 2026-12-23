import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { gapRows, side } from "../lib/gap.ts";
import { checkRoom, type Room } from "../lib/room.ts";
import { START_MONEY, startSizes } from "../lib/size.ts";
import type { ContractBook, GenRankSnapshot } from "../lib/types.ts";
import { contractsFor, convertedRent, histogram, wolse } from "../lib/verdict.ts";
import { build } from "../lib/view.ts";
import { count, percent, roomLines } from "../lib/words.ts";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const book = JSON.parse(read("public/rent/seoul.json")) as ContractBook;
const site = build(JSON.parse(read("data/genrank.json")) as GenRankSnapshot, book, { weeks: {}, models: [], stale: {} });
const readme = read("README.md");
const has = (text: string) => assert.ok(readme.includes(text), `README에 없는 말: ${text}`);

test("README의 숫자는 저장본을 다시 센 값과 같다", () => {
  has(count(wolse(contractsFor(book, { scope: "seoul" })).length));
  has(`동네 화면은 ${site.places.length}개`);

  const { here, there } = startSizes(site);
  has(`${START_MONEY.deposit}에 ${START_MONEY.rent}이면 ${here.name}은 ${here.room!.area}㎡, ${there!.name}은 ${there!.room!.area}㎡`);

  const room: Room = { place: "봉천동", house: "단독다가구", deposit: 2000, rent: 68, area: null };
  const check = checkRoom(contractsFor(book, site.places.find((p) => p.name === room.place)!.place), room);
  assert.ok(check.kind === "share" && check.same);
  has(`${count(check.n)} 중 ${percent(check.share)}`);
  has(`${count(check.same.n)} 중 ${percent(check.same.share)}`);
  assert.match(roomLines("봉천동", check).result, new RegExp(`${count(check.n)} 중 ${percent(check.share)}가 이보다 싸요\\. 단독·다가구만 세면 ${count(check.same.n)} 중 ${percent(check.same.share)}예요`));
  assert.match(roomLines("봉천동", check).detail, /가운데 값은 월 60\.6만 원/);

  const sides = gapRows(site.claims).map(side);
  has(`${sides.length}가지 중 ${sides.filter((s) => s === "below").length}가지`);
  const above = sides.filter((s) => s === "above").length;
  has(above ? `${above}가지는` : "구간 전체가 더 높은 것은 없습니다");
});

test("줄자는 1만 원마다 한 칸이고 120만 원 이상은 마지막 칸에 모은다", () => {
  const hist = histogram([-3, 0.4, 49.9, 50, 119.9, 120, 400]);
  assert.deepEqual([hist.length, hist[0], hist[49], hist[50], hist[119], hist[120]], [121, 2, 1, 1, 1, 2]);
  const rents = wolse(contractsFor(book, { scope: "seoul" })).map(convertedRent);
  assert.equal(histogram(rents).reduce((a, b) => a + b, 0), rents.length);
});
