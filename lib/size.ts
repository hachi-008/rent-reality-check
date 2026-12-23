import { HOUSES, type Contract, type House, type Place } from "./types.ts";
import { contractsFor, convertedRent, median, MIN_CONTRACTS, wolse } from "./verdict.ts";
import type { Site } from "./view.ts";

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

/** 동 하나로 풀리는 곳. 구와 여러 동을 묶은 곳은 견줄 동네로 쓰지 않는다. */
export const isDong = (place: Place) => place.scope === "dongs" && place.dongs.length === 1;

/** 처음 화면의 두 동네. AI가 가장 많이 말한 동과, 같은 돈으로 방이 가장 넓은 동이다. places는 많이 말한 곳이 먼저다. */
export function startSizes({ places, book }: Pick<Site, "places" | "book">): { sizes: SizeRow[]; here: SizeRow; there: SizeRow | undefined } {
  const sizes = places.map((p) => ({ name: p.name, ...sizeOf(contractsFor(book, p.place), START_MONEY) }));
  const dongs = sizes.filter((_, i) => isDong(places[i]!.place));
  return { sizes, here: dongs[0]!, there: widest(dongs, dongs[0]!.name) };
}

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
