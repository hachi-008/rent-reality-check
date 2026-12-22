import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { SITE_NAME, TAPE_MAX } from "./site-info.ts";
import type { Checked } from "./view.ts";
import { count, percent } from "./words.ts";

export const ogSize = { width: 1200, height: 630 };

/** 공유 그림: 큰 글자, 계약 막대, 노란 줄자 */
export async function ogImage({ lines, hist, hit }: { lines: string[]; hist: number[]; hit: (rent: number) => boolean }) {
  const font = await readFile(join(process.cwd(), "app/fonts/DoHyeon-Regular.ttf"));
  const peak = Math.max(1, ...hist);
  const side = 56;
  const step = (1200 - side * 2) / TAPE_MAX;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#e6eaea", color: "#17191a", fontFamily: "Do Hyeon" }}>
        <div style={{ display: "flex", flexDirection: "column", padding: "44px 56px 0", fontSize: 62, lineHeight: 1.2, height: 270 }}>
          <div style={{ display: "flex", position: "absolute", top: 40, right: 56, fontSize: 34 }}>{SITE_NAME}</div>
          {lines.map((l) => <div key={l} style={{ display: "flex" }}>{l}</div>)}
        </div>
        <div style={{ display: "flex", position: "relative", height: 240, width: 1200 }}>
          {hist.map((n, v) => n > 0 ? (
            <div key={v} style={{ position: "absolute", bottom: 0, left: side + v * step + 1, width: step - 2, height: Math.max(3, (230 * n) / peak), background: hit(v) ? "#c91d0c" : "#17191a" }} />
          ) : null)}
        </div>
        <div style={{ display: "flex", position: "relative", height: 120, width: 1200, background: "#ffc914" }}>
          {Array.from({ length: TAPE_MAX }, (_, v) => (
            <div key={v} style={{ position: "absolute", top: 0, left: side + v * step, width: v % 5 ? 1 : 3, height: v % 10 === 0 ? 52 : v % 5 === 0 ? 36 : 20, background: "#17191a" }} />
          ))}
          {Array.from({ length: TAPE_MAX / 10 }, (_, i) => (
            <div key={i} style={{ position: "absolute", left: side + i * 10 * step + 8, bottom: 14, fontSize: 38, color: i % 5 === 0 ? "#c91d0c" : "#17191a" }}>{String(i * 10)}</div>
          ))}
        </div>
      </div>
    ),
    { ...ogSize, fonts: [{ name: "Do Hyeon", data: font, weight: 400, style: "normal" }] },
  );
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
