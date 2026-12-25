import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BudgetRuler } from "../../../components/BudgetRuler.tsx";
import { CheckMemo } from "../../../components/CheckMemo.tsx";
import { PlaceClaims } from "../../../components/ClaimTable.tsx";
import { EmptyState } from "../../../components/EmptyState.tsx";
import { GenRankSource } from "../../../components/GenRankSource.tsx";
import { StaleNotice } from "../../../components/StaleNotice.tsx";
import { Tape } from "../../../components/Tape.tsx";
import { fitBudget } from "../../../lib/budget.ts";
import { START_BUDGET } from "../../../lib/loan-facts.ts";
import { kakaoMap, Q_JACHI } from "../../../lib/site-info.ts";
import { contractsFor, histogram, median, MIN_CONTRACTS, profileOf, wolse } from "../../../lib/verdict.ts";
import { getSite } from "../../../lib/load.ts";
import { ageNote, breakable, count, HOUSE_NAMES, josa, keep, nameIn, period, shorten, shortName, won } from "../../../lib/words.ts";

export const revalidate = 3600;

async function load(params: Promise<{ name: string }>) {
  const name = nameIn((await params).name);
  const site = await getSite();
  const page = site.places.find((p) => p.name === name);
  if (!page) return null;
  const contracts = contractsFor(site.book, page.place);
  return { site, page, contracts, rents: wolse(contracts) };
}

export async function generateStaticParams() {
  return (await getSite()).places.map((p) => ({ name: p.name }));
}

export async function generateMetadata({ params }: { params: Promise<{ name: string }> }): Promise<Metadata> {
  const found = await load(params);
  if (!found) return {};
  const { page, rents, site } = found;
  const enough = rents.length >= MIN_CONTRACTS;
  return {
    title: `${page.name} 자취 월세, AI가 말한 금액과 실제 계약`,
    description: enough
      ? `${page.name} 원룸 새 월세 계약 ${count(rents.length)}의 가운데 값은 보증금 ${won(median(rents.map((c) => c.deposit)))}에 월 ${won(median(rents.map((c) => c.rent)))}이에요. AI가 ${page.name}에 대해 한 말과 나란히 봐요(${period(site.book.from, site.book.to)}).`
      : `AI가 ${page.name}에 대해 한 말을 모았어요. 신고된 새 월세 계약은 ${count(rents.length)}이에요.`,
    alternates: { canonical: `/n/${encodeURIComponent(page.name)}` },
  };
}

