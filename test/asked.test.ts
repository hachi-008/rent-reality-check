import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ASKED, askedLine, askedTotal, countWeek, type Asked } from "../lib/asked.ts";
import { Q_JACHI } from "../lib/site-info.ts";
import type { GenRankSnapshot } from "../lib/types.ts";

const read = (path: string) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"));
const week = (...texts: string[]) => countWeek({ week: "2026-12-20", answers: texts.map((text, i) => ({ modelId: `m${i}`, text, entities: [], domains: [] })) });

test("살펴볼 것과 하라는 말이 한 문장에 같이 있어야 센다", () => {
  assert.equal(week("관리비에 무엇이 들어 있는지 확인하세요.").said.fee, 1);
  assert.equal(week("관리비가 5만 원이에요. 계약서를 확인하세요.").said.fee, 0);
  assert.equal(week("관리비를 확인하세요.\n관리비를 꼭 비교하세요.").said.fee, 1, "한 답은 한 번만 센다");
  assert.equal(week("관리비를 확인하세요.", "관리비를 확인하세요.").said.fee, 2);
  assert.equal(week("평면도와 전용면적을 확인할 수 있어요.").said.size, 0, "앱의 기능을 소개한 말");
});

test("방 크기는 보라고 한 말만 세고 문장을 남긴다", () => {
  const { said, size } = week("- **방 크기**: 개인실 면적은 지점마다 차이가 크니 직접 보는 것이 정확합니다. [1, 2]", "비용은 방 크기에 따라 달라지니 관리비를 비교하세요.", "공용 공간의 크기를 확인하세요.", "방 크기를 줄이는 대신 공용공간이 넓은 편이 좋은지 정하세요.");
  assert.equal(said.size, 1);
  assert.deepEqual(size, [{ modelId: "m0", text: "방 크기: 개인실 면적은 지점마다 차이가 크니 직접 보는 것이 정확합니다." }]);
});

test("재는 방법을 말한 답을 놓치지 않고, 헛걸음과 첫걸음은 세지 않는다", () => {
  const how = ["줄자를 가져가서 벽 길이를 재세요.", "방 가로와 세로를 걸음으로 재면 돼요.", "침대가 들어가는지 확인하세요.", "방을 직접 재 보세요."];
  assert.equal(week(...how).how.length, how.length);
  assert.equal(week("헛걸음 보상제를 운영해요.", "첫걸음으로 좋은 앱이에요.", "골목길 가로등을 확인하세요.").how.length, 0);
});

const asked = read("data/asked.json") as Asked[];
test("저장본은 고른 질문을 모두, 같은 주만큼 담고 있다", () => {
  assert.deepEqual(asked.map((q) => q.slug), ASKED);
  const jachi = (read("data/genrank.json") as GenRankSnapshot).questions[Q_JACHI]!;
  for (const q of asked) assert.deepEqual(q.weeks.map((w) => w.week), jachi.weeks.map((w) => w.week), q.text);
  assert.deepEqual(asked[0]!.weeks, jachi.weeks.map(countWeek), "답 글이 저장된 질문은 지금 규칙으로 다시 세어도 같다");
});

test("한 줄은 재는 방법을 말한 답이 생기면 따라 바뀐다", () => {
  const total = askedTotal([week("방 크기를 확인하세요."), week("관리비를 확인하세요.")]);
  assert.equal(total.answers, 2);
  assert.equal(askedLine(total), "AI 답 2개 중 방 재는 방법을 알려 준 답은 없어요");
  assert.equal(askedLine(askedTotal([week("방 크기를 확인하고 줄자로 재세요.")])), "AI 답 1개 중 방 재는 방법을 알려 준 답은 1개예요");
});
