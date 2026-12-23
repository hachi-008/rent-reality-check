import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { gapAxis, gapHeadline, type GapRow } from "./gap.ts";
import { SITE_NAME, TAPE_MAX } from "./site-info.ts";
import { BED, DESK, fits, type Money, type SizeRow } from "./size.ts";
import type { ContractBook } from "./types.ts";
import { contractsFor, histogram, wolse } from "./verdict.ts";
import type { Checked } from "./view.ts";
import { count, HOUSE_NAMES, josa, percent, pyeong } from "./words.ts";

export const ogSize = { width: 1200, height: 630 };

const SIDE = 56;
const WIDTH = 1200 - SIDE * 2;

/** 카카오톡에서 폭 300px로 줄어도 읽혀야 하는 숫자 */
type Big = { size: number; lines: string[] };

/** 공유 그림: 큰 글자, 그림, 눈금이 from부터 to까지인 노란 줄자 */
async function frame({ lines, big, from, to, sign, children }: { lines: string[]; big?: Big; from: number; to: number; sign?: boolean; children?: React.ReactNode }) {
  const font = await readFile(join(process.cwd(), "app/fonts/DoHyeon-Regular.ttf"));
  const step = WIDTH / (to - from);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#e6eaea", color: "#17191a", fontFamily: "Do Hyeon" }}>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: children ? "flex-start" : "center", padding: "44px 56px 0", fontSize: 56, lineHeight: 1.2 }}>
          <div style={{ display: "flex", position: "absolute", top: 40, right: 56, fontSize: 44, lineHeight: 1 }}>{SITE_NAME}</div>
          {lines.map((l) => <div key={l} style={{ display: "flex" }}>{l}</div>)}
          {big?.lines.map((l) => <div key={l} style={{ display: "flex", fontSize: big.size, lineHeight: 1.12 }}>{l}</div>)}
        </div>
        {children}
        <div style={{ display: "flex", position: "relative", height: 120, width: 1200, background: "#ffc914" }}>
          {Array.from({ length: to - from + 1 }, (_, i) => from + i).map((v) => (
            <div key={v} style={{ position: "absolute", top: 0, left: SIDE + (v - from) * step, width: v % 5 ? 1 : 3, height: v % 10 === 0 ? 52 : v % 5 === 0 ? 36 : 20, background: "#17191a" }} />
          ))}
          {children && Array.from({ length: (to - from) / 10 + 1 }, (_, i) => from + i * 10).map((v) => (
            <div key={v} style={{ position: "absolute", left: SIDE + (v - from) * step - 50, width: 100, display: "flex", justifyContent: "center", bottom: 14, fontSize: 38 }}>{sign && v > 0 ? `+${v}` : !sign && v === to ? `${v}+` : String(v)}</div>
          ))}
        </div>
      </div>
    ),
    { ...ogSize, fonts: [{ name: "Do Hyeon", data: font, weight: 400, style: "normal" }] },
  );
}

/** 신고된 계약을 막대로 세운다. hist가 비어 있으면 글자와 숫자 없는 줄자만 남는다. */
export function ogImage({ lines, big, key, hist, hit }: { lines: string[]; big?: Big; key?: string; hist: number[]; hit: (rent: number) => boolean }) {
  const peak = Math.max(1, ...hist);
  const step = WIDTH / TAPE_MAX;
  return frame({
    lines, big, from: 0, to: TAPE_MAX,
    children: hist.length > 0 && (
      <div style={{ display: "flex", position: "relative", height: 240, width: 1200 }}>
        {hist.map((n, v) => n > 0 ? (
          <div key={v} style={{ position: "absolute", bottom: 0, left: SIDE + (v - 0.5) * step + 1, width: step - 2, height: Math.max(3, (200 * n) / peak), background: hit(v) ? "#c91d0c" : "#17191a" }} />
        ) : null)}
        {key && <div style={{ position: "absolute", top: -12, left: SIDE + 4, fontSize: 44, lineHeight: 1 }}>{key}</div>}
      </div>
    ),
  });
}

