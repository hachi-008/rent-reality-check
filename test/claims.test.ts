import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { extractClaims } from "../lib/claims.ts";
import type { Claim } from "../lib/types.ts";

const label = ({ placeName, said }: Claim) =>
  said.kind === "band" ? `${placeName} ${said.from}~${said.to}`
  : said.kind !== "extreme" ? `${placeName} ${said.kind === "average" ? "평균" : "중위"} ${said.value}${said.to ? `~${said.to}` : ""}`
  : `${placeName} 가장 ${said.end === "lowest" ? "낮음" : "높음"}`;
const read = (text: string) => extractClaims({ modelId: "m", text }, "2026-12-20").map(label);

type Fixture = { week: string; modelId: string; text: string; expected: string[] };
const answers: Fixture[] = JSON.parse(readFileSync(new URL("fixtures/answers.json", import.meta.url), "utf8"));

for (const { week, modelId, text, expected } of answers) {
  test(`실제 답 ${week} ${modelId}`, () => {
    const claims = extractClaims({ modelId, text }, week);
    assert.deepEqual(claims.map(label).sort(), [...expected].sort());
    for (const c of claims) {
      assert.ok(text.includes(c.quote), "인용은 답에 있는 그대로다");
      assert.ok(!c.quote.includes("\n"));
      assert.equal(c.week, week);
      assert.equal(c.modelId, modelId);
    }
  });
}

test("이름이 여러 구에 있으면 구를 붙여 부른 것만 뽑는다", () => {
  const claims = extractClaims({ modelId: "m", text: "은평구 신사동은 월세 45만 원대예요. 신사동은 월세 100만 원대예요." }, "w");
  assert.deepEqual(claims.map((c) => c.place), [{ scope: "dongs", gu: "은평구", dongs: ["은평구 신사동"] }]);
});

test("다른 도시의 같은 이름은 서울 동네로 보지 않는다", () => {
  const claims = extractClaims({ modelId: "m", text: "부산광역시 강서구는 월세 35만 원대예요. 대전시 대흥동은 월세 35만 원대예요. 부천시 중동은 월세 45만 원대예요. 인천광역시 중구는 월세 40만 원대예요." }, "w");
  assert.deepEqual(claims.map((c) => c.place.scope), ["outside", "outside", "outside", "outside"]);
});

test("제목이 두 동네를 함께 부르면 앞 금액은 둘 다의 것이다", () => {
  assert.deepEqual(read("#### 관악구 신림·봉천동\n원룸의 월세를 50만 ~ 55만원, 신림동의 낮은 가격대를 30만원대부터 제시합니다."), ["신림동 50~56", "봉천동 50~56"]);
});

test("표는 열 제목으로 월세 칸을 가려 읽는다", () => {
  const table = "| 동네 | 보증금 | 평균 월세 | 관리비 |\n|---|---|---|---|\n| 신림동 | 50만~100만 원 | 45만 원 | 10만~12만 원 |";
  assert.deepEqual(read(table), ["신림동 평균 45"]);
});

test("말한 금액은 AI가 쓴 대로 옮긴다", () => {
  const labels = (text: string) => extractClaims({ modelId: "m", text }, "w").map((c) => c.label);
  for (const [text, expected] of [
    ["신림동은 월세 30만 원대 초반이에요.", "30만 원대 초반"],
    ["신림동은 월세 50만~54만 원이에요.", "50만~54만 원"],
    ["신림동은 월세 30만~45만 원대예요.", "30만~45만 원대"],
    ["신림동은 월세 47만 원대예요.", "47만 원대"],
    ["신림동은 평균 월세가 46~50만 원이에요.", "평균 46만~50만 원"],
    ["신림동 원룸의 월세 중위 시세는 **53만 ~ 55만원**이에요.", "중위 53만~55만 원"],
    ["신림동은 월세가 61만 8천 원 수준이에요.", "61.8만 원"],
  ] as const) assert.deepEqual(labels(text), [expected]);
});

