import { unpack } from "./contracts.ts";
import { TAPE_MAX } from "./site-info.ts";
import { GU_NAMES, HOUSES, type Claim, type Contract, type ContractBook, type DongKey, type Gu, type House, type Place, type Profile, type Verdict } from "./types.ts";

/** 이보다 적으면 비율을 내지 않는다. */
export const MIN_CONTRACTS = 10;
/** 한국부동산원 서울 전월세전환율. 단독 · 연립다세대 2026년 10월, 오피스텔(40㎡ 이하) 2026년 11월. */
export const CONVERSION_RATES: Record<House, number> = { 단독다가구: 0.0666, 연립다세대: 0.0458, 오피스텔: 0.0625 };

export function median(values: number[]): number {
  const v = Float64Array.from(values).sort();
  const mid = v.length >> 1;
  return v.length % 2 ? v[mid]! : (v[mid - 1]! + v[mid]!) / 2;
}

const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;

/** 보증금을 1,000만 원으로 맞춘 월세 */
export const convertedRent = (c: Pick<Contract, "deposit" | "rent" | "house">) => c.rent + ((c.deposit - 1000) * CONVERSION_RATES[c.house]) / 12;

/** 그 동네의 전세와 월세 계약 전부 */
export function contractsFor(book: ContractBook, place: Place): Contract[] {
  const keys = Object.keys(book.dongs) as DongKey[];
  const picked =
    place.scope === "dongs" ? place.dongs
    : place.scope === "gu" ? keys.filter((k) => k.startsWith(`${place.gu} `))
    : place.scope === "seoul" ? keys
    : [];
  return picked.flatMap((k) => (book.dongs[k] ?? []).map(unpack));
}

export const wolse = (contracts: Contract[]) => contracts.filter((c) => c.rent > 0);

/** hist[v] = 월세 v만 원인 계약 수. 마지막 칸은 120만 원 이상을 모두 담는다. */
export function histogram(rents: number[]): number[] {
  const hist = Array.from({ length: TAPE_MAX + 1 }, () => 0);
  for (const r of rents) hist[Math.max(0, Math.min(TAPE_MAX, Math.floor(r)))]! += 1;
  return hist;
}

/** 싼 구가 먼저. 월세 계약이 적은 구는 뺀다. */
export function guRanking(book: ContractBook): { gu: Gu; median: number; n: number }[] {
  return GU_NAMES.map((gu) => ({ gu, rents: wolse(contractsFor(book, { scope: "gu", gu })).map(convertedRent) }))
    .filter(({ rents }) => rents.length >= MIN_CONTRACTS)
    .map(({ gu, rents }) => ({ gu, median: median(rents), n: rents.length }))
    .sort((a, b) => a.median - b.median);
}

export function profileOf(contracts: Contract[]): Profile | null {
  if (contracts.length === 0) return null;
  const built = contracts.flatMap((c) => c.built ?? []);
  const [house, count] = HOUSES.map((h) => [h, contracts.filter((c) => c.house === h).length] as const)
    .reduce((a, b) => (b[1] > a[1] ? b : a));
  return {
    depositMedian: median(contracts.map((c) => c.deposit)),
    areaMedian: Math.round(median(contracts.map((c) => c.area)) * 10) / 10,
    builtMedian: built.length ? median(built) : null,
    house,
    houseShare: count / contracts.length,
  };
}

export function judge(book: ContractBook, { place, said }: Pick<Claim, "place" | "said">): Verdict {
  if (place.scope === "outside" || place.scope === "unknown") return { kind: "notCompared", reason: place.scope };
  // 순위는 구끼리만 견준다. extractClaims는 구가 아닌 곳에 순위를 붙이지 않는다.
  if (said.kind === "extreme" && place.scope !== "gu") return { kind: "notCompared", reason: "seoul-rank" };

  const contracts = wolse(contractsFor(book, place));
  const n = contracts.length;
  if (n < MIN_CONTRACTS) return { kind: "tooFew", n };

  if (said.kind === "band") {
    const rentOf = said.converted ? convertedRent : (c: Contract) => c.rent;
    const hits = contracts.filter((c) => rentOf(c) >= said.from && rentOf(c) < said.to);
    return {
      kind: "band", n, hits: hits.length, share: hits.length / n,
      rentMedian: median(contracts.map(rentOf)),
      depositMedian: median(contracts.map((c) => c.deposit)),
      profile: profileOf(hits),
      converted: said.converted ?? false,
    };
  }
  const withinShare = (rents: number[], { value, to }: { value: number; to?: number }) => rents.filter((r) => (to ? r < to : r <= value)).length / n;
  if (said.kind === "median") {
    const raw = contracts.map((c) => c.rent);
    return { kind: "median", n, rentMedian: median(raw), depositMedian: median(contracts.map((c) => c.deposit)), atOrBelow: withinShare(raw, said) };
  }
  const rents = contracts.map(convertedRent);
  if (said.kind === "average") {
    const villas = contracts.filter((c) => c.house === "연립다세대").map(convertedRent);
    return { kind: "average", n, mean: mean(rents), villaMean: villas.length < MIN_CONTRACTS ? null : mean(villas), atOrBelow: withinShare(rents, said) };
  }
  const ranking = guRanking(book);
  const mine = median(rents);
  return { kind: "rank", n, rank: 1 + ranking.filter((r) => r.median < mine).length, of: ranking.length, median: mine };
}
