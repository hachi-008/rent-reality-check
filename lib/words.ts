import type { Claim, Said, Verdict } from "./types.ts";

/** 만 원 단위 숫자를 읽는 말로. 15000 → "1억 5,000만 원" */
export function won(v: number): string {
  const rounded = Math.round(v * 10) / 10;
  const eok = Math.floor(rounded / 10000);
  const man = rounded - eok * 10000;
  if (eok === 0) return `${man.toLocaleString("ko-KR")}만 원`;
  return man === 0 ? `${eok}억 원` : `${eok}억 ${man.toLocaleString("ko-KR")}만 원`;
}
/** 큰 글씨에서 "89.5만 / 원", "17.0% / 예요"로 쪼개지지 않게 묶는다. */
export const keep = (line: string) => line.replace(/만 원/g, "만\u00a0원").replace(/억 (?=\d)/g, "억\u00a0").replace(/(?<![가-힣])(월|약|연) (?=\d)/g, "$1\u00a0").replace(/%예/g, "%\u2060예");

export const percent = (share: number) => `${(share * 100).toFixed(1)}%`;
export const count = (n: number) => `${n.toLocaleString("ko-KR")}건`;

/** "2025년 10월 1일부터 12월 31일까지" */
export function period(from: string, to: string): string {
  const [a, b] = [from, to].map((d) => d.split("-").map(Number)) as [number[], number[]];
  return `${a[0]}년 ${a[1]}월 ${a[2]}일부터 ${a[0] === b[0] ? "" : `${b[0]}년 `}${b[1]}월 ${b[2]}일까지`;
}
/** "2026-12-22" → "2026년 12월 22일" */
export const fullDate = (iso: string) => iso.split("-").map(Number).map((n, i) => `${n}${"년월일"[i]}`).join(" ");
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

/** 받침이 있으면 앞의 조사, 없으면 뒤의 조사를 붙인다. */
export function josa(word: string, withFinal: string, without: string) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return word + (code >= 0 && code < 11172 && code % 28 > 0 ? withFinal : without);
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
    const middle = v.converted ? `그렇게 맞춘 이 동네 가운데 값은 월 ${won(v.rentMedian)}이에요.` : `이 동네 가운데 값은 보증금 ${won(v.depositMedian)}에 월 ${won(v.rentMedian)}이에요.`;
    if (!v.profile) return middle;
    const p = v.profile;
    const built = p.builtMedian ? `${p.house}, 절반은 ${Math.floor(p.builtMedian)}년이나 그 전에 지은 건물이에요` : josa(p.house, "이에요", "예요");
    return `그 계약들은 보증금 가운데 값이 ${won(p.depositMedian)}, 면적 가운데 값이 ${p.areaMedian}㎡이고 ${Math.round(p.houseShare * 100)}%가 ${built}. ${middle}`;
  }
  if (v.kind === "average") return `계약 ${count(v.n)}을 모두 보증금 1,000만 원으로 맞춘 월세로 바꿔서 견줬어요. ${percent(v.atOrBelow)}가 AI가 말한 금액 이하예요. 언론에 자주 나오는 원룸 평균은 연립·다세대만 센 값이라 따로 적었어요.`;
  if (v.kind === "median") return `계약 ${count(v.n)} 가운데 ${percent(v.atOrBelow)}가 AI가 말한 금액 이하예요. AI가 보증금을 말하지 않아서 월세를 신고된 그대로 견줬어요.`;
  if (v.kind === "rank") return "보증금을 1,000만 원으로 맞춘 월세의 가운데 값으로 줄 세웠어요.";
  return "";
}

/** "마곡동·내발산동·등촌동"처럼 긴 이름이 가운뎃점 뒤에서 줄을 바꾸게 한다. */
export const breakable = (name: string) => name.replaceAll("·", "·\u200b");
