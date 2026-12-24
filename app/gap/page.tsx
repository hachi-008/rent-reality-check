import type { Metadata } from "next";
import { ClaimTable } from "../../components/ClaimTable.tsx";
import { GapTape, GapTitle } from "../../components/GapTape.tsx";
import { GenRankSource } from "../../components/GenRankSource.tsx";
import { StaleNotice } from "../../components/StaleNotice.tsx";
import { areaLines, gapHeadline, gapLines, gapRows, guLines, guMentions } from "../../lib/gap.ts";
import { getSite } from "../../lib/load.ts";
import { genrankEntity, Q_JACHI } from "../../lib/site-info.ts";
import { guRanking, MIN_CONTRACTS } from "../../lib/verdict.ts";
import { ageNote, keep, period, won } from "../../lib/words.ts";

export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const rows = gapRows((await getSite()).claims);
  return { title: gapHeadline(rows).join(" "), description: gapLines(rows).join(" "), alternates: { canonical: "/gap" } };
}

export default async function Gap() {
  const site = await getSite();
  const rows = gapRows(site.claims);
  const claims = rows.flatMap((r) => r.claims);
  const texts = site.jachi.flatMap((w) => w.answers.map((a) => a.text));
  const answers = texts.length;
  const [noArea, areaCount] = areaLines(texts, site.claims);
  const mentions = guMentions(site.places, guRanking(site.book));
  const [mostSaid, cheaper] = guLines(mentions, answers);
  const source = <GenRankSource since={site.weeks.at(-1)} week={site.week} question={Q_JACHI} />;
  return (
    <>
      <div className="in">
        <h1 className="page-title"><GapTitle rows={rows} /></h1>
        <p className="read">{keep(`${site.weeks.length}주 동안 AI가 구간으로 말한 월세를 모았어요. ${gapLines(rows).join(" ")}`)}</p>
        {site.stale[Q_JACHI] && <StaleNotice week={site.week} reason={site.stale[Q_JACHI]} />}
      </div>
      <GapTape rows={rows} />
      <div className="in">
        {source}
        <p className="read">{keep(`계약은 ${period(site.book.from, site.book.to)} 맺고 신고한 새 월세 계약이에요. ${ageNote(site.book.to, site.week)}`)}</p>
        <p style={{ marginTop: 8 }}><a href="/">내가 본 방도 대 보기</a></p>
      </div>

      <section className="in section">
        <h2>{keep(noArea)}</h2>
        <p className="read">{keep(`${areaCount} 같은 돈으로 몇 ㎡를 빌릴 수 있는지는 신고된 계약으로 재 볼 수 있어요.`)}</p>
        <p><a href="/">내 돈으로 방 크기 재 보기</a></p>
        {source}
      </section>

      <section className="in section">
        <h2>{keep(mostSaid)}</h2>
        <p className="read">{keep(`${cheaper} 구끼리 견주려고 여기서는 보증금을 모두 1,000만 원으로 맞춘 월세를 썼어요. 답 수를 누르면 GenRank.com의 그 구로 가요.`)}</p>
        <table className="claims mentions">
          <thead><tr><th scope="col">구</th><th scope="col">맞춘 가운데 값</th><th scope="col">말한 답</th></tr></thead>
          <tbody>
            {mentions.map((m) => ({ ...m, page: site.places.find((p) => p.name === m.gu) })).map((m) => (
              <tr key={m.gu}>
                <th scope="row">{m.page ? <a href={`/n/${encodeURIComponent(m.gu)}`}>{m.gu}</a> : <span>{m.gu}</span>}</th>
                <td>{keep(won(m.median))}</td>
                <td><div>{m.page ? <a href={genrankEntity(m.page.entity.slug)} aria-label={`GenRank.com ${m.gu}, 답 ${m.answers}개`}>{m.answers}개</a> : <span>{m.answers}개</span>}<div className="fit-bar" aria-hidden="true"><i style={{ width: `${(m.answers / answers) * 100}%` }} /></div></div></td>
              </tr>
            ))}
          </tbody>
        </table>
        {source}
      </section>

      <section className="in section">
        <h2>어떻게 셌나요</h2>
        <p className="read">{keep(`“30만 원대”나 “중위 53만~55만 원”처럼 구간으로 말한 것만 셌어요. “30만 원대”는 30만 원부터 39만 원까지예요. 가운데 값이 50만 원인 동네를 두고 “50만~55만 원”이라고 했으면, 가운데 값이 구간 안에 있는 것으로 셌어요. 한 금액이나 순서만 말한 것, 평균이라고 밝힌 것, 계약이 ${MIN_CONTRACTS}건 안 되는 동네를 말한 것은 넣지 않았어요.`)}</p>
        <p className="read">같은 동네를 두고 같은 금액을 되풀이했으면 1가지로 묶었어요. 구를 말한 답은 답마다 한 번만 셌어요. 한 답이 신림동과 봉천동을 다 말해도 관악구 1개예요.</p>
        <p className="read">{keep("AI가 보증금을 밝히지 않은 말은 신고된 월세 그대로 견줬어요. “보증금 1,000만 원 기준”이라고 밝힌 말은 계약도 그렇게 맞춰서 견줬어요.")}</p>
        <p className="read">{keep("AI의 말에는 “이런 매물도 가능하다”고 한 것이 섞여 있어요. 가운데 값보다 싼 방도 실제로 있어요. 이 그림은 AI가 말한 금액이 신고된 계약의 어디쯤에 놓이는지만 보여 줘요.")}</p>
        <p><a href="/how">계산 방법과 한계 더 보기</a></p>
      </section>

      <section className="in section">
        <h2>여기에 쓴 AI의 말 {claims.length}번</h2>
        <ClaimTable claims={claims} />
      </section>
    </>
  );
}
