import { TAPE_MAX } from "../lib/site-info.ts";

type Mark = { from: number; to: number; label: string } | { at: number; label: string };

const pct = (v: number) => `${(100 * Math.min(v, TAPE_MAX)) / TAPE_MAX}%`;

/** hist[v] = 월세 v만 원인 계약 수. 마지막 칸은 120만 원 이상을 모두 담는다. */
export function Tape({ hist, mark, summary }: { hist: number[]; mark: Mark | null; summary: string }) {
  const peak = Math.max(1, ...hist);
  const hit = (v: number) => mark !== null && ("at" in mark ? v <= mark.at : v >= mark.from && v < mark.to);
  const left = mark === null ? 0 : "at" in mark ? mark.at : mark.from;
  return (
    <figure className="tape">
      <figcaption className="sr">{summary}</figcaption>
      <div className="in" aria-hidden="true">
        <div className="bars">
          <svg viewBox={`0 0 ${TAPE_MAX} 100`} preserveAspectRatio="none">
            {hist.map((n, v) => n > 0 && (
              <rect key={v} className={hit(v) ? "bar hit" : "bar"} x={v + 0.08} width={0.84} y={100 - (100 * n) / peak} height={(100 * n) / peak} />
            ))}
          </svg>
          {mark && (
            <div
              className={`mark${"at" in mark ? " line" : ""}${left > TAPE_MAX * 0.4 ? " flip" : ""}`}
              style={{ left: pct(left), width: "at" in mark ? 0 : pct(mark.to - mark.from) }}
            >
              <span>{mark.label}</span>
            </div>
          )}
        </div>
      </div>
      <TapeBand />
    </figure>
  );
}

/** 노란 줄자 띠. children은 눈금 위에 얹는 것(한 달 금액 손잡이)이다. */
export function TapeBand({ children }: { children?: React.ReactNode }) {
  return (
    <div className="band">
      <div className="in" style={{ height: "100%" }}>
        <div className="axis">
          <svg viewBox={`0 0 ${TAPE_MAX} 100`} preserveAspectRatio="none" aria-hidden="true">
            {Array.from({ length: TAPE_MAX + 1 }, (_, v) => (
              <line key={v} className={v % 5 ? "minor" : undefined} x1={v} x2={v} y1={0} y2={v % 10 === 0 ? 100 : v % 5 === 0 ? 68 : 38} />
            ))}
          </svg>
          <div aria-hidden="true">
            {Array.from({ length: TAPE_MAX / 10 }, (_, i) => (
              <span key={i} className={i % 5 === 0 ? "axis-num far" : "axis-num"} style={{ left: pct(i * 10) }}>{i * 10}</span>
            ))}
            <span className="axis-num over">120+</span>
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}
