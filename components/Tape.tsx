import { TAPE_MAX } from "../lib/site-info.ts";

/** 빨강은 대 보는 금액에만 쓴다. below면 at(내 방)만 빨갛고 그보다 비싼 계약은 흐리게, 없으면 at만 원인 계약까지 빨갛다. note는 label 아래 작은 글씨 */
export type Mark = { from: number; to: number; label: string } | { at: number; label: string; note?: string; below?: true };

const pct = (v: number) => `${(100 * Math.max(0, Math.min(v, TAPE_MAX))) / TAPE_MAX}%`;

const peakOf = (hist: number[]) => Math.max(0, ...hist);

/** hist[v] = 월세 v만 원인 계약 수. 막대는 v 눈금에 가운데를 맞추고, 구간 상자는 그 막대들을 감싸게 반 칸 왼쪽에서 시작한다. 마지막 칸은 120만 원 이상을 모두 담는다. */
export function Tape({ hist, mark, summary }: { hist: number[]; mark: Mark | null; summary: string }) {
  const peak = peakOf(hist) || 1;
  const tone = (v: number) => {
    if (!mark) return "bar";
    if (!("at" in mark)) return v >= mark.from && v < mark.to ? "bar hit" : "bar";
    // 마지막 칸에는 이보다 비싼 계약도 섞여 있다
    if (mark.below) return v < Math.min(mark.at, TAPE_MAX) ? "bar" : "bar over";
    return v <= mark.at ? "bar hit" : "bar";
  };
  return (
    <figure className="tape">
      <figcaption className="sr">{summary}</figcaption>
      <div className="in" aria-hidden="true">
        <div className="bars">
          <svg viewBox={`0 0 ${TAPE_MAX} 100`} preserveAspectRatio="none">
            {hist.map((n, v) => n > 0 && (
              <rect key={v} className={tone(v)} x={v - 0.42} width={0.84} y={100 - (100 * n) / peak} height={(100 * n) / peak} />
            ))}
          </svg>
          {mark && ("at" in mark ? (
            <div className="mark line" style={{ "--at": pct(mark.at) } as React.CSSProperties}><span>{mark.label}{mark.note && <small>{mark.note}</small>}</span></div>
          ) : (
            <div className={mark.from > TAPE_MAX * 0.4 ? "mark flip" : "mark"} style={{ left: pct(mark.from - 0.5), width: pct(mark.to - mark.from) }}><span>{mark.label}</span></div>
          ))}
        </div>
      </div>
      <TapeBand />
      {mark && peakOf(hist) > 0 && <p className="in note tape-key">{!("at" in mark) ? "빨간 막대가 AI가 말한 금액에 드는 계약이에요." : mark.below ? "검은 막대가 이 월세보다 싼 계약이고 회색은 나머지예요. 눈금은 월세(만 원)이고, 맨 오른쪽 막대는 120만 원 이상을 모은 것이에요." : "빨간 막대가 AI가 말한 금액 이하인 계약이에요."}</p>}
    </figure>
  );
}

/** 1만 원마다 하나인 눈금 */
export const Ticks = ({ from, to }: { from: number; to: number }) => (
  <svg viewBox={`${from} 0 ${to - from} 100`} preserveAspectRatio="none" aria-hidden="true">
    {Array.from({ length: to - from + 1 }, (_, i) => from + i).map((v) => (
      <line key={v} className={v % 5 ? "minor" : undefined} x1={v} x2={v} y1={0} y2={v % 10 === 0 ? 100 : v % 5 === 0 ? 68 : 38} />
    ))}
  </svg>
);

/** 노란 줄자 띠. children은 눈금 위에 얹는 것(한 달 금액 손잡이)이다. */
export function TapeBand({ children }: { children?: React.ReactNode }) {
  return (
    <div className="band">
      <div className="in" style={{ height: "100%" }}>
        <div className="axis">
          <Ticks from={0} to={TAPE_MAX} />
          <div aria-hidden="true">
            {Array.from({ length: TAPE_MAX / 10 }, (_, i) => (
              <span key={i} className={i % 2 ? "axis-num odd" : "axis-num"} style={{ left: pct(i * 10) }}>{i * 10}</span>
            ))}
            <span className="axis-num over">120+</span>
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}
