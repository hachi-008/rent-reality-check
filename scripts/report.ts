import { readFileSync } from "node:fs";
import { extractClaims } from "../lib/claims.ts";
import type { Claim, ContractBook, GenRankSnapshot, Verdict } from "../lib/types.ts";
import { judge } from "../lib/verdict.ts";
import { percent } from "../lib/words.ts";

const read = <T>(path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8")) as T;
const snapshot = read<GenRankSnapshot>("../data/genrank.json");
const book = read<ContractBook>("../public/rent/seoul.json");

function verdictText(v: Verdict): string {
  switch (v.kind) {
    case "band": return `${v.n}건 중 ${v.hits}건 ${percent(v.share)}, 가운데 값 ${v.depositMedian}/${v.rentMedian}${v.converted ? " (보증금 1,000만 원 기준)" : ""}`;
    case "average": return `${v.n}건 환산 평균 ${v.mean.toFixed(1)}, 그 이하 ${percent(v.atOrBelow)}`;
    case "median": return `${v.n}건 가운데 값 ${v.depositMedian}/${v.rentMedian}, 그 이하 ${percent(v.atOrBelow)}`;
    case "rank": return `${v.of}개 구 중 싼 순서 ${v.rank}위, 환산 가운데 값 ${v.median.toFixed(1)}`;
    case "tooFew": return `계약 ${v.n}건뿐`;
    case "notCompared": return `검산 안 함(${v.reason})`;
  }
}
const line = (c: Claim) => [c.week, c.modelId, c.placeName, c.label, verdictText(judge(book, c)), c.quote].join("\t");

console.log(`계약일 ${book.from}~${book.to}`);
for (const { week, answers } of snapshot.questions["realestate-best-general"]!.weeks)
  for (const answer of answers) for (const claim of extractClaims(answer, week)) console.log(line(claim));
