import type { Metadata } from "next";
import { YOUTH_LOAN_CHECKED, YOUTH_LOAN_SOURCE } from "../../lib/loan-facts.ts";
import { genrankQuestion, Q_JACHI, Q_LOAN } from "../../lib/site-info.ts";
import { BED, DESK, ENOUGH, NEAR } from "../../lib/size.ts";
import { CONVERSION_RATES, contractsFor, MIN_CONTRACTS, wolse } from "../../lib/verdict.ts";
import { getAsked, getSite } from "../../lib/load.ts";
import { ageNote, count, period } from "../../lib/words.ts";

export const revalidate = 3600;
export const metadata: Metadata = {
  title: "계산 방법과 한계",
  description: "AI가 말한 월세를 어떤 계약과 어떻게 맞춰 보는지, 무엇이 빠져 있는지, 언제 새로 읽는지 적었어요.",
  alternates: { canonical: "/how" },
};

export default async function How() {
  const [site, asked] = await Promise.all([getSite(), getAsked()]);
  const total = wolse(contractsFor(site.book, { scope: "seoul" })).length;
  return (
    <div className="in">
      <h1 className="page-title">계산 방법과 한계</h1>

      <section className="section read" style={{ paddingTop: 24 }}>
        <h2>무엇과 무엇을 맞추나요</h2>
        <p>GenRank.com은 매주 같은 질문을 여러 AI에게 하고 답을 그대로 모아요. 그 답에서 동네 이름과 함께 월세가 얼마인지, 가장 싸거나 비싼지 말한 문장을 뽑아요. 동네를 말한 답은 GenRank.com이 답에서 뽑은 동네 이름과 글에 적힌 동 이름으로 세요. 역 이름만 적은 답은 빠질 수 있어요. 지금까지 {site.weeks.length}주 동안 {site.claims.length}개를 찾았어요.</p>
        <p>그 금액을 서울시가 공개하는 임대차 계약과 맞춰요. {period(site.book.from, site.book.to)} 계약했고, 새로 맺었고, 임대면적이 {site.book.areaMax}㎡ 이하이고, 아파트가 아닌 월세 계약 {count(total)}이에요. 임대면적은 서울시 자료에 적힌 그대로라, 단독·다가구는 전용면적과 다를 수 있어요. {ageNote(site.book.to, site.week)} 계약이 {MIN_CONTRACTS}건보다 적은 동네는 비율을 내지 않아요.</p>
      </section>

      <section className="section read">
        <h2 id="size">방 크기는 이렇게 재요</h2>
        <p>보증금을 1,000만 원으로 맞춘 월세가 내 월세와 {NEAR}만 원 안쪽으로 차이 나고 집 종류가 같은 계약을 같은 돈으로 봐요. 그 계약들의 임대면적을 줄 세운 가운데 값이 방 크기예요. 지은 해도 가운데 값이에요. 그런 계약이 {MIN_CONTRACTS}건보다 적으면 재지 않아요.</p>
        <p>처음에는 AI가 가장 최근에 월세를 말한 동네와, AI가 가장 많이 말한 동네를 그 월세로 재요. 낙성대와 서울대입구처럼 동 안에 있는 이름은 그 동을 말한 것으로 세요. 역 이름만 적은 답은 빠질 수 있어요. 구간으로 말했으면 가운데 금액을 쓰고, 보증금은 1,000만 원으로 둬요. 내 돈을 넣으면 같은 돈으로 방이 가장 넓은 동네와 견줘요. 몇 건에 휘둘리지 않게 그런 계약이 {ENOUGH}건 이상인 동네에서 먼저 골라요. {site.book.areaMax}㎡보다 넓은 방은 자료에서 빼서, 실제 차이는 이와 다를 수 있어요.</p>
        <p>같은 돈에 방이 넓으면 오래된 집일 때가 많아서 지은 해를 늘 같이 적어요. 역까지 거리, 햇빛, 옵션은 신고 자료에 없어요. 가로와 세로도 없어서 그림은 모두 정사각형으로 그렸어요. 그림 속 침대는 {BED.w}×{BED.h}m, 책상은 {DESK.w}×{DESK.h}m이고 방과 같은 비율이에요. 임대면적에는 부엌과 화장실이 들어 있어서 실제로 남는 바닥은 더 좁아요.</p>
      </section>

      <section className="section read">
        <h2>AI가 살펴보라고 한 것은 이렇게 세요</h2>
        <p>방을 구할 때 물을 만한 GenRank.com 질문 {asked.length}가지의 답을 모아, “관리비”처럼 살펴볼 것과 “확인하세요”처럼 하라는 말이 한 문장에 같이 있는 답을 세요. <a href="/ask">센 결과와 문장 보기</a></p>
      </section>

      <section className="section read">
        <h2>금액을 말한 방식마다 다르게 세요</h2>
        <p>“30만 원대도 가능하다”처럼 구간을 말하면, 신고된 월세가 그 구간에 든 계약이 몇 %인지 세요. “보증금 1,000만 원 기준”이라고 밝힌 구간은 보증금을 그렇게 맞춘 월세로 세요.</p>
        <p>“평균 97만 원”처럼 하나를 말하면, 보증금을 모두 1,000만 원으로 맞춘 월세로 바꾼 다음 그 금액 이하인 계약이 몇 %인지 세요. 바꿀 때는 한국부동산원 서울 전월세전환율을 써요. {Object.entries(CONVERSION_RATES).map(([h, r]) => `${h} ${(r * 100).toFixed(2)}%`).join(", ")}예요. 전환율은 가장 최근에 나온 값을 써서, 계약한 때의 전환율과는 조금 다를 수 있어요.</p>
        <p>“중위 시세 53만 원”처럼 가운데 값을 말하면, 신고된 월세의 가운데 값과 보증금의 가운데 값을 함께 보여 줘요. AI가 보증금을 밝히지 않아서 바꾸지 않고 그대로 견줘요.</p>
        <p>“가장 낮다”처럼 순서만 말하면, 25개 구를 맞춘 월세의 가운데 값으로 줄 세워요.</p>
        <p>내가 본 방도 보증금을 1,000만 원으로 맞춘 월세로 바꿔서, 똑같이 맞춘 그 동네 계약 가운데 더 싼 계약이 몇 %인지 세요. 금액이 같은 계약은 넣지 않아요. 적어 둔 방은 이 기기의 브라우저에만 남아요.</p>
      </section>

      <section className="section read">
        <h2>여기에 없는 것</h2>
        <p>신고하지 않은 계약은 빠져 있어요. 신고 의무는 보증금 6천만 원이나 월세 30만 원을 넘는 계약에 있어서, 그보다 싼 계약은 확정일자를 받은 것만 들어 있어요. 그래서 싼 방은 실제보다 적게 잡힐 수 있어요.</p>
        <p>관리비는 들어 있지 않아요. 자료에 적힌 집 종류가 단독·다가구, 연립·다세대, 오피스텔, 아파트 4가지라서 고시원이나 셰어하우스는 따로 볼 수 없어요.</p>
        <p>“낙성대”처럼 역 이름으로 말한 곳은 그 역이 있는 동의 계약을 모두 세요.</p>
        <p>다방이 매달 발표하는 “서울 원룸 평균 월세”는 연립·다세대만 센 값이에요. 어떤 전환율을 썼는지 찾지 못해서 여기 평균과는 다를 수 있어요.</p>
        <p>AI 답은 매주 달라져요. 같은 AI가 다음 주에 다른 금액을 말하기도 해요. AI가 많이 말한 동네가 살기 좋은 동네라는 뜻도 아니에요.</p>
      </section>

      <section className="section read">
        <h2>언제 새로 읽나요</h2>
        <p>{process.env.GENRANK_API_KEY ? "GenRank.com의 새 주 측정이 끝났는지 한 시간에 한 번 확인하고, 끝났으면 그 주의 답을 읽어 저장해요." : "GenRank.com API에서 받아 저장해 둔 답을 보여 줘요. 새 주 측정이 끝나면 다시 받아서 올려요."} 지금 저장된 가장 새 측정은 <time dateTime={site.week}>{site.week}</time> 주예요. 계약 자료는 {site.book.fetchedAt.slice(0, 10)}에 받았어요.</p>
      </section>

      <section className="section read">
        <h2>자료가 없거나 늦으면</h2>
        <p>GenRank.com에서 새 답을 읽지 못하면 저장해 둔 가장 새 주를 보여 주고 그 이유를 적어요.</p>
        <p>계약 파일이 2초 넘게 걸리면 받는 중이라고 알리고, 받지 못하면 다시 받기 단추를 보여 줘요. 그동안 비율은 바꾸기 전 조건으로 계산한 값이에요.</p>
        <p>AI가 금액을 말하지 않은 동네는 비율 대신 금액을 찾지 못했다고 적어요.</p>
      </section>

      <section className="section">
        <h2>출처</h2>
        <table className="claims sources">
          <thead><tr><th scope="col">자료</th><th scope="col">쓰는 곳</th><th scope="col">기준일</th></tr></thead>
          <tbody>
            <tr><td><a href={genrankQuestion(Q_JACHI)}>GenRank.com 자취 동네 질문</a></td><td>AI가 말한 동네와 금액</td><td>측정 주 <time>{site.week}</time></td></tr>
            <tr><td><a href={genrankQuestion(Q_LOAN)}>GenRank.com 전세대출 질문</a></td><td>AI가 말한 버팀목 금리</td><td>측정 주 <time>{site.loan[0]!.week}</time></td></tr>
            <tr><td><a href="/ask">GenRank.com 방 구하는 질문 {asked.length}가지</a></td><td>AI가 살펴보라고 한 것</td><td>측정 주 <time>{asked[0]!.weeks[0]!.week}</time></td></tr>
            <tr><td><a href="https://data.seoul.go.kr/dataList/OA-21276/S/1/datasetView.do">서울특별시 공공데이터, 서울시 부동산 전월세가 정보</a></td><td>신고된 계약</td><td><time>{site.book.from}</time> ~<time>{site.book.to}</time></td></tr>
            <tr><td><a href={YOUTH_LOAN_SOURCE}>주택도시기금 청년전용 버팀목</a></td><td>대출 금리와 한도</td><td><time>{YOUTH_LOAN_CHECKED}</time></td></tr>
            <tr><td><a href="https://www.reb.or.kr/r-one/">한국부동산원 전월세전환율</a></td><td>보증금을 맞출 때</td><td>2026년 10월, 오피스텔은 11월</td></tr>
          </tbody>
        </table>
      </section>
    </div>
  );
}
