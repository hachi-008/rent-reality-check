import type { Budget } from "./types.ts";

/** 청년전용 버팀목전세자금. 주택도시기금 안내 페이지에서 2026-12-22에 확인. */
export const YOUTH_LOAN_SOURCE = "https://nhuf.molit.go.kr/FP/FP05/FP0502/FP05020301.jsp";
export const YOUTH_LOAN_CHECKED = "2026-12-22";
export const YOUTH_RATES = [
  { income: "2천만 원까지", ratePercent: 2.2 },
  { income: "4천만 원까지", ratePercent: 2.5 },
  { income: "6천만 원까지", ratePercent: 2.9 },
  { income: "7천5백만 원까지", ratePercent: 3.3 },
] as const;
/** 중소기업에 다니는 청년 우대(최대 4년) */
export const SMALL_COMPANY_CUT = 0.3;
export const LIMIT = 15000;
export const MAX_SHARE = 0.8;
/** 보증금이 이보다 크면 빌릴 수 없다. */
export const MAX_DEPOSIT = 30000;
/** 2026-12-22에 발표한 2027년 변경. 시행일이 나오면 위 기준을 바꾸고 이 줄을 지운다. */
export const YOUTH_LOAN_2027 = { age: 39, maxDeposit: 40000, source: "https://biz.sbs.co.kr/article/20000354316" };

/** 빌린 돈이나 보증금을 한 달 금액으로 바꾼 값 */
export const perMonth = (amount: number, ratePercent: number) => (amount * ratePercent) / 100 / 12;

export const youthLoan = (income: number, smallCompany: boolean): NonNullable<Budget["loan"]> => ({
  limit: LIMIT,
  maxShare: MAX_SHARE,
  maxDeposit: MAX_DEPOSIT,
  ratePercent: Math.round((YOUTH_RATES[income]!.ratePercent - (smallCompany ? SMALL_COMPANY_CUT : 0)) * 10) / 10,
});

export const START_BUDGET: Budget = { cash: 1000, monthly: 50, loan: null, houses: ["단독다가구", "연립다세대", "오피스텔"] };