export default async function PlaceDetail({ params }: { params: Promise<{ name: string }> }) {
  const found = await load(params);
  if (!found) notFound();
  const { site, page, contracts, rents } = found;
  const enough = rents.length >= MIN_CONTRACTS;
  const profile = profileOf(rents);
  // "신촌"처럼 이름만 봐서는 어느 동을 셌는지 알 수 없는 곳
  const names = page.place.scope === "dongs" && page.place.dongs.length > 1 ? page.place.dongs.map((d) => d.split(" ")[1]!) : [];
  const dongs = names.some((d) => !page.name.includes(d)) ? names.join(", ") : null;
  const claims = site.claims.filter((c) => c.placeHref === `/n/${encodeURIComponent(page.name)}`);
  // 줄자의 막대는 신고된 월세 그대로라, 보증금을 맞춰 센 구간은 얹지 않는다
  const band = claims.find((c) => c.verdict.kind === "band" && !c.verdict.converted);
  // 금액을 말한 문장은 위에서 이미 보여 줬으므로 뺀다
  const other = page.answers
    .flatMap((a) => a.sentences.map((sentence) => ({ ...a, sentence })))
    .filter(({ sentence }, i, all) => !claims.some((c) => c.quote === shorten(sentence)) && all.findIndex((x) => x.sentence === sentence) === i)
    .slice(0, 4);
  const domains = Object.entries(Object.groupBy(page.answers.flatMap((a) => a.domains), (d) => d)).map(([d, xs]) => [d, xs!.length] as const).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const { gu } = page.place;
  const inGu = site.places.filter((p) => p !== page && p.place.gu === gu && (page.place.scope === "gu" || p.place.scope === "gu"));
  const models = site.models.filter((m) => !m.retired || page.answers.some((a) => a.modelId === m.id));

  return (
    <>
      <div className="in">
        <h1 className="page-title">{breakable(page.name)}</h1>
        <p className="read">{period(site.book.from, site.book.to)} 맺고 신고한 새 월세 계약이에요. 임대면적 {site.book.areaMax}㎡ 이하이고 아파트는 뺐어요. {ageNote(site.book.to, site.week)}{dongs && ` ${josa(dongs, "을", "를")} 함께 셌어요.`}</p>
        <p style={{ marginTop: 8 }}><a href={`/?n=${encodeURIComponent(page.name)}`}>이 동네에서 본 방 대 보기</a>{page.place.scope === "dongs" && inGu.map((p) => <span key={p.name}>, <a href={`/n/${encodeURIComponent(p.name)}`}>{p.name} 전체 보기</a></span>)}</p>
        <p style={{ marginTop: 8 }}><a href={kakaoMap(`${shortName(page.name)} 부동산`)}>카카오맵에서 {shortName(page.name)} 부동산 찾기</a></p>
        {site.stale[Q_JACHI] && <StaleNotice week={site.week} reason={site.stale[Q_JACHI]} />}
      </div>
      {enough ? (
        <>
          <Tape hist={histogram(rents.map((c) => c.rent))} mark={band?.mark ?? null} summary={band ? band.result : `${page.name} 월세 분포. 계약 ${count(rents.length)}`} />
          <div className="in">
            <p className="result">{keep(`새 월세 계약 ${count(rents.length)}의 가운데 값은 보증금 ${won(median(rents.map((c) => c.deposit)))}에 월 ${won(median(rents.map((c) => c.rent)))}이에요.`)}</p>
            {profile && <p className="read">{keep(`면적 가운데 값은 ${profile.areaMedian}㎡이고, ${Math.round(profile.houseShare * 100)}%가 ${josa(HOUSE_NAMES[profile.house], "이에요", "예요")}.${profile.builtMedian ? ` 절반은 ${Math.floor(profile.builtMedian)}년이나 그 전에 지은 건물이에요.` : ""}`)}</p>}
          </div>
        </>
      ) : (
        <div className="in section"><EmptyState title={`신고된 새 월세 계약이 ${count(rents.length)}이에요`}><p>{MIN_CONTRACTS}건이 안 되면 비율과 가운데 값을 내지 않아요. 아래에서 AI가 한 말은 볼 수 있어요.</p></EmptyState></div>
      )}

      <section className="in section">
        <h2>AI가 말한 {page.name} 월세</h2>
        {claims.length > 0 ? <PlaceClaims claims={claims} /> : (
          <EmptyState title="맞춰 볼 금액을 찾지 못했어요"><p>AI가 {josa(page.name, "을", "를")} 추천하기는 했지만, 이 동네 월세라고 짚어 말한 금액은 찾지 못했어요.</p></EmptyState>
        )}
      </section>

      {page.place.scope === "gu" && inGu.length > 0 && (
        <section className="in section">
          <h2>{gu} 안에서 AI가 말한 동네</h2>
          <ul className="names">{inGu.map((p) => <li key={p.name}><a href={`/n/${encodeURIComponent(p.name)}`}>{breakable(p.name)}</a></li>)}</ul>
        </section>
      )}

      <section className="in section">
        <h2>{other.length > 0 ? `AI는 ${josa(page.name, "을", "를")} 이렇게 말했어요` : `AI가 ${josa(page.name, "을", "를")} 말한 주`}</h2>
        {other.map((a) => (
          <div key={a.sentence} className="read">
            <p className="quote">“{keep(a.sentence)}”</p>
            <GenRankSource week={a.week} model={a.model} question={Q_JACHI} />
          </div>
        ))}
        {other.length > 0 && <h3>주마다 말했는지</h3>}
        <p>표시한 칸이 그 AI가 {josa(page.name, "을", "를")} 말한 주예요. 짧은 줄은 말하지 않은 주예요.</p>
        <div className="scroll" role="region" aria-label="주마다 말했는지" tabIndex={0}>
          <table className="weeks">
            <thead>
              <tr><th scope="col" rowSpan={2}>AI</th>{[...Map.groupBy(site.weeks.toReversed(), (w) => Number(w.slice(5, 7)))].map(([month, days], i) => <th key={month} scope="colgroup" colSpan={days.length} className={i ? "month" : undefined}>{month}월</th>)}</tr>
              <tr>{site.weeks.toReversed().map((w, i, all) => <th key={w} scope="col" className={opensMonth(i, all)}>{Number(w.slice(8))}</th>)}</tr>
            </thead>
            <tbody>
              {models.map((m) => (
                <tr key={m.id}>
                  <th scope="row">{m.name}</th>
                  {site.weeks.toReversed().map((w, i, all) => {
                    const on = page.answers.some((a) => a.modelId === m.id && a.week === w);
                    return <td key={w} className={opensMonth(i, all)}><i className={on ? "on" : undefined} /><span className="sr">{on ? "말함" : "안 말함"}</span></td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <GenRankSource since={site.weeks.at(-1)} week={site.week} question={Q_JACHI} entity={page.entity} />
        {domains.length > 0 && (
          <>
            <h3>이 답들이 읽은 곳</h3>
            <p className="read">{domains.map(([d, n]) => `${d} ${n}번`).join(", ")}</p>
          </>
        )}
      </section>

      {enough && (
        <div className="plain">
          <BudgetRuler places={[{ name: page.name, href: `/n/${encodeURIComponent(page.name)}`, genrankSlug: page.entity.slug, place: page.place, first: fitBudget(contracts, START_BUDGET), said: page.answers.filter((a) => a.week === site.week).length }]} start={START_BUDGET} week={site.week} answers={site.jachi[0]!.answers.length} />
        </div>
      )}
      <section className="in section"><h2>계약하기 전에 다시 볼 것</h2><CheckMemo /></section>
    </>
  );
}

/** 달이 바뀌는 칸 왼쪽에 선을 긋는다. */
const opensMonth = (i: number, weeks: string[]) => (i > 0 && weeks[i]!.slice(5, 7) !== weeks[i - 1]!.slice(5, 7) ? "month" : undefined);
