import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ClaimTable } from "../../../components/ClaimTable.tsx";
import { EmptyState } from "../../../components/EmptyState.tsx";
import { LoanCheck } from "../../../components/LoanCheck.tsx";
import { StaleNotice } from "../../../components/StaleNotice.tsx";
import { genrankQuestion, Q_JACHI, Q_LOAN } from "../../../lib/site-info.ts";
import { getSite } from "../../../lib/load.ts";
import { ageNote, period } from "../../../lib/words.ts";

export const revalidate = 3600;
export const dynamicParams = false;

const PAGES = {
  [Q_JACHI]: {
    question: "사회초년생이 자취하기 좋은 동네 추천해 줘",
    title: "AI가 말한 자취 동네 월세 모두",
    description: "매주 AI가 말한 서울 자취 동네 월세를 하나씩, 실제로 신고된 새 월세 계약 가운데 몇 %였는지 적었어요.",
  },
  [Q_LOAN]: {
    question: "전세자금대출 금리 낮은 은행 어디야?",
    title: "AI가 말한 청년 버팀목 금리",
    description: "AI가 말한 청년전용 버팀목 전세대출 금리를 주택도시기금 고시와 맞춰 보고, 보증금을 더 빌릴 때 월세가 얼마나 줄어야 이득인지 계산해요.",
  },
};
type Slug = keyof typeof PAGES;

export const generateStaticParams = () => Object.keys(PAGES).map((slug) => ({ slug }));

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const page = PAGES[slug as Slug];
  return page ? { title: page.title, description: page.description, alternates: { canonical: `/q/${slug}` } } : {};
}

export default async function Question({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const page = PAGES[slug as Slug];
  if (!page) notFound();
  const site = await getSite();
  const weeks = site.weeks.map((week) => ({ week, claims: site.claims.filter((c) => c.week === week) }));
  return (
    <div className="in">
      <h1 className="page-title">{page.title}</h1>
      <p className="read">AI에게 “{page.question}”라고 물은 답이에요. <a className="clause" href={genrankQuestion(slug)}>출처: GenRank.com 질문 원문</a></p>
      {slug === Q_JACHI && <p className="read">맞춰 본 계약은 {period(site.book.from, site.book.to)} 맺고 신고한 새 월세 계약이에요. {ageNote(site.book.to, site.week)} 평균은 보증금을 1,000만 원으로 맞춘 월세로 견줘요. <a href="/how">계산{"\u00a0"}방법</a></p>}
      {site.stale[slug] && <StaleNotice week={(slug === Q_LOAN ? site.loan : site.jachi)[0]!.week} reason={site.stale[slug]} />}
      {slug === Q_LOAN ? <LoanCheck answers={site.loan[0]!} models={site.models} /> : weeks.map(({ week, claims }) => (
        <details key={week} className="week" open={week === site.week}>
          <summary><h2>{week} 주</h2> 월세 이야기 {claims.length}개</summary>
          {claims.length > 0 ? <ClaimTable claims={claims} /> : <EmptyState title="금액을 말한 답이 없어요"><p>이 주에는 어느 AI도 동네 월세를 숫자로 말하지 않았어요.</p></EmptyState>}
        </details>
      ))}
    </div>
  );
}
