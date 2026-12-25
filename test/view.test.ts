import assert from "node:assert/strict";
import { test } from "node:test";
import { pack } from "../lib/contracts.ts";
import type { NewWeeks } from "../lib/genrank.ts";
import { Q_JACHI, Q_LOAN } from "../lib/site-info.ts";
import type { AiAnswer, ContractBook, GenRankSnapshot, QuestionWeek } from "../lib/types.ts";
import { build } from "../lib/view.ts";

const answer = (text: string, names: string[], modelId = "a/now"): AiAnswer => ({ modelId, text, entities: names.map((name) => ({ slug: name, name })), domains: ["a.kr"] });
const week = (day: string, ...answers: AiAnswer[]): QuestionWeek => ({ week: day, answers });
const saved = (...weeks: QuestionWeek[]): GenRankSnapshot => ({
  fetchedAt: "", models: [{ id: "a/now", name: "지금 AI", retired: false }],
  questions: { [Q_JACHI]: { slug: Q_JACHI, text: "", weeks }, [Q_LOAN]: { slug: Q_LOAN, text: "", weeks: [week("2026-12-20", answer("답", []))] } },
});
const rents = (deposit: number) => [40, 45, 50, 55, 60, 62, 65, 70, 75, 80].map((rent) => pack({ deposit, rent, area: 20, house: "연립다세대", built: 2000, floor: 2 }));
const book: ContractBook = { from: "2025-10-01", to: "2025-12-31", fetchedAt: "", areaMax: 33, dongs: { "은평구 신사동": rents(1000), "강남구 신사동": rents(1000), "영등포구 당산동": rents(3400) } };
const nothingNew: NewWeeks = { weeks: {}, models: [], stale: {} };

test("여러 구에 있는 동은 말한 순서와 상관없이 늘 구를 붙인 화면이 된다", () => {
  const names = (...order: string[]) => build(saved(week("2026-12-20", answer("답", order))), book, nothingNew).places.map((p) => p.name).sort();
  assert.deepEqual(names("새절"), ["은평구 신사동"]);
  assert.deepEqual(names("새절", "강남구 신사동"), names("강남구 신사동", "새절"));
});

test("같은 곳을 부르는 이름은 한 화면으로 모은다", () => {
  const { places } = build(saved(week("2026-12-20", answer("답", ["상도", "신림·봉천"])), week("2026-12-13", answer("답", ["상도동", "봉천·신림"]))), book, nothingNew);
  assert.deepEqual(places.map((p) => p.answers.length), [2, 2]);
  assert.equal(places[0]!.name, "상도동");
});

test("글에 동 이름이 그대로 있으면 GenRank 동네 목록에 없어도 말한 답이다. 역 이름과 인용 목록은 아니다", () => {
  const { places } = build(saved(
    week("2026-12-20", answer("추천은 망원동입니다.", ["망원동"])),
    week("2026-12-13", answer("마포구 망원동 / 합정동도 좋습니다.", [])),
    week("2026-12-06", answer("망원역 근처를 추천합니다.\n[1] [망원동 원룸 시세 정리](https://a.kr)", [])),
  ), book, nothingNew);
  assert.deepEqual(places.map((p) => [p.name, p.answers.map((a) => a.week)]), [["망원동", ["2026-12-20", "2026-12-13"]]]);
});

test("글에만 적힌 이름도 그 동을 말한 답으로 센다. 역 이름은 세지 않는다", () => {
  const { places } = build(saved(
    week("2026-12-20", answer("추천은 봉천동입니다.", ["봉천동"])),
    week("2026-12-13", answer("조용한 곳을 찾는다면 낙성대 쪽도 좋습니다.", [])),
    week("2026-12-06", answer("낙성대역 근처를 추천합니다.", [])),
  ), book, nothingNew);
  assert.deepEqual(places.map((p) => [p.name, p.answers.map((a) => a.week)]), [["봉천동", ["2026-12-20", "2026-12-13"]]]);
});

test("새 주가 동네 이름을 바꿔도 앞서 쓰던 이름을 안다", () => {
  const before = saved(week("2026-12-20", answer("답", ["홍대입구"])));
  const [old] = build(before, book, nothingNew).places;
  const [now] = build(before, book, { ...nothingNew, weeks: { [Q_JACHI]: [week("2026-12-27", answer("답", ["홍대·합정", "홍대"]))] } }).places.filter((p) => p.names.includes(old!.name));
  assert.notEqual(now!.name, old!.name);
});

test("새 주는 앞에 붙고 이름을 모르는 AI도 빠지지 않는다", () => {
  const site = build(saved(week("2026-12-20", answer("답", ["망원동"]))), book, {
    ...nothingNew, weeks: { [Q_JACHI]: [week("2027-01-03", answer("답", ["망원동"], "b/new"))] }, models: [],
  });
  assert.deepEqual(site.weeks, ["2027-01-03", "2026-12-20"]);
  assert.deepEqual(site.models.map((m) => m.name), ["지금 AI", "b/new"]);
  assert.equal(site.places[0]!.answers[0]!.model, "b/new");
});

test("그 동네를 말한 문장만 옮긴다", () => {
  const { places } = build(saved(week("2026-12-20", answer("면목동은 7호선이 지나는 동네예요. 목동은 학원가가 큰 동네예요. 중구는 도심이라 회사가 가까워요.", ["목동", "중구 (서울)"]))), book, nothingNew);
  const sentences = Object.fromEntries(places.map((p) => [p.name, p.answers[0]!.sentences]));
  assert.deepEqual(sentences, { 목동: ["목동은 학원가가 큰 동네예요."], 중구: ["중구는 도심이라 회사가 가까워요."] });
});

test("보증금 1,000만 원 기준이라고 말한 구간은 그렇게 맞춘 월세로 센다", () => {
  const share = (said: string) => {
    const [claim] = build(saved(week("2026-12-20", answer(said, ["당산동"]))), book, nothingNew).claims;
    assert.ok(claim?.verdict.kind === "band");
    return [claim.verdict.converted, claim.verdict.hits, claim.hist.indexOf(1)];
  };
  // 보증금 3,400만 원을 1,000만 원으로 맞추면 월세가 9.16만 원씩 오른다
  assert.deepEqual(share("당산동 원룸 시세는 월세 62만 ~ 78만 원이에요."), [false, 4, 40]);
  assert.deepEqual(share("당산동 원룸 시세는 보증금 1,000만 원 기준 월세 62만 ~ 78만 원이에요."), [true, 4, 49]);
});
