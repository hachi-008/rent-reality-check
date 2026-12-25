import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { askedLine, askedTotal, type Asked } from "../lib/asked.ts";
import { areaLines, gapHeadline, gapRows, side } from "../lib/gap.ts";
import { BEHIND, eyeHeight } from "../lib/lay.ts";
import { checkRoom, type Room } from "../lib/room.ts";
import { isDong, newestTold, opening, rankOf, START_MONEY, startSizes } from "../lib/size.ts";
import type { ContractBook, GenRankSnapshot } from "../lib/types.ts";
import { contractsFor, convertedRent, histogram, wolse } from "../lib/verdict.ts";
import { build } from "../lib/view.ts";
import { count, dayName, josa, percent, roomLines } from "../lib/words.ts";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const book = JSON.parse(read("public/rent/seoul.json")) as ContractBook;
const site = build(JSON.parse(read("data/genrank.json")) as GenRankSnapshot, book, { weeks: {}, models: [], stale: {} });
const readme = read("README.md");
const has = (text: string) => assert.ok(readme.includes(text), `README에 없는 말: ${text}`);

test("README의 살펴보라고 한 답 수는 저장본을 다시 센 값과 같다", () => {
  const asked = JSON.parse(read("data/asked.json")) as Asked[];
  const total = askedTotal(asked.flatMap((q) => q.weeks));
  const [first, second] = total.said, last = total.said.at(-1)!;
  assert.deepEqual([first!.name, second!.name, last.name, total.how], ["관리비", "등기부등본", "방 크기", 0], "README의 이 문단을 다시 써야 한다");
  has(`질문 ${asked.length}가지의 ${asked[0]!.weeks.length}주 답 ${total.answers}개`);
  has(`관리비가 ${first!.answers}개로 가장 많고 등기부등본이 ${second!.answers}개입니다. 방 크기를 보라고 한 답은 ${last.answers}개로 가장 적고`);
  has(`| ${askedLine(total)} |`);
});

