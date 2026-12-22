import { AREAS, DONGS, OUTSIDE, SHORT_NAMES } from "../data/places.ts";
import { GU_NAMES, type DongKey, type Gu, type Place } from "./types.ts";

const guOf = new Map<string, Gu>(GU_NAMES.flatMap((gu) => [[gu, gu], ...(gu === "중구" || gu === "동대문구" ? [] : [[gu.slice(0, -1), gu] as const])] as const));

const keysByName = new Map<string, DongKey[]>();
const addKeys = (name: string, keys: DongKey[]) => keysByName.set(name, [...(keysByName.get(name) ?? []), ...keys]);
for (const gu of GU_NAMES) {
  for (const dong of DONGS[gu].split(" ")) {
    addKeys(dong, [`${gu} ${dong}`]);
    // 성수동은 성수동1가와 성수동2가를 함께 부르는 이름이다
    const whole = dong.replace(/\d+가$/, "");
    if (whole !== dong) addKeys(whole, [`${gu} ${dong}`]);
  }
}

const areas = new Map<string, DongKey[]>();
for (const [names, target] of AREAS) {
  const [gu, ...dongs] = target.split(" ") as [Gu, ...string[]];
  const keys = dongs.flatMap((d) => keysByName.get(d)!.filter((k) => k.startsWith(`${gu} `)));
  for (const name of names.split(" ")) areas.set(name, keys);
}
const short = new Set(SHORT_NAMES);
const outside = new Set(OUTSIDE);

/** 구 이름이 아닌 낱말 하나가 가리킬 수 있는 법정동. gu를 주면 그 구 안에서만 찾는다. */
function dongsOf(word: string, gu?: Gu): DongKey[] {
  const name = word.replace(/(?<=..)역$/, "");
  const named = keysByName.get(short.has(name) ? `${name}동` : name) ?? keysByName.get(name.replace(/제?\d+동$/, "동")) ?? [];
  if (!gu) return areas.get(name) ?? named;
  return [...(areas.get(name) ?? []), ...named].filter((k, i, all) => k.startsWith(`${gu} `) && all.indexOf(k) === i);
}

/** AI가 부른 동네 이름을 신고 자료의 구와 법정동으로 잇는다. 뜻이 둘 이상이면 unknown. */
export function resolvePlace(name: string): Place {
  const words = name
    .replace(/\d+호선/g, " ")
    .split(/[\s()\\/·,~&]+/)
    .filter((w) => w && !/^(일대|인근|주변|근처|라인|동네|지역|경계)$/.test(w));
  if (words.some((w) => outside.has(w.replace(/(특별|광역)?시$/, "")))) return { scope: "outside" };

  const inSeoul = words.filter((w) => !/^서울(특별시|시)?$/.test(w));
  if (inSeoul.length === 0) return words.length ? { scope: "seoul" } : { scope: "unknown" };

  const gus = inSeoul.filter((w) => guOf.has(w));
  const rest = inSeoul.filter((w) => !guOf.has(w));
  if (gus.length > 1) return { scope: "unknown" };
  const named = gus.length ? guOf.get(gus[0]!)! : null;
  if (rest.length === 0) return named ? { scope: "gu", gu: named } : { scope: "unknown" };
  // "강남·역삼"은 강남구 안의 역삼동이 아니라 두 곳을 늘어놓은 말이다
  if (named && new RegExp(`${gus[0]}\\s*[·,/]`).test(name)) return { scope: "unknown" };

  const candidates = (named ? [named] : GU_NAMES).filter((gu) => rest.every((w) => dongsOf(w, named ?? undefined).some((k) => k.startsWith(`${gu} `))));
  if (candidates.length !== 1) return { scope: "unknown" };
  const gu = candidates[0]!;
  const dongs = [...new Set(rest.flatMap((w) => dongsOf(w, named ?? undefined).filter((k) => k.startsWith(`${gu} `))))];
  return { scope: "dongs", gu, dongs };
}

/** 화면에 쓸 이름. 노원 → 노원구, 신림 → 신림동, 낙성대는 그대로. */
export function displayName(word: string): string {
  return guOf.get(word) ?? (short.has(word) ? `${word}동` : word);
}
export const isGu = (word: string) => guOf.has(word);

const names = [...new Set(["서울", ...guOf.keys(), ...areas.keys(), ...short, ...keysByName.keys(), ...outside])].sort((a, b) => b.length - a.length);
const particle = "은|는|이|가|을|를|의|에|도|과|와|로|으로|보다|까지|부터|처럼|이나|나|에서|에서는|에서도|에는|에선|이라|이라면|이면|이고|이며|인|쪽|쪽은|쪽이|예요|이에요|입니다|였다|였습니다|였고";
const namePattern = new RegExp(`(?<![가-힣])(${names.join("|")})(역?)(?:(?:특별자치|특별|광역)?시)?(?=(?:${particle})?(?![가-힣]))`, "g");

/** 글에서 동네 이름이 나온 자리. 신림선, 강남권, 강남역처럼 동네가 아닌 말은 건너뛴다. */
export function findNames(text: string): { name: string; start: number; end: number }[] {
  return [...text.matchAll(namePattern)]
    .filter((m) => !m[2] || areas.has(m[1]!) || short.has(m[1]!))
    .map((m) => ({ name: m[1]!, start: m.index, end: m.index + m[0].length }));
}
