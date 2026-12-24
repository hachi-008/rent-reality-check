import { HOUSES, type Contract, type House, type Place } from "./types.ts";
import { contractsFor, convertedRent, median, MIN_CONTRACTS, wolse } from "./verdict.ts";
import type { Checked, Site } from "./view.ts";

export type Money = { house: House; deposit: number; rent: number };
/** 처음 화면의 돈. "천에 오십"은 방 구하는 사람이 흔히 쓰는 말이다. */
export const START_MONEY: Money = { house: "단독다가구", deposit: 1000, rent: 50 };

/** 맞춘 월세가 위아래로 이만큼 안쪽이면 같은 돈으로 본다(만 원). */
export const NEAR = 3;
/** 가장 넓은 동네를 고를 때는 몇 건에 휘둘리지 않게 이만큼 있는 곳을 먼저 본다. */
export const ENOUGH = 30;

/** 같은 돈으로 계약된 방의 가운데 크기(㎡)와 지은 해. 계약이 적으면 room이 null이다. */
export type Size = { n: number; room: { area: number; built: number | null } | null };
export type SizeRow = Size & { name: string };

export function sameMoney(contracts: Contract[], money: Money): Contract[] {
  const at = convertedRent(money);
  return wolse(contracts).filter((c) => c.house === money.house && Math.abs(convertedRent(c) - at) <= NEAR + 1e-9);
}

export function sizeOf(contracts: Contract[], money: Money): Size {
  const near = sameMoney(contracts, money);
  if (near.length < MIN_CONTRACTS) return { n: near.length, room: null };
  const built = near.flatMap((c) => c.built ?? []);
  return { n: near.length, room: { area: Math.round(median(near.map((c) => c.area)) * 10) / 10, built: built.length ? Math.floor(median(built)) : null } };
}

/** 방 크기가 와닿게 같은 비율로 그려 넣는 가구(m). 한 변이 짧으면 둘이 겹쳐서 넣지 않는다. */
export const BED = { w: 2, h: 1.1 }, DESK = { w: 1.2, h: 0.6 };
export const fits = (area: number) => Math.sqrt(area) >= BED.w + DESK.w + 0.2;

/** 같은 돈으로 계약된 n건 중 내가 본 방보다 넓은 방의 수 */
export function widerThan(contracts: Contract[], room: Money & { area: number | null }): { n: number; wider: number } | null {
  const near = sameMoney(contracts, room);
  return room.area === null || near.length < MIN_CONTRACTS ? null : { n: near.length, wider: near.filter((c) => c.area > room.area!).length };
}

/** 같은 돈으로 방이 가장 넓은 동네 */
export function widest(rows: SizeRow[], except: string): SizeRow | undefined {
  const measured = rows.filter((r) => r.room && r.name !== except).sort((a, b) => b.room!.area - a.room!.area || b.n - a.n);
  return measured.find((r) => r.n >= ENOUGH) ?? measured[0];
}

export type Rank = { narrow: number; wide: number; of: number };
/** 같은 돈 계약이 충분한 동네끼리 견줘 좁은 쪽과 넓은 쪽에서 몇 번째인지. 몇 곳 안 되면 말하지 않는다. */
export function rankOf(rows: SizeRow[], name: string): Rank | null {
  const areas = rows.flatMap((r) => (r.room && r.n >= ENOUGH ? { name: r.name, area: r.room.area } : []));
  const own = areas.find((r) => r.name === name);
  if (!own || areas.length < 5) return null;
  return { narrow: 1 + areas.filter((r) => r.area < own.area).length, wide: 1 + areas.filter((r) => r.area > own.area).length, of: areas.length };
}

/** 동 하나로 풀리는 곳. 구와 여러 동을 묶은 곳은 견줄 동네로 쓰지 않는다. */
export const isDong = (place: Place) => place.scope === "dongs" && place.dongs.length === 1;

/** 같은 돈으로 잰 두 동네. AI가 가장 많이 말한 동과, 같은 돈으로 방이 가장 넓은 동이다. places는 많이 말한 곳이 먼저다. */
export function startSizes({ places, book }: Pick<Site, "places" | "book">, money = START_MONEY): { sizes: SizeRow[]; here: SizeRow; there: SizeRow | undefined } {
  const sizes = places.map((p) => ({ name: p.name, ...sizeOf(contractsFor(book, p.place), money) }));
  const dongs = sizes.filter((_, i) => isDong(places[i]!.place));
  return { sizes, here: dongs[0]!, there: widest(dongs, dongs[0]!.name) };
}

/** 금액을 말한 답. 새 주가 먼저고, 같은 주에서는 구간을 말한 것이 평균을 옮긴 것보다 바로 이해돼서 앞선다. */
export const newestTold = (claims: Checked[]) =>
  claims.filter((c) => c.hist.some((n) => n > 0) && c.mark).toSorted((a, b) => b.week.localeCompare(a.week) || Number(b.verdict.kind === "band") - Number(a.verdict.kind === "band"));

export type Opening = { money: Money; claim: Checked | null; sizes: SizeRow[]; here: SizeRow; there: SizeRow | undefined };
/** 처음 화면. AI가 어느 동의 월세를 말했으면 그 돈으로, 그 동과 AI가 가장 많이 말한 동을 잰다. 계약이 적거나 새 주에 동을 말한 답이 없으면 다음 말을 본다. */
export function opening(site: Pick<Site, "places" | "book">, claims: Checked[]): Opening {
  for (const claim of claims) {
    const said = site.places.find((p) => `/n/${encodeURIComponent(p.name)}` === claim.placeHref);
    if (!said || !isDong(said.place) || !claim.range) continue;
    const money = { ...START_MONEY, rent: rentOf(claim) };
    const { sizes, here } = startSizes(site, money);
    const there = sizes.find((r) => r.name === said.name)!;
    if (there.name !== here.name && here.room && there.room && there.n >= ENOUGH) return { money, claim, sizes, here, there };
  }
  return { money: START_MONEY, claim: null, ...startSizes(site) };
}

/** AI가 말한 월세로 잴 때 쓸 금액. 구간이면 가운데, 한 금액이면 그대로. range.to는 "55만 원"까지 세려고 끝값보다 1 크고, "30만 원대"는 40 그대로다. */
export const rentOf = ({ range, said }: Pick<Checked, "range" | "said">) => Math.round((range!.from + range!.to - (said.endsWith("대") ? 0 : 1)) * 50) / 100;

/** 친구에게 보내는 주소에 담는 것. # 뒤는 서버로 가지 않는다. */
export type Shared = Money & { here: string; there: string };
export const shareHash = ({ here, house, deposit, rent, there }: Shared) => `#${encodeURIComponent([here, house, deposit, rent, there].join())}`;

export function readShared(hash: string): Shared | null {
  let parts: string[];
  try {
    parts = decodeURIComponent(hash.slice(1)).split(",");
  } catch {
    return null;
  }
  const [here, houseName, deposit, rent, there] = [parts[0], parts[1], Number(parts[2]), Number(parts[3]), parts[4]];
  const house = HOUSES.find((h) => h === houseName);
  if (!here || !there || !house || !(deposit >= 0) || !(rent > 0) || !Number.isFinite(deposit + rent)) return null;
  return { here, there, house, deposit, rent };
}
