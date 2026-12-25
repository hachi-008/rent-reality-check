import type { PlaceNews, RoomCheck } from "./room.ts";
import { ENOUGH, type Rank, type SizeRow } from "./size.ts";
import type { Claim, House, Said, Verdict } from "./types.ts";
import { MIN_CONTRACTS } from "./verdict.ts";

/** 만 원 단위 숫자를 읽는 말로. 15000 → "1억 5,000만 원" */
export function won(v: number): string {
  if (v < 0) return `−${won(-v)}`;
  const rounded = Math.round(v * 10) / 10;
  const eok = Math.floor(rounded / 10000);
  const man = rounded - eok * 10000;
  if (eok === 0) return `${man.toLocaleString("ko-KR")}만 원`;
  return man === 0 ? `${eok}억 원` : `${eok}억 ${man.toLocaleString("ko-KR")}만 원`;
}
/** "89.5만 / 원", "61만 / 8천 원", "가운데 / 값", "6개 중 / 4개"로 줄이 갈라지지 않게 묶는다. */
export const keep = (line: string) => line
  .replace(/([만천]) 원/g, "$1\u00a0원").replace(/([억만]) (?=\d)/g, "$1\u00a0").replace(/%(?=[가-힣])/g, "%\u2060").replace(/(?<=\d)㎡/g, "\u2060㎡").replace(/㎡(?=[가-힣])/g, "㎡\u2060").replace(/(?<=단독|연립)·(?=다)/g, "\u2060·\u2060")
  .replace(/(?<![가-힣])(월|약|연|답|월세|보증금|순자산) (?=\d)/g, "$1\u00a0")
  .replace(/(?<![가-힣])(가운데|새|한|넣어|몇|혼자|보여) (?=값|월세|달|%|사는|줘요)/g, "$1\u00a0")
  .replace(/더 (?=넓|좁|오래|새)/g, "더\u00a0").replace(/(\d[건개]) 중 (?=\d)/g, "$1\u00a0중\u00a0").replace(/원\(연 (?=\d)/g, "원\u2060(연\u00a0").replace(/구 (?=\d+개)/g, "구\u00a0").replace(/못 (?=미)/g, "못\u00a0").replace(/AI (?=답은)/g, "AI\u00a0").replace(/일 (?=주[에)])/g, "일\u00a0");

/** 모두가 아니면 100.0%로, 하나라도 있으면 0.0%로 쓰지 않는다. */
export const percent = (share: number) => `${(share === 0 || share === 1 ? share * 100 : Math.min(99.9, Math.max(0.1, share * 100))).toFixed(1)}%`;
export const count = (n: number) => `${n.toLocaleString("ko-KR")}건`;

/** "2025년 10월 1일부터 12월 31일까지" */
export function period(from: string, to: string): string {
  const [a, b] = [from, to].map((d) => d.split("-").map(Number)) as [number[], number[]];
  return `${a[0]}년 ${a[1]}월 ${a[2]}일부터 ${a[0] === b[0] ? "" : `${b[0]}년 `}${b[1]}월 ${b[2]}일까지`;
}
/** "2025년 10월부터 12월까지" */
export const monthSpan = (from: string, to: string) => period(from, to).replace(/ \d+일/g, "");
/** "2026-12-22" → "2026년 12월 22일" */
export const fullDate = (iso: string) => iso.split("-").map(Number).map((n, i) => `${n}${"년월일"[i]}`).join(" ");
/** "2026-12-22" → "12월 22일" */
export const dayName = (iso: string) => fullDate(iso).replace(/^\d+년 /, "");
export const addDays = (iso: string, days: number) => new Date(Date.parse(iso) + days * 86_400_000).toISOString().slice(0, 10);
/** 계약 자료가 AI의 답보다 두 달 넘게 앞서면 그 사실을 밝힌다. */
export function ageNote(contractsTo: string, week: string): string {
  const months = Math.round((Date.parse(week) - Date.parse(contractsTo)) / (30.44 * 86_400_000));
  return months < 2 ? "" : keep(`AI가 답한 때보다 약 ${months === 12 ? "1년" : `${months}개월`} 앞선 계약이에요.`);
}
/** "2026-11-01" → "11/1" */
export const monthDay = (iso: string) => iso.split("-").slice(1).map(Number).join("/");