test("평균과 중위 값을 가린다", () => {
  const [mean, median] = ["평균", "중위"].map((word) => extractClaims({ modelId: "m", text: `신림동 원룸의 ${word} 월세는 50만 원이에요.` }, "w")[0]!.said);
  assert.deepEqual([mean, median], [{ kind: "average", value: 50 }, { kind: "median", value: 50 }]);
});

test("같은 말은 한 번만 센다", () => {
  assert.deepEqual(read("신림동은 월세 40만 원대예요. 다시 말해 신림동은 월세 40만 원대예요."), ["신림동 40~50"]);
});

test("비싼 쪽과 싼 쪽을 가린다", () => {
  assert.deepEqual(read("서울에서 월세가 가장 비싼 곳은 강남구예요."), ["강남구 가장 높음"]);
  assert.deepEqual(read("노원구는 서울에서 월세가 가장 싼 구예요."), ["노원구 가장 낮음"]);
});

const said = "신림동은 월세 50만 원대예요.";
test("기준 문장은 뽑힌다", () => assert.deepEqual(read(said), ["신림동 50~60"]));

for (const [why, text] of Object.entries({
  보증금: "신림동 원룸은 보증금 100만 원 정도예요.",
  관리비: "신림동 원룸은 관리비가 15만 원 정도예요.",
  생활비: "신림동은 월세를 더한 생활비가 90만 원 정도예요.",
  식비: "신림동은 월세 말고 식비가 30만 원 정도예요.",
  "전세 보증금": "신림동 원룸은 전세 1억 200만 원 정도예요.",
  절약액: "신림동으로 옮기면 월세 10~15만 원을 아낄 수 있어요. 신림동은 월세 10만 원 절약돼요.",
  차액: "신림동은 강남보다 월세가 30만 원 저렴해요.",
  고시원: "신림동 고시원은 월세 25만 원대예요.",
  쉐어하우스: "신림동 쉐어하우스는 월세 35만 원대예요.",
  하숙: "신림동은 하숙이 월세 60만 원대예요.",
  투룸: "신림동은 투룸 월세가 80만 원대예요.",
  예산: "월세 예산 50만 원이면 신림동을 보세요. 예산이 월세 50만 원대인 분께 신림동은 무난해요.",
  지원금: "관악구는 월세 20만 원 지원을 받을 수 있어요.",
  "지원 제도": "관악구는 청년월세지원으로 월 최대 20만 원을 받아요.",
  "제목 아래의 지원금": "## 관악구\n- 청년월세 지원금은 월 20만 원이에요.",
  "오르내린 금액": "신림동은 월세가 10만 원 내려 지금은 살 만해요. 신림동은 월세가 12만 원 하락했어요. 신림동은 월세가 10만 원 오른 상태예요.",
  "다른 비용": "신림동은 월세 말고 이사비 30만 원, 중개수수료 30만 원, 계약금 50만 원이 들어요. 신림동은 월세 포함 총 주거비 60만 원이에요.",
  "없다는 말": "신림동은 월세 30만 원대는 거의 없어요.",
  "한쪽이 열린 금액": "신림동은 월세 40만 원대부터예요. 신림동은 월세 60만 원 이하예요.",
  "한 집의 값": "신림동은 월세 45만 원에 구한 후기가 있어요.",
  "어느 쪽인지 모르는 금액": "신림동과 역삼동은 월세가 각각 50만 원대와 90만 원대예요.",
  "가는 곳": "강남까지 20분이고 월세는 50만 원대예요.",
  "동네가 아닌 말": "신림선 주변은 월세 50만 원대예요. 강남역은 월세 90만 원대예요.",
  "여러 동네를 묶은 제목": "## 강남구와 관악구\n월세는 50만 원대예요.",
  "순위가 아닌 말": "관악구는 월세가 가장 저렴한 편이에요. 노원구는 월세가 가장 낮은 지역 중 하나예요. 도봉구는 월세가 가장 낮지는 않아요.",
  "월세가 아닌 순위": "관악구는 1인 가구 비율이 가장 높고 월세도 저렴해요.",
})) {
  test(`뽑지 않는다: ${why}`, () => assert.deepEqual(read(text), []));
}
