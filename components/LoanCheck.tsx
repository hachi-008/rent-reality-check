import { youthLoanClaims } from "../lib/loan-claims.ts";
import { LIMIT, MAX_DEPOSIT, MAX_SHARE, perMonth, YOUTH_LOAN_2027, YOUTH_LOAN_CHECKED, YOUTH_LOAN_SOURCE, YOUTH_RATES } from "../lib/loan-facts.ts";
import { Q_LOAN } from "../lib/site-info.ts";
import type { GenRankSnapshot, House, QuestionWeek } from "../lib/types.ts";
import { CONVERSION_RATES } from "../lib/verdict.ts";
import { fullDate, HOUSE_NAMES, keep, won } from "../lib/words.ts";
import { EmptyState } from "./EmptyState.tsx";
import { GenRankSource } from "./GenRankSource.tsx";

const LOW = YOUTH_RATES[0].ratePercent;
const HIGH = YOUTH_RATES[YOUTH_RATES.length - 1]!.ratePercent;
/** 설명에 쓰는 보증금 */
const EXAMPLE = 2000;
const perThousand = (ratePercent: number) => perMonth(1000, ratePercent);

export function LoanCheck({ answers, models }: { answers: QuestionWeek; models: GenRankSnapshot["models"] }) {
  const claims = youthLoanClaims(answers);
  const official = claims.filter((c) => c.low === LOW && c.high === HIGH).length;
  const rates = Object.values(CONVERSION_RATES);
  return (
    <>
      <section className="section" style={{ paddingTop: 48 }}>
        <h2>버팀목이 처음이라면</h2>
        <p className="read">나라 기금(주택도시기금)으로 전세나 반전세 보증금을 싸게 빌려주는 대출이에요. 신청은 은행에서 해요.</p>
        <p className="read">{keep(`지금 청년전용은 만 19~34세가 대상이에요. 부부합산 연소득 5천만 원(신혼은 7천5백만 원), 순자산 3억 4,500만 원 이하여야 해요. 보증금이 ${won(MAX_DEPOSIT)}을 넘는 집은 안 돼요.`)}</p>
        <p className="read">{keep(`2027년 신규 접수부터는 순자산 3억 7,400만 원까지 돼요. 정부는 2027년부터 나이를 만 ${YOUTH_LOAN_2027.age}세까지, 보증금을 ${won(YOUTH_LOAN_2027.maxDeposit)}까지 넓힌다고 2026년 12월 22일에 발표했어요. 빌리는 한도는 그대로예요. 시작하는 날은 아직 확인하지 못했으니 신청 전에 은행에 물어보세요.`)} <a href={YOUTH_LOAN_2027.source}>{"발표를\u00a0전한\u00a0기사"}</a></p>
        <p className="read">{keep(`보증금을 다 빌려주지는 않아요. 보증금의 ${MAX_SHARE * 100}%와 ${won(LIMIT)} 가운데 작은 금액까지예요. 혼자 사는 만 25세 미만 세대주는 1억 2,000만 원까지예요. 보증금 ${won(EXAMPLE)}인 방이면 ${won(EXAMPLE * MAX_SHARE)}까지 빌리고, ${won(EXAMPLE * (1 - MAX_SHARE))}은 내 돈이 있어야 해요. 그만큼 빌리면 이자는 한 달에 ${won(perMonth(EXAMPLE * MAX_SHARE, LOW))}(연 ${LOW}%)에서 ${won(perMonth(EXAMPLE * MAX_SHARE, HIGH))}(연 ${HIGH}%)이에요.`)}</p>
      </section>
      <section className="section">
        <h2>청년전용 버팀목, 고시 금리는 연 {LOW}~{HIGH}%예요</h2>
        <p className="read">{claims.length > 0 && `AI 답 ${answers.answers.length}개 가운데 ${claims.length}개가 청년전용 금리를 숫자로 말했고, ${official === claims.length ? "모두" : `그중 ${official}개가`} 고시된 범위와 같아요. `}실제 금리는 소득에 따라 정해져요.</p>
        {claims.length === 0 && <EmptyState title="청년전용 금리를 말한 답이 없어요"><p>이번 주에는 어느 AI도 청년전용 버팀목 금리를 숫자로 말하지 않았어요.</p></EmptyState>}
        {[...Map.groupBy(claims, (c) => `${c.low}~${c.high}`)].map(([range, same]) => (
          <div key={range} className="read">
            <p className="quote">“{keep(same[0]!.quote)}”</p>
            <GenRankSource week={answers.week} model={same.map((c) => models.find((m) => m.id === c.modelId)?.name ?? c.modelId).join(", ")} question={Q_LOAN} />
          </div>
        ))}
      </section>
      <section className="section">
        <h2><span className="clause">{keep(`보증금 1,000만 원을 더 빌리면 이자는 월 ${perThousand(LOW).toFixed(1)}만~${won(perThousand(HIGH))} 늘고,`)}</span> <span className="clause">{keep(`서울 평균 전환율이면 월세는 월 ${(perThousand(Math.min(...rates) * 100)).toFixed(1)}만~${won(perThousand(Math.max(...rates) * 100))} 줄어요`)}</span></h2>
        <p className="read">보증금을 올리면 이자가 늘고 월세가 줄어요. 줄어드는 월세가 이자보다 크면 한 달에 나가는 돈이 줄어요. 집주인이 월세를 얼마나 내려 주는지 물어보고 아래 숫자와 견줘 보세요.</p>
        <table className="claims even">
          <thead><tr><th scope="col">부부합산 연소득</th><th scope="col">버팀목 금리</th><th scope="col">늘어나는 이자</th></tr></thead>
          <tbody>{YOUTH_RATES.map((r) => <tr key={r.income}><td>{keep(r.income)}</td><td className="big">연 {r.ratePercent}%</td><td className="big">월 {won(perThousand(r.ratePercent))}</td></tr>)}</tbody>
        </table>
        <table className="claims even">
          <thead><tr><th scope="col">집 종류</th><th scope="col">서울 전월세전환율</th><th scope="col">줄어드는 월세</th></tr></thead>
          <tbody>{Object.entries(CONVERSION_RATES).map(([house, rate]) => <tr key={house}><td>{HOUSE_NAMES[house as House].replace("(", "\u200b(")}</td><td className="big">연 {(rate * 100).toFixed(2)}%</td><td className="big">월 {won(perThousand(rate * 100))}</td></tr>)}</tbody>
        </table>
        <p className="read note">금리: <a href={YOUTH_LOAN_SOURCE}>주택도시기금 청년전용 버팀목전세자금</a> {fullDate(YOUTH_LOAN_CHECKED)} 확인. 전환율: <a href="https://www.reb.or.kr/r-one/">한국부동산원</a> 2026년 10월(오피스텔 40㎡ 이하는 11월). 전환율은 이미 맺은 계약의 평균이라 집주인마다 달라요.</p>
      </section>
    </>
  );
}
