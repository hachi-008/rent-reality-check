import { genrankQuestion, Q_JACHI } from "../lib/site-info.ts";
import type { Checked } from "../lib/view.ts";
import { count, keep, percent, won } from "../lib/words.ts";

function Outcome({ verdict: v, rank }: Checked) {
  switch (v.kind) {
    case "band": return <><b className="big">{percent(v.share)}</b> {count(v.n)} 중 {count(v.hits)}<br />{v.converted ? "보증금을 1,000만 원으로 맞춰 셈" : "신고된 월세 그대로 셈"}</>;
    case "average": return <><b className="big">평균 {won(v.mean)}</b> {count(v.n)}{v.villaMean !== null && <><br />연립·다세대만 세면 {won(v.villaMean)}</>}<br />보증금을 1,000만 원으로 맞춰 셈</>;
    case "median": return <><b className="big">가운데 값 {won(v.rentMedian)}</b> {count(v.n)}<br />보증금 가운데 값 {won(v.depositMedian)}</>;
    case "rank": return <><b className="big">{rank}</b> 서울 {v.of}개 구 중</>;
    case "tooFew": return <>계약 {count(v.n)}뿐이라 계산 안 함</>;
    case "notCompared": return <>서울 계약과 맞출 수 없음</>;
  }
}

/** 한 문장이 여러 동네를 말하면 문장은 한 번만 쓰고 동네마다 한 줄씩 잰다. */
export function ClaimTable({ claims }: { claims: Checked[] }) {
  const sentences = [...Map.groupBy(claims, (c) => `${c.week} ${c.model} ${c.quote}`).values()];
  return (
    <table className="claims said">
      <thead><tr><th scope="col">AI가 한 말</th><th scope="col">동네</th><th scope="col">말한 금액</th><th scope="col">신고된 새 월세 계약</th></tr></thead>
      {sentences.map((same) => (
        <tbody key={same[0]!.id}>
          {same.map((c, i) => (
            <tr key={c.id}>
              {i === 0 && (
                <td rowSpan={same.length} className="words">
                  “{keep(c.quote)}”
                  <p className="source">{c.model}, 측정{"\u00a0"}주{"\u00a0"}{c.week} <a href={genrankQuestion(Q_JACHI)}>출처: GenRank.com 원문</a></p>
                </td>
              )}
              <td className="big">{c.placeHref ? <a href={c.placeHref}>{c.placeName}</a> : c.placeName}</td>
              <td className="big ai">{c.said}</td>
              <td className="real"><Outcome {...c} /></td>
            </tr>
          ))}
        </tbody>
      ))}
    </table>
  );
}

/** 한 동네 화면: 같은 금액은 결과를 한 번만 쓰고 그 아래에 말한 답을 모은다. "가장 낮음"과 "7번째로 낮음"이 엇갈려 읽히지 않게 누구의 숫자인지 적는다. */
export function PlaceClaims({ claims }: { claims: Checked[] }) {
  return (
    <dl className="amounts">
      {[...Map.groupBy(claims, (c) => c.said).values()].map((same) => (
        <div key={same[0]!.said}>
          <dt><p><span className="who">AI 말</span><b className="big">{same[0]!.said}</b></p><p><span className="who">계약</span><span><Outcome {...same[0]!} /></span></p></dt>
          {same.map((c) => (
            <dd key={c.id}>“{keep(c.quote)}”<p className="source">{c.model}, 측정{"\u00a0"}주{"\u00a0"}{c.week} <a href={genrankQuestion(Q_JACHI)}>출처: GenRank.com 원문</a></p></dd>
          ))}
        </div>
      ))}
    </dl>
  );
}
