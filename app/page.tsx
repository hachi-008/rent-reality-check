import type { Metadata } from "next";
import { BudgetRuler, type BudgetPlace } from "../components/BudgetRuler.tsx";
import { RoomCheck, type RoomPlace, type Start } from "../components/RoomCheck.tsx";
import { GapTape, GapTitle } from "../components/GapTape.tsx";
import { GenRankSource } from "../components/GenRankSource.tsx";
import { StaleNotice } from "../components/StaleNotice.tsx";
import { fitBudget } from "../lib/budget.ts";
import { gapLines, gapRows, guLines, guMentions } from "../lib/gap.ts";
import { START_BUDGET } from "../lib/loan-facts.ts";
import { Q_JACHI } from "../lib/site-info.ts";
import { checkRoom } from "../lib/room.ts";
import { START_MONEY, startSizes } from "../lib/size.ts";
import { contractsFor, convertedRent, guRanking, histogram, MIN_CONTRACTS, wolse } from "../lib/verdict.ts";
import { getSite } from "../lib/load.ts";
import { addDays, ageNote, dayName, keep, monthSpan, period, shorten } from "../lib/words.ts";

export const revalidate = 3600;
export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function Home() {
  const site = await getSite();
  const measured = site.claims.filter((c) => c.hist.some((n) => n > 0) && c.mark);
  // 금액을 말한 답이 있는 가장 새 주. 구간을 말한 주장이 평균을 옮긴 주장보다 바로 이해된다
  const byBand = measured.toSorted((a, b) => b.week.localeCompare(a.week) || Number(b.verdict.kind === "band") - Number(a.verdict.kind === "band"));
  const hero = byBand.filter((c) => c.week === byBand[0]?.week);
  const roomPlaces: RoomPlace[] = site.places
    .map((p) => {
      const href = `/n/${encodeURIComponent(p.name)}`;
      const told = p.answers.find((a) => a.sentences.length > 0);
      return {
        name: p.name, names: p.names, href, place: p.place, entity: p.entity,
        claim: byBand.find((c) => c.placeHref === href) ?? null,
        sentence: told ? { text: shorten(told.sentences[0]!), week: told.week, model: told.model } : null,
        said: site.weeks.map((week) => p.answers.filter((a) => a.week === week).length),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "ko"));
  const { sizes, here } = startSizes(site);
  const nearHere = wolse(contractsFor(site.book, site.places.find((p) => p.name === here.name)!.place));
  const start: Start = { here: here.name, sizes, hist: histogram(nearHere.map(convertedRent)), check: checkRoom(nearHere, { place: here.name, ...START_MONEY, area: null }) };
  const gaps = gapRows(site.claims);
  const mentions = guLines(guMentions(site.places, guRanking(site.book)), site.jachi.reduce((a, w) => a + w.answers.length, 0));
  const places: BudgetPlace[] = site.places
    .filter((p) => p.answers.some((a) => a.week === site.week))
    .map((p) => ({ p, contracts: contractsFor(site.book, p.place) }))
    .filter(({ contracts }) => contracts.length >= MIN_CONTRACTS)
    .slice(0, 8)
    .map(({ p, contracts }) => ({ name: p.name, href: `/n/${encodeURIComponent(p.name)}`, genrankSlug: p.entity.slug, place: p.place, first: fitBudget(contracts, START_BUDGET), said: p.answers.filter((a) => a.week === site.week).length }));

  // 측정이 늦어 날짜가 지났으면 말하지 않는다
  const nextWeek = addDays(site.week, 7);
  const next = Date.parse(nextWeek) + 86_400_000 > Date.now() ? `다음 답은 ${dayName(nextWeek)}에 나와요.` : "";

  return (
    <>
      <RoomCheck places={roomPlaces} picks={hero} start={start} next={next} weeks={site.weeks} answers={site.jachi.map((w) => w.answers.length)} areaMax={site.book.areaMax} contracted={monthSpan(site.book.from, site.book.to)}
        basis={`${period(site.book.from, site.book.to)} 맺고 신고한 새 월세 계약, 임대면적 ${site.book.areaMax}㎡ 이하, 아파트 제외. ${ageNote(site.book.to, site.week)}`}>
        {site.stale[Q_JACHI] && <StaleNotice week={site.week} reason={site.stale[Q_JACHI]} />}
      </RoomCheck>
      {gaps.length > 0 && (
        <section>
          <div className="in section">
            <h2><GapTitle rows={gaps} /></h2>
            <p className="read">{keep(`${site.weeks.length}주 동안 AI가 구간으로 말한 월세를 모았어요. ${gapLines(gaps)[0]}`)}</p>
          </div>
          <GapTape rows={gaps} short />
          <div className="in">
            <p className="read">{keep(`${mentions[0]}. ${mentions[1]}`)}</p>
            <GenRankSource since={site.weeks.at(-1)} week={site.week} question={Q_JACHI} />
            <p><a href="/gap">구간 {gaps.length}가지와 구마다 말한 답 수 모두 보기</a></p>
            <p style={{ marginTop: 8 }}><a href={`/q/${Q_JACHI}`}>AI가 한 월세 이야기 {site.claims.length}개 모두 보기</a></p>
          </div>
        </section>
      )}
      <div className="plain">
        <BudgetRuler places={places} start={START_BUDGET} week={site.week} answers={site.jachi[0]!.answers.length} />
      </div>
      <section className="in section">
        <h2>AI가 말한 동네</h2>
        <ul className="names">
          {site.places.slice(0, 12).map((p) => <li key={p.name}><a href={`/n/${encodeURIComponent(p.name)}`}>{p.name}</a></li>)}
        </ul>
        <div>
          <GenRankSource since={site.weeks.at(-1)} week={site.week} question={Q_JACHI} />
          <p><a href="/n">동네 {site.places.length}곳 모두 보기</a></p>
        </div>
      </section>
    </>
  );
}
