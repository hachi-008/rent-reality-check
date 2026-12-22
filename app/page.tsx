import type { Metadata } from "next";
import { BudgetRuler, type BudgetPlace } from "../components/BudgetRuler.tsx";
import { CheckMemo } from "../components/CheckMemo.tsx";
import { ClaimPicker } from "../components/ClaimPicker.tsx";
import { SpreadTape } from "../components/SpreadTape.tsx";
import { GenRankSource } from "../components/GenRankSource.tsx";
import { StaleNotice } from "../components/StaleNotice.tsx";
import { fitBudget } from "../lib/budget.ts";
import { START_BUDGET } from "../lib/loan-facts.ts";
import { Q_JACHI } from "../lib/site-info.ts";
import { middleHalf, widestSpread } from "../lib/spread.ts";
import { contractsFor, convertedRent, MIN_CONTRACTS } from "../lib/verdict.ts";
import { getSite } from "../lib/load.ts";
import { wolse } from "../lib/view.ts";
import { ageNote, count, period } from "../lib/words.ts";

export const revalidate = 3600;
export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function Home() {
  const site = await getSite();
  const measured = site.claims.filter((c) => c.hist.some((n) => n > 0) && c.mark);
  // 금액을 말한 답이 있는 가장 새 주. 구간을 말한 주장이 평균을 옮긴 주장보다 바로 이해된다
  const hero = measured.filter((c) => c.week === measured[0]?.week).sort((a, b) => Number(b.verdict.kind === "band") - Number(a.verdict.kind === "band"));
  const total = wolse(contractsFor(site.book, { scope: "seoul" })).length;
  const spread = widestSpread(site.claims);
  const spreadPlace = spread && site.places.find((p) => p.name === spread.placeName);
  const highest = spread?.rows.toSorted((a, b) => b.to - a.to)[0];
  const half = spreadPlace && middleHalf(wolse(contractsFor(site.book, spreadPlace.place)).map(convertedRent));
  const halfText = half && `${Math.round(half.from)}만~${Math.round(half.to)}만 원`;
  const places: BudgetPlace[] = site.places
    .filter((p) => p.answers.some((a) => a.week === site.week))
    .map((p) => ({ p, contracts: contractsFor(site.book, p.place) }))
    .filter(({ contracts }) => contracts.length >= MIN_CONTRACTS)
    .slice(0, 10)
    .map(({ p, contracts }) => ({ name: p.name, href: `/n/${encodeURIComponent(p.name)}`, genrankSlug: p.entity.slug, place: p.place, first: fitBudget(contracts, START_BUDGET), said: p.answers.filter((a) => a.week === site.week).length }));

  return (
    <>
      <div className="in">
        <h1 className="hero-title">AI가 말한 자취 동네 월세,<br />실제 계약에 대 봤어요</h1>
        <p className="read">첫 자취방을 보러 가기 전에 열어 보세요. 부동산 앱에서 매물을 하나씩 확인하는 대신, 서울에서 신고된 새 월세 계약 {count(total)}에 바로 대 봐요.</p>
        {site.stale[Q_JACHI] && <StaleNotice week={site.week} reason={site.stale[Q_JACHI]} />}
      </div>
      <ClaimPicker items={hero} basis={`${period(site.book.from, site.book.to)} 맺고 신고한 새 월세 계약, 전용 ${site.book.areaMax}㎡ 이하, 아파트 제외. ${ageNote(site.book.to, site.week)}`} />
      <div className="plain">
        <BudgetRuler places={places} start={START_BUDGET} week={site.week} answers={site.jachi[0]!.answers.length} />
      </div>
      {spread && highest && half && halfText && (
        <section>
          <div className="in section">
            <h2>{spread.placeName} 월세, 얼마로 잡고 가야 할까요</h2>
            <p className="read">{site.weeks.length}주 동안 AI는 <a href={spread.placeHref}>{spread.placeName}</a> 월세를 {spread.rows[0]!.said}부터 {highest.said}까지 다르게 말했어요.{new Set(spread.rows.map((r) => r.kind)).size > 1 && " 구간을 말한 답과 한 금액을 말한 답이 섞여 있어요."} 신고된 계약의 절반은 {halfText}이에요. 계약은 모두 보증금 1,000만 원으로 맞춘 월세예요.</p>
          </div>
          <SpreadTape rows={spread.rows} contracts={{ ...half, text: halfText }} />
          <div className="in">
            <GenRankSource since={site.weeks.at(-1)} week={site.week} question={Q_JACHI} />
            <p><a href={`/q/${Q_JACHI}`}>AI가 한 월세 이야기 {site.claims.length}개 모두 보기</a></p>
          </div>
        </section>
      )}
      <section className="in section">
        <h2>계약하기 전에 다시 볼 것</h2>
        <CheckMemo />
      </section>
      <section className="in section">
        <h2>AI가 말한 동네</h2>
        <ul className="names">
          {site.places.slice(0, 40).map((p) => <li key={p.name}><a href={`/n/${encodeURIComponent(p.name)}`}>{p.name}</a></li>)}
        </ul>
        <div>
          <GenRankSource since={site.weeks.at(-1)} week={site.week} question={Q_JACHI} />
          <p><a href="/n">동네 {site.places.length}곳 모두 보기</a></p>
        </div>
      </section>
    </>
  );
}
