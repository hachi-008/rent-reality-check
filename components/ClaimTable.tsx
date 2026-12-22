import { genrankQuestion, Q_JACHI } from "../lib/site-info.ts";
import type { Checked } from "../lib/view.ts";
import { count, percent, won } from "../lib/words.ts";

function Outcome({ verdict: v, rank }: Checked) {
  switch (v.kind) {
    case "band": return <><b className="big">{percent(v.share)}</b> {count(v.n)} 중 {count(v.hits)}{v.converted && <><br />보증금을 1,000만 원으로 맞춰 셈</>}</>;
    case "average": return <><b className="big">평균 {won(v.mean)}</b> {count(v.n)}{v.villaMean !== null && <><br />연립·다세대만 세면 {won(v.villaMean)}</>}</>;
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
                  “{c.quote}”
                  <p className="source">{c.model}, 측정 주 {c.week} <a href={genrankQuestion(Q_JACHI)}>GenRank.com 원문</a></p>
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

/** 한 동네 화면: 같은 금액은 결과를 한 번만 쓰고 그 아래에 말한 답을 모은다. */
export function PlaceClaims({ claims }: { claims: Checked[] }) {
  return (
    <dl className="amounts">
      {[...Map.groupBy(claims, (c) => c.said).values()].map((same) => (
        <div key={same[0]!.said}>
          <dt><b className="big">{same[0]!.said}</b><p><Outcome {...same[0]!} /></p></dt>
          {same.map((c) => (
            <dd key={c.id}>“{c.quote}”<p className="source">{c.model}, 측정 주 {c.week} <a href={genrankQuestion(Q_JACHI)}>GenRank.com 원문</a></p></dd>
          ))}
        </div>
      ))}
    </dl>
  );
}