test("README의 숫자는 저장본을 다시 센 값과 같다", () => {
  has(count(wolse(contractsFor(book, { scope: "seoul" })).length));
  has(`동네 화면은 ${site.places.length}개`);
  has(`저장해 둔 ${site.jachi.length}주치 답`);
  has(`**${site.jachi.length}주 답을 모아 본 그림.**`);
  const day = (iso: string) => `${Number(iso.slice(0, 4))}년 ${dayName(iso)}`;
  has(`계약 자료는 ${day(book.from)}부터 ${dayName(book.to)}까지 맺은 것입니다`);

  const { money, claim, here, there } = opening(site, newestTold(site.claims));
  assert.ok(claim && there, "처음 화면에 올릴 AI의 월세가 없다");
  has(`${day(claim.week)} 주에 AI는`);
  const suyu = site.claims.find((c) => c.week === claim.week && c.placeName === "수유동");
  assert.ok(suyu?.verdict.kind === "band", "README가 예로 든 수유동 월세가 이 주에 없다");
  has(`"수유동 ${suyu.said}"를 누르면`);
  has(`수유동 계약 ${suyu.verdict.n}건 가운데 ${suyu.said}가 ${(suyu.verdict.share * 100).toFixed(1)}%`);
  has(`AI는 ${josa(there.name, "이", "가")} 월세 ${claim.said}도 가능하다는 중개사 답변을 옮겼습니다. 그 가운데인 ${money.rent}만 원에`);
  assert.match(claim.quote, /가능하다는 중개사 답변/);
  has(`${money.deposit}에 ${money.rent}이면 AI가 가장 많이 말한 ${here.name}은 ${here.room!.area}㎡, ${there.name}은 ${there.room!.area}㎡`);
  has(`${there.name} 쪽이 ${here.room!.built! - there.room!.built!}년 더 오래된 집`);

  const [noArea, rents] = areaLines(site.jachi.flatMap((w) => w.answers.map((a) => a.text)), site.claims);
  const [total, area] = noArea.match(/\d+/g)!;
  has(`답 ${total}개 중 동네나 구의 월세를 금액으로 말한 답은 고시원이 섞인 값을 빼고 ${rents.match(/\d+/)![0]}개이고, 방 넓이를 ㎡나 평으로 적은 답은 ${area}개입니다`);
  const said = (name: string) => site.places.find((p) => p.name === name)!.answers.length;
  has(`${here.name}은 답 ${site.jachi.reduce((a, w) => a + w.answers.length, 0)}개 중 ${said(here.name)}개에 나옵니다`);
  has(`${there.name}은 답 ${said(there.name)}개에만 나오는데, ${money.deposit}에 ${money.rent}로 계약된 방이 ${here.name}보다 ${Math.round(there.room!.area - here.room!.area)}㎡ 넓습니다`);
  has(`답 ${said("화곡동")}개에 나온 화곡동은 넓은 쪽입니다`);
  assert.deepEqual(site.places.slice(0, 2).map((p) => p.name), [here.name, "신림동"]);
  has(`그다음은 ${said("신림동")}개에 나온 신림동입니다`);
  const compared: number[] = [];
  for (const rent of [35, 40, 45, 50, 55, 60]) {
    const dongs = startSizes(site, { ...START_MONEY, rent }).sizes.filter((_, i) => isDong(site.places[i]!.place));
    assert.ok(rankOf(dongs, here.name)!.narrow <= 4, `월세 ${rent}만 원에서 ${here.name}이 좁은 쪽 4번째 안이 아니다`);
    compared.push(rankOf(dongs, here.name)!.of);
    const wide = rankOf(dongs, "화곡동");
    assert.ok(!wide || wide.wide < wide.narrow, `월세 ${rent}만 원에서 화곡동이 넓은 쪽이 아니다`);
  }
  has(`월세에 따라 ${Math.min(...compared)}곳에서 ${Math.max(...compared)}곳입니다`);
  const eye = eyeHeight(165);
  has(`눈높이보다 10cm 낮게 들면 4.4m가 ${(((4.4 - BEHIND) * eye) / (eye - 0.1) + BEHIND).toFixed(1)}m쯤으로 나옵니다`);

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
  has(above ? `${above}가지는 구간 전체가 더 높습니다` : "구간 전체가 더 높은 것은 없습니다");
  has(gapHeadline(gapRows(site.claims)).join(" "));
});

test("줄자는 1만 원마다 한 칸이고 120만 원 이상은 마지막 칸에 모은다", () => {
  const hist = histogram([-3, 0.4, 49.9, 50, 119.9, 120, 400]);
  assert.deepEqual([hist.length, hist[0], hist[49], hist[50], hist[119], hist[120]], [121, 2, 1, 1, 1, 2]);
  const rents = wolse(contractsFor(book, { scope: "seoul" })).map(convertedRent);
  assert.equal(histogram(rents).reduce((a, b) => a + b, 0), rents.length);
});

test("README에 옮긴 안내 글과 스타일은 코드에 있는 그대로다", () => {
  const rows = readme.split("\n").filter((l) => l.includes("docs/screenshots/state-"));
  assert.equal(rows.length, 6);
  for (const row of rows) {
    const [, , said, file] = row.split("|");
    // 빈 결과의 글은 부르는 동네 화면에 있다
    const code = [file!.match(/`(.+)`/)![1]!, "app/n/[name]/page.tsx"].map(read).join("\n");
    for (const [, words] of said!.matchAll(/"([^"]+)"/g)) assert.ok(code.includes(words!), `${file}에 없는 말: ${words}`);
  }
  const css = readme.match(/```css\n([\s\S]+?)```/)![1]!;
  const source = read("app/site.css");
  for (const line of css.split("\n").map((l) => l.replace(/\/\*.*\*\//, "").trim()).filter((l) => l.includes(";"))) assert.ok(source.includes(line), `site.css에 없는 줄: ${line}`);
});