/** 답 원문의 마크다운 표시와 각주 번호를 걷어 낸다. 글자는 바꾸지 않는다. */
export const plain = (text: string) => text.replace(/\\?\[강조 표시[^\]]*\]/g, "").replace(/\s*\[\d+(?:,\s*\d+)*\]/g, "").replace(/\*\*|\\(?=[~()\-.])/g, "").replace(/^[\s*#>|-]+|[\s*|]+$/g, "");

export const LONG_ASIDE = /\([^()]{30,}\)/g;
/** 인용문 속 긴 괄호는 (…)로 줄인다. */
export const shorten = (quote: string) => quote.replace(LONG_ASIDE, "(…)");

/** 견준 값이 보증금을 맞춘 것인지. 방 그림의 보증금 1,000만 원과 섞여 읽히지 않게 적는다. */
export const countedBy = (v: Verdict) =>
  v.kind === "average" || (v.kind === "band" && v.converted) ? "보증금은 1,000만 원으로 맞춰 셌어요." : v.kind === "band" || v.kind === "median" ? "보증금은 가리지 않고 셌어요." : "";

/** 받침이 있으면 앞의 조사, 없으면 뒤의 조사를 붙인다. */
export function josa(word: string, withFinal: string, without: string) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return word + (code >= 0 && code < 11172 && code % 28 > 0 ? withFinal : without);
}

/** "마곡동·내발산동·…"은 "마곡동 등"으로 줄인다. 그림처럼 좁은 곳에 쓴다. */
export const shortName = (name: string) => name.replace(/·.*/, " 등");
export const pyeong = (area: number) => `${Math.round((area / 3.305785) * 10) / 10}평`;

/** 같은 돈으로 계약된 두 동네의 방을 견준 한 문장. 넓은 방은 오래된 집일 때가 많아 지은 해를 꼭 붙인다. 그림에 내 방이 끼면(than) 무엇과 견줬는지도 적는다. */
export function sizeLine(here: SizeRow, there: SizeRow, than = false): string {
  if (!here.room && !there.room) return "두 동네 모두 이 돈으로 신고된 계약이 적어요. 월세나 집 종류를 바꿔 보세요.";
  const [few, other] = !here.room ? [here, there] : [there, here];
  if (!here.room || !there.room) return `${josa(few.name, "은", "는")} 이 돈으로 신고된 계약이 ${count(few.n)}이라 재지 않았어요. ${josa(other.name, "은", "는")} ${count(other.n)}이에요.`;
  // 화면에 적힌 두 평수의 차이와 어긋나지 않게, 반올림한 평수끼리 뺀다
  const wider = Math.round((parseFloat(pyeong(there.room.area)) - parseFloat(pyeong(here.room.area))) * 10) / 10;
  const newer = there.room.built !== null && here.room.built !== null ? there.room.built - here.room.built : null;
  const start = `같은 돈인데 ${shortName(there.name)} 방이${than ? ` ${shortName(here.name)} 방${wider === 0 ? "과" : "보다"}` : ""}`;
  const size = wider === 0 ? "크기가 같" : `${Math.abs(wider)}평 더 ${wider > 0 ? "넓" : "좁"}`;
  if (newer === null) return `${start} ${size}${wider === 0 ? "아요" : wider > 0 ? "어요" : "아요"}.`;
  return `${start} ${size}고 ${newer === 0 ? `지은 해${wider === 0 ? "도" : "는"} 같아요` : `${Math.abs(newer)}년 더 ${newer < 0 ? "오래됐어요" : "새 건물이에요"}`}.`;
}

export const metres = (v: number) => `${v.toFixed(1)}m`;
/** 깔아 본 방의 한 변이 다른 방보다 얼마나 긴지 */
export function depthLine(name: string, side: number, than: string, thanSide: number): string {
  const more = side - thanSide;
  if (Math.abs(more) < 0.15) return `${name} 방은 ${than}이랑 한 변이 비슷해요`;
  return `${name} 방은 ${than}보다 한 변이 ${metres(Math.abs(more))} ${more > 0 ? "길어요" : "짧아요"}`;
}

/** AI가 "가장 높다"고 했으면 높은 순서로, "가장 낮다"고 했으면 낮은 순서로 센다. */
export function rankLabel(said: Said, { rank, of }: { rank: number; of: number }): string {
  const high = said.kind === "extreme" && said.end === "highest";
  const nth = high ? of - rank + 1 : rank;
  return `${nth === 1 ? "가장" : `${nth}번째로`} ${high ? "높" : "낮"}`;
}

/** 큰 글씨로 보여 줄 검산 결과. 맞다, 틀리다로 쓰지 않는다. */
export function resultLine({ placeName, said, label }: Pick<Claim, "placeName" | "said" | "label">, v: Verdict): string {
  switch (v.kind) {
    case "band":
      return `${v.converted ? "보증금을 1,000만 원으로 맞추면, " : ""}${placeName}에서 신고된 새 월세 계약 ${count(v.n)} 가운데 ${josa(label, "은", "는")} ${count(v.hits)}, ${percent(v.share)}예요.`;
    case "average":
      return `${placeName}에서 신고된 새 월세 계약의 평균은 ${won(v.mean)}이에요.${v.villaMean === null ? "" : ` 연립·다세대만 세면 ${won(v.villaMean)}이에요.`}`;
    case "median":
      return `${placeName}에서 신고된 새 월세 계약의 가운데 값은 보증금 ${won(v.depositMedian)}에 월 ${won(v.rentMedian)}이에요.`;
    case "rank":
      return `${josa(placeName, "은", "는")} 신고된 계약으로 줄 세우면 서울 ${v.of}개 구 가운데 월세가 ${rankLabel(said, v)}아요. 가운데 값은 ${won(v.median)}이에요.`;
    case "tooFew":
      return `${placeName}에서 신고된 새 월세 계약이 ${count(v.n)}뿐이라 비율을 내지 않았어요.`;
    case "notCompared":
      return `${josa(placeName, "은", "는")} 서울 계약과 맞춰 볼 수 없어 검산하지 않았어요.`;
  }
}

export function detailLine(v: Verdict): string {
  if (v.kind === "band") {
    const middle = v.converted ? `${count(v.n)} 전체의 가운데 값은 월 ${won(v.rentMedian)}이에요.` : `${count(v.n)} 전체의 가운데 값은 보증금 ${won(v.depositMedian)}에 월 ${won(v.rentMedian)}이에요.`;
    if (!v.profile) return middle;
    const p = v.profile;
    return `이 ${count(v.hits)}의 가운데 값은 보증금 ${won(p.depositMedian)}, 면적 ${p.areaMedian}㎡${p.builtMedian ? `, 지은 해 ${Math.floor(p.builtMedian)}년이에요` : "예요"}. ${middle}`;
  }
  if (v.kind === "average") return `계약 ${count(v.n)}을 모두 보증금 1,000만 원으로 맞춘 월세로 바꿔서 견줬어요. ${percent(v.atOrBelow)}가 AI가 말한 금액 이하예요. 언론에 자주 나오는 원룸 평균은 연립·다세대만 센 값이라 따로 적었어요.`;
  if (v.kind === "median") return `계약 ${count(v.n)} 가운데 ${percent(v.atOrBelow)}가 AI가 말한 금액 이하예요. AI가 보증금을 말하지 않아서 월세를 신고된 그대로 견줬어요.`;
  if (v.kind === "rank") return "보증금을 1,000만 원으로 맞춘 월세의 가운데 값으로 줄 세웠어요.";
  return "";
}

export const HOUSE_NAMES: Record<House, string> = { 단독다가구: "단독·다가구", 연립다세대: "빌라(연립·다세대)", 오피스텔: "오피스텔" };

export function roomLines(place: string, check: RoomCheck): { result: string; detail: string } {
  if (check.kind === "tooFew") return { result: `${place}에서 신고된 새 월세 계약이 ${count(check.n)}이라 비율을 내지 않았어요.`, detail: `${MIN_CONTRACTS}건이 안 되면 몇 %인지 세지 않아요. 그 동네가 있는 구를 골라서 다시 대 보세요.` };
  return {
    result: `${place}에서 신고된 새 월세 계약 ${count(check.n)} 중 ${percent(check.share)}가 이보다 싸요.${check.same ? ` ${HOUSE_NAMES[check.same.house]}만 세면 ${count(check.same.n)} 중 ${percent(check.same.share)}예요.` : ""}${check.size ? ` 같은 돈으로 계약된 방 ${count(check.size.n)} 중 ${josa(count(check.size.wider), "은", "는")} 이보다 넓어요.` : ""}`,
    detail: `이 방을 보증금 1,000만 원으로 맞추면 월 ${won(check.converted)}이에요. 계약도 모두 그렇게 맞춰서 견줬고, ${place} 계약 전체의 가운데 값은 월 ${won(check.median)}이에요.`,
  };
}

/** 이 동네 방이 같은 돈으로 좁은 편인지 넓은 편인지 */
export function rankLine(name: string, { narrow, wide, of }: Rank, mostSaid: boolean): string {
  const [at, size] = narrow <= wide ? [narrow, "좁아요"] : [wide, "넓어요"];
  return `${mostSaid ? "AI가 가장 많이 말한 " : ""}${josa(name, "은", "는")} 같은 돈이면 AI 답에 나온 동\u00a0${of}곳 중 ${at === 1 ? "방이 가장" : `${at}번째로 방이`} ${size}. 계약이 ${ENOUGH}건 이상인 곳만 셌어요.`;
}

export const placeLine = (place: string, { n, deposit, rent }: { n: number; deposit: number; rent: number }) =>
  `${place}에서 신고된 새 월세 계약 ${count(n)}의 가운데 값은 보증금 ${won(deposit)}에 월 ${won(rent)}이에요.`;

export function newsLine({ place, before, now }: PlaceNews): string {
  const change = before === null ? `${now}개예요` : before === now ? `그대로 ${now}개예요` : `${before}개에서 ${now}개로 ${now < before ? "줄었어요" : "늘었어요"}`;
  return `${josa(place, "을", "를")} 말한 답은 ${change}.`;
}

/** "마곡동·내발산동·등촌동"처럼 긴 이름이 가운뎃점 뒤에서 줄을 바꾸게 한다. */
export const breakable = (name: string) => name.replaceAll("·", "·\u200b");

/** 주소에 적힌 동네 이름. 깨진 주소면 null */
export function nameIn(param: string): string | null {
  try {
    return decodeURIComponent(param);
  } catch {
    return null;
  }
}
