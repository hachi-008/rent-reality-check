import assert from "node:assert/strict";
import { test } from "node:test";
import { fitBudget, monthlyCost } from "../lib/budget.ts";
import { youthLoanClaims } from "../lib/loan-claims.ts";
import { youthLoan } from "../lib/loan-facts.ts";
import type { Budget, Contract } from "../lib/types.ts";

const home = (deposit: number, rent: number, house: Contract["house"] = "연립다세대"): Contract => ({ deposit, rent, area: 20, house, built: 2000, floor: 2 });
const loan = { limit: 15000, ratePercent: 2.4, maxShare: 0.8, maxDeposit: 30000 };
const budget = (more: Partial<Budget> = {}): Budget => ({ cash: 1000, monthly: 50, loan, houses: ["연립다세대", "단독다가구"], ...more });

test("내 돈으로 되는 보증금이면 월세만 든다", () => {
  assert.equal(monthlyCost(home(1000, 50), budget({ loan: null })), 50);
  assert.equal(monthlyCost(home(0, 45), budget({ loan: null })), 45);
});

test("모자란 보증금은 이자로 바꾼다", () => {
  assert.equal(monthlyCost(home(5000, 30), budget()), 38); // 4,000 × 2.4% ÷ 12 = 8
  assert.equal(monthlyCost(home(10000, 0), budget({ cash: 2000 })), 16); // 전세도 같은 식
});

test("빌릴 수 없는 계약", () => {
  assert.equal(monthlyCost(home(1001, 30), budget({ loan: null })), null);
  assert.equal(monthlyCost(home(5000, 30), budget({ cash: 999 })), null); // 보증금의 80%인 4,000을 넘김
  assert.equal(monthlyCost(home(20000, 0), budget({ cash: 5000 })), 30); // 한도 15,000에 딱 맞음
  assert.equal(monthlyCost(home(20000, 0), budget({ cash: 4999 })), null);
  assert.equal(monthlyCost(home(30000, 0), budget({ cash: 25000 })), 10); // 보증금 3억까지
  assert.equal(monthlyCost(home(30001, 0), budget({ cash: 25000 })), null);
});

test("고른 집 종류 가운데 한 달 값이 예산 안인 계약을 센다", () => {
  const contracts = [home(1000, 50), home(1000, 51), home(5000, 30), home(5000, 0), home(50000, 0), home(500, 20, "오피스텔")];
  // 든 것: 50, 38, 8. 빠진 것: 51(예산 초과), 5억 전세(한도 초과), 오피스텔(고르지 않음)
  assert.deepEqual(fitBudget(contracts, budget()), { n: 5, fits: 3, share: 0.6 });
});

test("맞는 계약이 없거나 집 종류를 고르지 않은 경우", () => {
  assert.deepEqual(fitBudget([home(1000, 90)], budget()), { n: 1, fits: 0, share: 0 });
  assert.deepEqual(fitBudget([home(1000, 40)], budget({ houses: [] })), { n: 0, fits: 0, share: 0 });
});

test("청년전용 버팀목 금리는 소득으로 정하고 중소기업 우대를 뺀다", () => {
  assert.deepEqual([youthLoan(0, false), youthLoan(1, true), youthLoan(3, true)].map((l) => l.ratePercent), [2.2, 2.2, 3]);
});

test("답이 말한 청년전용 금리를 읽는다", () => {
  const read = (text: string) => youthLoanClaims({ week: "w", answers: [{ modelId: "m", text, entities: [], domains: [] }] }).map((c) => [c.low, c.high, c.quote]);
  assert.deepEqual(read("- **청년 전용 버팀목**: 연 2.2% \\~ 3.3%"), [[2.2, 3.3, "청년 전용 버팀목: 연 2.2% ~ 3.3%"]]);
  assert.deepEqual(read("청년전용은 소득에 따라 달라요. 신혼부부전용은 연 1.9~3.3%예요."), []);
});
