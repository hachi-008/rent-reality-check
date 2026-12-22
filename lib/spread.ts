import type { Checked } from "./view.ts";

export type SpreadRow = { from: number; to: number; said: string; kind: Checked["verdict"]["kind"]; model: string; weeks: string[] };
export type Spread = { placeName: string; placeHref: string; rows: SpreadRow[] };

/** 한 동네를 두고 AI들이 말한 금액의 폭이 가장 넓은 곳. 같은 AI가 같은 금액을 되풀이하면 한 줄로 묶는다. */
export function widestSpread(claims: Checked[]): Spread | null {
  const places = new Map<string, Spread>();
  for (const c of claims) {
    if (!c.range || !c.placeHref) continue;
    const place = places.get(c.placeHref) ?? { placeName: decodeURIComponent(c.placeHref.split("/").at(-1)!), placeHref: c.placeHref, rows: [] };
    places.set(c.placeHref, place);
    const same = place.rows.find((r) => r.said === c.said && r.model === c.model);
    if (same) same.weeks.push(c.week);
    else place.rows.push({ ...c.range, said: c.said, kind: c.verdict.kind, model: c.model, weeks: [c.week] });
  }
  const width = ({ rows }: Spread) => Math.max(...rows.map((r) => r.to)) - Math.min(...rows.map((r) => r.from));
  const [widest] = [...places.values()]
    .filter(({ rows }) => rows.length >= 3 && new Set(rows.map((r) => r.model)).size >= 2)
    .sort((a, b) => width(b) - width(a));
  return widest ? { ...widest, rows: widest.rows.toSorted((a, b) => a.from - b.from || a.to - b.to) } : null;
}

/** 가운데 절반이 든 구간 */
export function middleHalf(values: number[]): { from: number; to: number } {
  const sorted = values.toSorted((a, b) => a - b);
  const at = (p: number) => sorted[Math.round(p * (sorted.length - 1))]!;
  return { from: at(0.25), to: at(0.75) };
}
