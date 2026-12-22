import { displayName, findNames, isGu, resolvePlace } from "./places.ts";
import type { AiAnswer, Claim, Gu, Place, Said } from "./types.ts";

type Spot = { name: string; place: Place };
/** "중랑구 면목동, 강북구 수유동"처럼 한 덩어리로 불린 동네들 */
type Group = { spots: Spot[]; start: number; end: number };
type Amount = { start: number; end: number; said: Exclude<Said, { kind: "extreme" }>; label: string };
type Found = { spot: Spot; said: Said; label: string };
type Line = { row: { title: string; cell: string }[] | null; text: string; heads: string[]; context: string };

const RENT = /월세|임대료|시세|원룸/;
/** 이 말이 있으면 원룸 한 칸의 월세로 읽지 않는다. */
const NOT_A_ROOM = /고시(?:원|텔|촌)|쉐어|셰어|하숙|기숙사|룸메이트|투룸|쓰리룸|아파트|생활비|예산(?!을 아끼)/;
/** 금액 바로 앞을 다스리는 말이 월세가 아닌 경우. 사이에 다른 숫자가 있으면 그 숫자의 말이다. */
const NOT_RENT = /억\s*$|(?:보증금|관리비|공과금|식비|교통비|난방비|통신비|전세|매매|소득|월급|연봉|대출|이자|지원|수수료|이사비|계약금|주거비)(?:(?!월세|임대료|시세)[^\d])*$/;
/** 절약액, 차액, 한쪽이 열린 금액("50만 원 이하", "30만 원대부터"), 가정("50만 원이라도") */
const NOT_A_LEVEL =
  /^\**\s*(?:정도|가량)?\s*(?:을|를|이|가|씩)?\s*(?:더\s*)?(?:아끼|아낄|절약|절감|줄|낮|비싸|비싼|저렴|싸|싼|차이|오르|오른|올랐|올라|상승|내려|내린|내렸|하락|떨어|지원|보조|할인|이하|이상|미만|초과|부터|까지|에서|이라(?!고)|이면|인데|짜리)/;
