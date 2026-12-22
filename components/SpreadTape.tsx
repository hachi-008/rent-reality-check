import { TAPE_MAX } from "../lib/site-info.ts";
import type { SpreadRow } from "../lib/spread.ts";
import { monthDay } from "../lib/words.ts";
import { TapeBand } from "./Tape.tsx";

/** 같은 동네를 두고 AI마다 말한 금액을 띠로 얹은 줄자. 맨 아래 검은 띠가 신고된 계약이다. */
export function SpreadTape({ rows, contracts }: { rows: SpreadRow[]; contracts: { from: number; to: number; text: string } }) {
  return (
    <div className="tape">
      <div className="in">
        <ul className="spread">
          {rows.map((r) => <Row key={r.model + r.said} from={r.from} to={r.to}><b>{r.said}</b> {r.model}, {r.weeks.toSorted().map(monthDay).join("·")}{"\u00a0"}주</Row>)}
          <Row from={contracts.from} to={contracts.to} real><b>{contracts.text}</b> 신고된 계약의 가운데 절반</Row>
        </ul>
      </div>
      <TapeBand />
    </div>
  );
}

function Row({ from, to, real, children }: { from: number; to: number; real?: boolean; children: React.ReactNode }) {
  const style = { "--from": from / TAPE_MAX, "--to": Math.min(to, TAPE_MAX) / TAPE_MAX } as React.CSSProperties;
  return (
    <li className={`${real ? "real" : ""}${from > TAPE_MAX / 2 ? " flip" : ""}`} style={style}>
      <p>{children}</p>
      <i aria-hidden="true" />
    </li>
  );
}
