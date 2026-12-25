import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_KR } from "next/font/google";
import localFont from "next/font/local";
import Link from "next/link";
import { SITE_NAME, SITE_URL } from "../lib/site-info.ts";
import "./site.css";

const title = localFont({ src: "./fonts/DoHyeon-Regular.ttf", variable: "--font-title", display: "swap" });
const body = IBM_Plex_Sans_KR({ weight: ["400", "500", "700"], variable: "--font-body", preload: false, display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `${SITE_NAME} | AI가 추천한 동네, 내 돈이면 몇 평일까`, template: `%s | ${SITE_NAME}` },
  description: "내 보증금과 월세를 넣으면 AI가 말한 서울 자취 동네에서 같은 돈으로 계약된 방의 크기를 재 줘요. AI가 말한 월세도 신고된 계약에 대 봐요.",
  openGraph: { siteName: SITE_NAME, locale: "ko_KR", type: "website" },
};
export const viewport: Viewport = { themeColor: "#ffc914" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className={`${title.variable} ${body.variable}`}>
      <body>
        <header className="top">
          <div className="in">
            <Link href="/" className="name">{SITE_NAME}</Link>
            <nav aria-label="주요 메뉴">
              <Link href="/q/realestate-best-general">AI가 말한 월세</Link>
              <Link href="/n">동네</Link>
              <Link href="/how">계산 방법</Link>
            </nav>
          </div>
        </header>
        <main>{children}</main>
        <footer className="foot">
          <div className="in">
            <p>AI 답의 출처: <a href="https://www.genrank.com/ko-kr">GenRank.com</a>. 순위가 아니라 AI가 쓴 문장을 옮겼고, 많이 나온 동네가 좋은 동네라는 뜻은 아니에요.</p>
            <p>계약의 출처: <a href="https://data.seoul.go.kr/dataList/OA-21276/S/1/datasetView.do">서울특별시 공공데이터, 서울시 부동산 전월세가 정보</a>(공공누리 제1유형).</p>
            <p>신고된 계약만 세므로 실제 매물과 다를 수 있어요. 계약 전에 등기부등본과 관리비를 직접 확인해 주세요.</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
