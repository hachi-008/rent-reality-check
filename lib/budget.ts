import type { Budget, Contract } from "./types.ts";

/** 월세 + 모자란 보증금을 빌린 이자. 빌릴 수 없는 계약이면 null. */
export function monthlyCost({ deposit, rent }: Contract, { cash, loan }: Budget): number | null {
  const need = Math.max(0, deposit - cash);
  if (need === 0) return rent;
  if (!loan || deposit > loan.maxDeposit || need > loan.limit || need > loan.maxShare * deposit) return null;
  return rent + (need * loan.ratePercent) / 100 / 12;
}

export function fitBudget(contracts: Contract[], budget: Budget) {
  const considered = contracts.filter((c) => budget.houses.includes(c.house));
  const n = considered.length;
  const fits = considered.filter((c) => (monthlyCost(c, budget) ?? Infinity) <= budget.monthly).length;
  return { n, fits, share: n ? fits / n : 0 };
}