/** 같은 돈으로 계약된 두 동네의 방을 겹쳐 놓고 줄자로 잰 그림. 제목 글꼴에 ㎡가 없어 평으로 적는다. */
export async function roomsImage({ house, deposit, rent }: Money, here: SizeRow, there: SizeRow) {
  const font = await readFile(join(process.cwd(), "app/fonts/DoHyeon-Regular.ttf"));
  const left = 640, metre = 88, floor = 520;
  const side = (r: SizeRow) => Math.sqrt(r.room!.area) * metre;
  const end = side(there);
  const line = (r: SizeRow, color: string) => (
    <div style={{ display: "flex", flexDirection: "column", color }}>
      <div style={{ display: "flex", fontSize: 58, lineHeight: 1.1 }}>{josa(r.name, "은", "는")}</div>
      <div style={{ display: "flex", fontSize: 132, lineHeight: 1.02 }}>{pyeong(r.room!.area)}</div>
    </div>
  );
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: "#e6eaea", color: "#17191a", fontFamily: "Do Hyeon" }}>
        <div style={{ display: "flex", flexDirection: "column", padding: "40px 56px", gap: 14 }}>
          <div style={{ display: "flex", fontSize: 92, lineHeight: 1.1 }}>{`${deposit}에 ${rent}이면`}</div>
          {line(here, "#c91d0c")}
          {line(there, "#17191a")}
        </div>
        <div style={{ position: "absolute", left: 56, top: 566, fontSize: 36, lineHeight: 1 }}>{`${SITE_NAME}, 신고된 ${HOUSE_NAMES[house]} 계약`}</div>
        <div style={{ position: "absolute", left, top: floor - side(there), width: side(there), height: side(there), background: "#fff", border: "6px solid #17191a" }} />
        <div style={{ position: "absolute", left, top: floor - side(here), width: side(here), height: side(here), background: "#c91d0c" }} />
        {end - side(here) > 64 && <div style={{ position: "absolute", left: left + 24, top: floor - end + (end - side(here) - 40) / 2 + 3, fontSize: 40, lineHeight: 1 }}>{there.name}</div>}
        {fits(here.room!.area) && side(here) <= end && ([["침대", 0, BED], ["책상", side(here) - DESK.w * metre, DESK]] as const).map(([name, x, { w, h }]) => (
          <div key={name} style={{ position: "absolute", left: left + x, top: floor - side(here), width: w * metre, height: h * metre, display: "flex", alignItems: "center", justifyContent: "center", border: "3px solid #fff", color: "#fff", fontSize: 32, lineHeight: 1 }}>{name}</div>
        ))}
        <div style={{ position: "absolute", left: left + 24, top: floor - 72, fontSize: 48, lineHeight: 1, color: "#fff" }}>{here.name}</div>
        <div style={{ position: "absolute", left, top: floor, width: end, height: 84, background: "#ffc914" }} />
        {Array.from({ length: Math.ceil(end / (metre / 10)) }, (_, i) => (
          <div key={i} style={{ position: "absolute", top: floor, left: left + (i * metre) / 10, width: i % 5 ? 2 : 4, height: i % 10 === 0 ? 36 : i % 5 === 0 ? 26 : 14, background: "#17191a" }} />
        ))}
        {Array.from({ length: Math.floor(end / metre - 0.35) }, (_, i) => i + 1).map((v) => <div key={v} style={{ position: "absolute", top: floor + 40, left: left + v * metre - 40, width: 80, display: "flex", justifyContent: "center", fontSize: 36 }}>{`${v}m`}</div>)}
        <div style={{ position: "absolute", top: floor + 40, left: left + 8, fontSize: 36 }}>0</div>
        <div style={{ position: "absolute", top: floor - 6, left: left + end - 4, width: 34, height: 96, background: "#17191a" }} />
      </div>
    ),
    { ...ogSize, fonts: [{ name: "Do Hyeon", data: font, weight: 400, style: "normal" }] },
  );
}