/** "30만 원대는 거의 없어요", "100만 원을 넘어요", "40만 원대였지만 지금은" */
const DENIED = /^[^,.]{0,15}(?:없|어렵|어려|힘들|드물|불가|넘[는어기])|^[^,.]{0,8}지만,?\s*(?:지금|현재|최근|요즘)/;
/** "50만 원도 가능", "50만 원에 구한"은 시세가 아니라 한 집의 값이다. */
const ONE_HOME = /^\**\s*(?:도|에|매물|방|원룸)/;
/** 동네 이름이 문장의 주어나 제목으로 쓰였을 때 바로 뒤에 오는 말. "강남까지", "서울에서"는 걸린다. */
const SUBJECT =
  /^\s*(?:일대|인근|주변|근처)?\**(?:\s*(?:은|는|이|가|의|을|를|도)(?![가-힣])|\s*[:(—]|\s+(?:지역\s+)?(?:약|원룸|연립|소형|평균|월세|임대료|전용|시세)|\s*$)/;
/** 동네와 금액 사이에 이 말이 있으면 그 동네의 금액이 아니거나, 어느 금액인지 알 수 없다. */
const NOT_ITS_OWN = /보다|비해|대비|달리|벗어나|제외|각각/;
/** 금액이 평균인지 중위 값인지 밝힌 말. "평균보다 싼 40만 원대"는 밝힌 것이 아니다. */
const TYPICAL = /(평균|중위|중앙값)(?!\s*보다|에 비해|\s*대비)/g;
const AT_1000 = /보증금\s*(?:1,?000만|1천만)\s*원?\s*(?:환산\s*)?기준/;
const COMMUTE = /출근|출퇴근|통근/;

/** 동네 이름 사이에 이것만 있으면 한 덩어리다. */
const LINK = /^\s*(?:일대)?\s*(?:[·,、/&~]|\\~|과|와|및|그리고)?\s*$/;

const NUMBER = String.raw`(\d[\d,]*(?:\.\d+)?)`;
const MAN = String.raw`만\s*(?:(\d)천\s*)?원?\s*(대)?`;
const AMOUNT = new RegExp(String.raw`(?<![\d.,억])${NUMBER}\s*(?:(?:${MAN})?\s*(?:\\?~|-|–|부터)\s*${NUMBER}\s*)?만\s*(?:(\d)천\s*)?원\s*(대)?(\s*초반)?(?:까지)?`, "g");

const CHEAP = "낮|저렴|싼|싸|적";
const DEAR = "높|비싸|비싼|비쌌";
const NOUN_THEN_MOST = new RegExp(String.raw`(?:월세|임대료|시세)(?:\s*부담)?(?:이|가|은|는|도)?\s*(?:서울(?:에서|\s*내에서)?\s*|상대적으로\s*)*가장\s*(${CHEAP}|${DEAR})`, "g");
const MOST_THEN_NOUN = new RegExp(String.raw`가장\s*(?:월세|임대료)[^\s,.]*(?:\s*시세)?(?:이|가)\s*(${CHEAP}|${DEAR})`, "g");
const AMOUNT_THEN_MOST = new RegExp(String.raw`^\**\s*으?로\s*(?:서울에서\s*)?가장\s*(${CHEAP}|${DEAR})`);
/** "가장 낮은 편", "가장 저렴한 곳 중 하나", "가장 싸다는 것과 달리"는 순위를 말한 것이 아니다. */
const HEDGED = /^[가-힣]*\s*(?:편|축)|중\s*하나|^.{0,20}(?:아니|않|달리)/;

const number = (n: string, thousand?: string) => Number(n.replaceAll(",", "")) + (thousand ? Number(thousand) / 10 : 0);
const topOf = (v: number, isBand: boolean, early: boolean) =>
  !isBand ? Math.floor(v) + 1 : v % 10 === 0 ? v + (early ? 5 : 10) : v % 5 === 0 ? v + 5 : Math.floor(v) + 1;

/** 괄호 속 설명("관악구(신림, 봉천)")은 빈칸으로 덮는다. 금액이 든 괄호는 남긴다. 글자 자리는 그대로다. */
const hideAsides = (s: string) => s.replace(/\\?\([^()]*\)/g, (m) => (/\d\s*만/.test(m) ? m : " ".repeat(m.length)));

function groupsIn(text: string): Group[] {
  const groups: Group[] = [];
  let hint: Gu | null = null;
  for (const { name, start, end } of findNames(text)) {
    const previous: Group | undefined = groups.at(-1);
    const gap = text.slice(previous?.end ?? 0, start);
    const group = previous && LINK.test(gap) ? previous : null;
    // "중랑구 면목동"의 중랑구, "서울 강남구"의 서울은 뒤 이름을 꾸미는 말이다
    const last = group?.spots.at(-1)?.place.scope;
    const qualified = /^\s+$/.test(gap) && (last === "gu" || last === "seoul" || last === "outside");
    if (group && qualified && last === "outside") {
      group.end = end;
      continue;
    }
    if (!group || isGu(name)) hint = null;
    const hinted: Place = resolvePlace(hint ? `${hint} ${name}` : name);
    const place: Place = hinted.scope === "unknown" && !qualified ? resolvePlace(name) : hinted;
    if (place.scope === "gu") hint = place.gu;
    const spot = { name: displayName(name.replace(/(?<=..)역$/, "")), place };
    if (group) {
      if (qualified) group.spots.pop();
      group.spots.push(spot);
      group.end = end;
    } else groups.push({ spots: [spot], start, end });
  }
  return groups;
}

function amountsIn(text: string): Amount[] {
  return [...text.matchAll(AMOUNT)].flatMap((m): Amount[] => {
    const [whole, a, aThousand, , b, thousand, dae, early] = m;
    const start = m.index;
    const end = start + whole.length;
    const from = number(a!, b ? aThousand : thousand);
    const last = b ? number(b, thousand) : from;
    const [before, after] = [text.slice(0, start), text.slice(end)];
    // 원룸 월세로 볼 수 없는 크기. "보증금"을 빼고 1,000만 원만 적은 문장도 여기서 걸린다
    if (from < 10 || last > 300 || last < from) return [];
    if (NOT_RENT.test(before) || NOT_A_LEVEL.test(after) || DENIED.test(after)) return [];
    const near = before.slice(Math.max(0, ...groupsIn(before).map((g) => g.end)));
    const typical = [...near.matchAll(TYPICAL)].at(-1)?.[1];
    const kind = !typical || typical === "평균" ? "average" as const : "median" as const;
    const label = `${typical ? (typical === "평균" ? "평균 " : "중위 ") : ""}${from}만${b ? `~${last}만` : ""} 원${dae ?? ""}${early ? " 초반" : ""}`;
    if (!b && !dae) return ONE_HOME.test(after) ? [] : [{ start, end, label, said: { kind, value: from } }];
    const to = topOf(last, Boolean(dae), Boolean(early));
    if (typical) return [{ start, end, label, said: { kind, value: from, to } }];
    return [{ start, end, label, said: { kind: "band", from: Math.floor(from), to, ...(AT_1000.test(text) && { converted: true as const }) } }];
  });
}

/** 제목이나 앞머리에서 동네를 가져온다. 한 구 안의 한 덩어리일 때만 쓴다. */
function placesOfHead(head: string): Spot[] {
  const text = hideAsides(head);
  const groups = groupsIn(text);
  if (groups.length !== 1 || COMMUTE.test(text)) return [];
  const { spots } = groups[0]!;
  if (spots.length === 1 && spots[0]!.place.scope !== "seoul") return spots;
  const gus = new Set(spots.map(({ place }) => (place.scope === "dongs" ? place.gu : null)));
  return gus.size === 1 && !gus.has(null) ? spots : [];
}

const hasPlace = (s: string) => groupsIn(hideAsides(s)).length > 0;
const placesOfHeads = (heads: string[]): Spot[] => {
  const nearest = heads.find(hasPlace);
  return nearest ? placesOfHead(nearest) : [];
};

function claimsInSentence(raw: string, heads: string[], context: string): Found[] {
  if (NOT_A_ROOM.test(raw) || !RENT.test(raw + context)) return [];
  const text = hideAsides(raw);
  const named = groupsIn(text);
  const groups = named.filter((g) => SUBJECT.test(text.slice(g.end)));
  const amounts = amountsIn(text);
  const found: { at: number; spots: Spot[]; said: Said; label: string }[] = [];

  /** at 앞에서 가장 가까운 주어. 이미 다른 금액을 가져간 동네면 아무에게도 붙이지 않는다. */
  const subjectBefore = (at: number): Spot[] => {
    const group = groups.findLast((g) => g.end <= at);
    if (!group) return placesOfHeads(heads);
    const between = text.slice(group.end, at);
    const taken = amounts.some((a) => a.start >= group.end && a.end <= at);
    return taken || NOT_ITS_OWN.test(between) ? [] : group.spots;
  };

  for (const { start, end, said, label } of amounts) {
    const next = groups.find((g) => g.start >= end);
    // "월세 30만 원대도 가능한 수유동"은 뒤에 나온 동네의 금액이라 앞이나 제목에 붙이지 않는다
    if (next && !/[,.(]/.test(text.slice(end, next.start)) && !groups.some((g) => g.end <= start)) continue;
    // 제목에서 가져온 동네라도 이 문장이 뒤에서 따로 짚으면 그쪽 금액이 그 동네의 것이다
    const later = named.filter((g) => g.start >= end).flatMap((g) => g.spots.map((s) => s.name));
    const spots = subjectBefore(start).filter((s) => !later.includes(s.name));
    found.push({ at: start, spots, said, label });
    const most = AMOUNT_THEN_MOST.exec(text.slice(end));
    if (most && !HEDGED.test(text.slice(end + most[0].length))) found.push({ at: end, spots, ...extreme(most[1]!) });
  }
  for (const m of [...text.matchAll(NOUN_THEN_MOST), ...text.matchAll(MOST_THEN_NOUN)]) {
    const tail = text.slice(m.index + m[0].length);
    if (HEDGED.test(tail)) continue;
    const where = /^[가-힣]*\s+(?:곳|지역|자치구|구|동네)(?:은|는)\s*/.exec(tail);
    const spots = where ? (named.find((g) => g.start === text.length - tail.length + where[0].length)?.spots ?? []) : subjectBefore(m.index);
    found.push({ at: m.index, spots, ...extreme(m[1]!) });
  }

  return found
    .sort((a, b) => a.at - b.at)
    // 순위는 구 하나를 짚어 말했을 때만 주장으로 본다
    .filter(({ spots, said }) => said.kind !== "extreme" || (spots.length === 1 && spots[0]!.place.scope === "gu"))
    .flatMap(({ spots, said, label }) => spots.filter((s) => s.place.scope !== "unknown").map((spot) => ({ spot, said, label })));
}

// "비싼"에도 "싼"이 들어 있어 비싼 쪽을 먼저 본다
const extreme = (word: string): Pick<Found, "said" | "label"> =>
  new RegExp(DEAR).test(word) ? { said: { kind: "extreme", end: "highest" }, label: "가장 높음" } : { said: { kind: "extreme", end: "lowest" }, label: "가장 낮음" };

const headOf = (item: string) => /^\s*(\*\*.+?\*\*|[^:|]{1,60}(?=:))/.exec(item)?.[1] ?? "";

const cellsOf = (row: string) => row.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

/** 줄마다 동네를 물려줄 수 있는 앞머리(가까운 것 먼저)를 붙인다. */
function linesOf(text: string): Line[] {
  const lines: Line[] = [];
  let heading = "";
  let intro = "";
  let parents: { indent: number; text: string }[] = [];
  let previous = "";
  let titles: string[] = [];
  for (const raw of text.split("\n")) {
    if (raw.trim() === "") continue;
    if (/^\s*#{1,6}\s|^\s*\*\*[^*]+\*\*\s*$/.test(raw)) {
      [heading, intro, parents] = [raw, "", []];
      continue;
    }
    // 인용한 글 목록
    if (/^\s*\[\d+\]\s*\[/.test(raw)) continue;
    if (/^[\s|:-]+$/.test(raw)) {
      titles = cellsOf(previous);
      continue;
    }
    const row = / \| /.test(raw) ? cellsOf(raw).map((cell, i) => ({ title: titles[i] ?? "", cell })) : null;
    if (!row) titles = [];
    const item = /^(\s*)(?:[-*•]|\d+[.)])\s+(.*)$/.exec(raw);
    if (item) {
      const indent = item[1]!.length;
      parents = parents.filter((p) => p.indent < indent);
    } else {
      parents = [];
      if (!row) intro += raw;
    }
    const heads = [headOf(item?.[2] ?? raw), ...parents.map((p) => p.text).reverse(), heading];
    const context = `${raw} ${/^\W*이어/.test(raw) ? previous : ""}`;
    if (item) parents.push({ indent: item[1]!.length, text: item[2]! });
    // 고시원 시세를 적은 절은 줄마다 고시원이라고 다시 쓰지 않는다
    if (!/고시(?:원|텔)|하숙|쉐어|셰어/.test(heading + intro)) lines.push({ row, text: raw, heads, context });
    previous = raw;
  }
  return lines;
}

const sentencesOf = (line: string) => line.split(/(?<=[가-힣)\]"'”’*][.!?])\s+/);
const trimEdges = (s: string) => s.replace(/^\s*(?:(?:[-*•]|\d+[.)])\s+)?/, "").trim();

// shortcut: 정해 둔 표현만 읽어 놓치는 말이 있음, 새 주의 답에서 빠진 주장이 보이면 표현과 test/fixtures를 함께 늘린다
/** 답에서 "어느 동네의 월세가 얼마"라고 말한 곳만 뽑는다. 애매하면 버린다. */
export function extractClaims(answer: Pick<AiAnswer, "modelId" | "text">, week: string): Claim[] {
  const claims = new Map<string, Claim>();
  const add = (quote: string, found: Found[]) => {
    for (const { spot, said, label } of found) {
      const key = JSON.stringify([spot.name, said]);
      if (!claims.has(key)) claims.set(key, { week, modelId: answer.modelId, quote, placeName: spot.name, place: spot.place, said, label });
    }
  };
  for (const { row, text, heads, context } of linesOf(answer.text)) {
    if (!row) {
      for (const s of sentencesOf(text)) add(trimEdges(s), claimsInSentence(s, heads, context));
      continue;
    }
    // 동네 이름으로 시작하는 칸이 하나뿐일 때만 그 칸을 행의 주인으로 본다
    const owners = row.filter(({ cell }) => groupsIn(hideAsides(cell))[0]?.start === 0).map(({ cell }) => cell);
    if (NOT_A_ROOM.test(text)) continue;
    const quote = text.replace(/^[\s|]+|[\s|]+$/g, "");
    for (const { title, cell } of row) add(quote, claimsInSentence(`${title}: ${cell}`, owners.length === 1 && owners[0] !== cell ? owners : [], ""));
  }
  return [...claims.values()];
}
