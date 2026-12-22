import type { QuestionWeek } from "./types.ts";

export type LoanClaim = { modelId: string; low: number; high: number; quote: string };

/** 전세대출 답에서 "청년전용 … 연 2.2~3.3%"를 말한 대목을 답마다 하나씩 뽑는다. */
export function youthLoanClaims({ answers }: QuestionWeek): LoanClaim[] {
  return answers.flatMap(({ modelId, text }) => {
    for (const line of text.replace(/\*\*|\\(?=~)/g, "").split("\n")) {
      const m = line.match(/청년\s*전용(?:(?!신혼|일반)[^\n%])*?(\d\.\d+)\s*%?\s*[~∼–-]\s*(\d\.\d+)\s*%/);
      if (m) return [{ modelId, low: Number(m[1]), high: Number(m[2]), quote: m[0].trim() }];
    }
    return [];
  });
}
