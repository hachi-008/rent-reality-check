import { GU_NAMES, HOUSES, type Contract, type DongKey, type Gu, type House, type PackedContract } from "./types.ts";

export const AREA_MAX = 33;

export const pack = (c: Contract): PackedContract => [c.deposit, c.rent, c.area, HOUSES.indexOf(c.house), c.built ?? 0, c.floor];

export const unpack = ([deposit, rent, area, house, built, floor]: PackedContract): Contract => ({
  deposit, rent, area, house: HOUSES[house]!, built: built || null, floor,
});

/** CSV 한 줄과 API 한 행을 같은 이름으로 맞춘 것. 값은 아직 검사하지 않은 글자다. */
export type RawLease = Record<
  "gu" | "dong" | "floor" | "day" | "kind" | "area" | "deposit" | "rent" | "built" | "house" | "renewal", string
>;

/** 따옴표 안의 쉼표(건물명)를 지키며 나눈다. */
function splitCsv(line: string): string[] {
  const cells: string[] = [];
  for (const m of line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)) cells.push(m[1]?.replaceAll('""', '"') ?? m[2] ?? "");
  return cells;
}

export function fromCsv(line: string): RawLease | null {
  const f = splitCsv(line.trimEnd());
  if (f.length !== 23) return null;
  const at = (i: number) => f[i]!.trim();
  return {
    gu: at(2), dong: at(4), floor: at(9), day: at(10), kind: at(11), area: at(12), deposit: at(13), rent: at(14),
    built: at(16), house: at(17), renewal: at(19),
  };
}

export function fromApi(row: Record<string, unknown>): RawLease {
  const at = (name: string) => String(row[name] ?? "").trim();
  return {
    gu: at("CGG_NM"), dong: at("STDG_NM"), floor: at("FLR"), day: at("CTRT_DAY"), kind: at("RENT_SE"), area: at("RENT_AREA"),
    deposit: at("GRFE"), rent: at("RTFE"), built: at("ARCH_YR"), house: at("BLDG_USG"), renewal: at("NEW_UPDT_YN"),
  };
}

export type Lease = { dong: DongKey; contract: Contract };

/** from, to는 YYYYMMDD. 비교 대상이 아니면 "out", 대상일 수 있는데 값이 깨졌으면 "dirty". */
export function readLease(raw: RawLease, from: string, to: string): Lease | "out" | "dirty" {
  if (raw.house === "아파트" || raw.renewal !== "신규") return "out";
  if (!/^\d{8}$/.test(raw.day)) return "dirty";
  if (raw.day < from || raw.day > to) return "out";
  const [area, deposit, rent, built, floor] = [raw.area, raw.deposit, raw.rent, raw.built, raw.floor].map((v) => (v === "" ? NaN : Number(v))) as [number, number, number, number, number];
  if (area > AREA_MAX) return "out";
  const sound =
    GU_NAMES.includes(raw.gu as Gu) && raw.dong !== "" && HOUSES.includes(raw.house as House) &&
    area > 0 && Number.isInteger(deposit) && deposit >= 0 && Number.isInteger(rent) && rent >= 0 && deposit + rent > 0 &&
    (raw.kind === "월세" ? rent > 0 : raw.kind === "전세" && rent === 0);
  if (!sound) return "dirty";
  return {
    dong: `${raw.gu as Gu} ${raw.dong}`,
    contract: { deposit, rent, area, house: raw.house as House, built: built || null, floor: Number.isNaN(floor) ? null : floor },
  };
}
