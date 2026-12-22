import type { Metadata } from "next";
import { StaleNotice } from "../../components/StaleNotice.tsx";
import { getSite } from "../../lib/load.ts";
import { wolse } from "../../lib/view.ts";
import { genrankQuestion, Q_JACHI } from "../../lib/site-info.ts";
import { contractsFor, median, MIN_CONTRACTS } from "../../lib/verdict.ts";
import { ageNote, breakable, count, period } from "../../lib/words.ts";

export const revalidate = 3600;
export const metadata: Metadata = {
  title: "AI가 말한 서울 자취 동네 모두",
  description: "AI가 사회초년생에게 말한 서울 동네와, 그 동네에서 신고된 새 월세 계약 수를 모았어요.",
  alternates: { canonical: "/n" },
};

export default async function Places() {
  const site = await getSite();
  return (
    <div className="in">
      <h1 className="page-title">AI가 말한 서울 자취 동네</h1>
      <p className="read">{period(site.weeks.at(-1)!, site.week)} 매주 AI가 답한 동네예요. 많이 나온 순서이고, 좋은 순서가 아니에요. 보증금과 월세는 {period(site.book.from, site.book.to)} 맺고 신고한 새 월세 계약의 가운데 값이에요. {ageNote(site.book.to, site.week)} <a href={genrankQuestion(Q_JACHI)}>GenRank.com 질문 원문</a></p>
      {site.stale[Q_JACHI] && <StaleNotice week={site.week} reason={site.stale[Q_JACHI]} />}
      <table className="claims places">
        <thead><tr><th scope="col">동네</th><th scope="col">말한 답</th><th scope="col">새 계약</th><th scope="col">보증금 (만&nbsp;원)</th><th scope="col">월세 (만&nbsp;원)</th></tr></thead>
        <tbody>
          {site.places.map((p) => ({ p, rents: wolse(contractsFor(site.book, p.place)) })).map(({ p, rents }) => (
            <tr key={p.name}>
              <td className="big"><a href={`/n/${encodeURIComponent(p.name)}`}>{breakable(p.name)}</a></td>
              <td>{p.answers.length}개</td>
              <td>{count(rents.length)}</td>
              {rents.length < MIN_CONTRACTS ? <td colSpan={2}>{MIN_CONTRACTS}건이 안 됨</td> : <><td>{median(rents.map((c) => c.deposit)).toLocaleString("ko-KR")}</td><td>{median(rents.map((c) => c.rent)).toLocaleString("ko-KR")}</td></>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