/** AI가 말한 금액마다 몇 번 말했는지. 구간은 그 안의 1만 원 칸마다 한 번씩 센다. */
export function saidImage(claims: Checked[], line: string) {
  const hist = Array.from({ length: TAPE_MAX }, () => 0);
  for (const { mark } of claims) {
    if (!mark) continue;
    const [from, to] = "at" in mark ? [mark.at, mark.at + 1] : [mark.from, mark.to];
    for (let v = Math.floor(from); v < Math.min(to, TAPE_MAX); v++) hist[v]! += 1;
  }
  return ogImage({ lines: [line], big: { size: 150, lines: [`${claims.length}개`] }, key: "막대는 AI가 말한 금액 (만 원)", hist, hit: () => true });
}

/** 서울 전체 계약을 세운 그림. 화면마다 글과 큰 숫자가 다르다. 마지막 칸은 120만 원 이상을 모은 것이라 뺀다. */
export const seoulImage = (book: ContractBook, line: string, number: string) =>
  ogImage({ lines: [line], big: { size: 150, lines: [number] }, key: "막대는 신고된 계약의 월세 (만 원)", hist: histogram(wolse(contractsFor(book, { scope: "seoul" })).map((c) => c.rent)).slice(0, -1), hit: () => false });
export const seoulAlt = "서울에서 신고된 새 월세 계약 가운데 120만 원 미만의 분포";

/** /gap의 그림을 이름 없이 옮긴 것. 검은 선이 가운데 값, 빨간 띠가 AI가 말한 구간이다. */
export function gapImage(rows: GapRow[]) {
  const { from, to } = gapAxis(rows);
  const at = (v: number) => SIDE + ((v - from) * WIDTH) / (to - from);
  // 맨 아래 60은 띠가 지나가지 않는 글자 자리다
  const height = 300;
  const line = (height - 60) / rows.length;
  return frame({
    lines: gapHeadline(rows), from, to, sign: true,
    children: (
      <div style={{ display: "flex", position: "relative", height, width: 1200 }}>
        {rows.map((r, i) => <div key={i} style={{ position: "absolute", top: i * line, left: at(r.from - 0.5), width: at(r.to) - at(r.from), height: line * 0.68, background: "#c91d0c" }} />)}
        <div style={{ position: "absolute", top: -14, left: at(0) - 2, width: 5, height: height + 14, background: "#17191a" }} />
        <div style={{ position: "absolute", top: -14, left: at(0) + 18, fontSize: 38, lineHeight: 1 }}>실제 가운데 값</div>
        <div style={{ position: "absolute", top: 32, left: at(0) + 18, fontSize: 38, lineHeight: 1, color: "#c91d0c" }}>AI가 말한 구간</div>
        <div style={{ position: "absolute", bottom: 12, left: SIDE, fontSize: 38, lineHeight: 1 }}>가운데 값보다 낮음</div>
        <div style={{ position: "absolute", bottom: 12, right: SIDE, fontSize: 38, lineHeight: 1 }}>높음 (만 원)</div>
      </div>
    ),
  });
}

/** 구간을 말한 주장이 있으면 그 검산 결과를, 없으면 fallback을 그린다. */
export function claimImage(claims: Checked[], fallback: Parameters<typeof ogImage>[0]) {
  for (const { verdict, range, placeName, said, hist } of claims) {
    if (verdict.kind !== "band" || !range) continue;
    return ogImage({
      lines: [`AI가 말한 ${placeName} 월세 ${said},`, `신고된 계약 ${count(verdict.n)} 중 ${percent(verdict.share)}`],
      hist,
      hit: (v) => v >= range.from && v < range.to,
    });
  }
  return ogImage(fallback);
}
