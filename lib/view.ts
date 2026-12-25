import { extractClaims } from "./claims.ts";
import type { NewWeeks } from "./genrank.ts";
import { findNames, resolvePlace } from "./places.ts";
import { Q_JACHI, Q_LOAN } from "./site-info.ts";
import type { AiAnswer, ContractBook, GenRankSnapshot, Model, Place, QuestionWeek, Verdict } from "./types.ts";
import { contractsFor, convertedRent, histogram, judge, wolse } from "./verdict.ts";
import { detailLine, LONG_ASIDE, plain, rankLabel, resultLine, shorten } from "./words.ts";

export type Checked = {
  id: string;
  week: string;
  model: string;
  placeName: string;
  placeHref: string | null;
  quote: string;
  said: string;
  /** 순위를 말한 주장의 결과. "가장 높음", "3번째로 낮음" */
  rank: string | null;
  /** 말한 금액의 구간. 하나만 말했으면 그 금액 한 칸이다. */
  range: { from: number; to: number } | null;
  verdict: Verdict;
  hist: number[];
  mark: { from: number; to: number; label: string } | { at: number; label: string } | null;
  result: string;
  detail: string;
};

export type PlacePage = {
  name: string;
  /** 새 주가 들어오며 바뀌기 전의 화면 이름까지 */
  names: string[];
  place: Extract<Place, { scope: "dongs" | "gu" }>;
  /** GenRank.com 동네 페이지로 가는 이름표 */
  entity: { slug: string; name: string };
  /** 이 동네를 말한 답. 새 주가 먼저다. */
  answers: { week: string; modelId: string; model: string; sentences: string[]; domains: string[] }[];
};

export type Site = {
  week: string;
  weeks: string[];
  models: Model[];
  jachi: QuestionWeek[];
  loan: QuestionWeek[];
  claims: Checked[];
  places: PlacePage[];
  book: ContractBook;
  /** 가장 새 주를 못 읽은 질문과 그 까닭 */
  stale: NewWeeks["stale"];
};

const keyOf = (place: Place) => (place.scope === "dongs" ? `${place.gu} ${place.dongs.toSorted().join()}` : place.scope === "gu" ? place.gu : place.scope);

/** 이름만 보고 같은 곳을 찾을 수 있는 화면 이름. 신사동처럼 여러 구에 있으면 구를 붙인다. */
function pageName(name: string, place: PlacePage["place"]): string {
  if (place.scope === "gu") return place.gu;
  const dongs = place.dongs.map((d) => d.split(" ")[1]!).join("·");
  const short = name.replace(/\s*\(.*\)$/, "").replace(/^\S+구\s+/, "");
  const names = place.dongs.length === 1 ? [dongs] : [short, dongs];
  return names.find((n) => keyOf(resolvePlace(n)) === keyOf(place)) ?? `${place.gu} ${dongs}`;
}

/** 글이 그 동네를 말하는지. "면목동"에서 "목동"을 찾지 않는다. */
function mentions(text: string, name: string, place: Place): boolean {
  const at = text.indexOf(name);
  return (at >= 0 && !/[가-힣]/.test(text[at - 1] ?? "")) || findNames(text).some((n) => keyOf(resolvePlace(n.name)) === keyOf(place));
}

/** 그 동네를 말한 문장. 긴 괄호는 줄이되 그 동네 이름이 든 괄호는 남긴다. */
const sentencesAbout = (text: string, name: string, place: Place) =>
  text.split("\n")
    .filter((line) => !/^\s*\[\d+\]\s*\[/.test(line)) // 인용한 글 목록
    .flatMap((line) => line.split(/(?<=[.!?])\s+/))
    .map((s) => plain(s).replace(LONG_ASIDE, (aside) => (mentions(aside, name, place) ? aside : "(…)")))
    .filter((s) => s.length > name.length + 4 && mentions(s, name, place));

const mostCommon = (entities: PlacePage["entity"][]) =>
  Object.values(Object.groupBy(entities, (e) => e.slug)).reduce((a, b) => (b!.length > a!.length ? b : a))![0]!;

function buildPlaces(weeks: QuestionWeek[], modelName: (id: string) => string): PlacePage[] {
  const pages = new Map<string, PlacePage>();
  const entities = new Map<string, PlacePage["entity"][]>();
  const rowOf = (answer: AiAnswer, week: string, sentences: string[]): PlacePage["answers"][number] =>
    ({ week, modelId: answer.modelId, model: modelName(answer.modelId), sentences, domains: answer.domains });
  for (const { week, answers } of weeks) {
    for (const answer of answers) {
      for (const entity of answer.entities) {
        const place = resolvePlace(entity.name);
        if (place.scope !== "dongs" && place.scope !== "gu") continue;
        const name = pageName(entity.name, place);
        const page: PlacePage = pages.get(keyOf(place)) ?? { name, names: [], place, entity, answers: [] };
        if (!page.names.includes(name)) page.names.push(name);
        // "상도"와 "상도동"은 같은 곳이다. 화면 이름은 "동"으로 끝나는 쪽을 쓴다
        if (name.endsWith("동") && !page.name.endsWith("동")) page.name = name;
        pages.set(keyOf(place), page);
        entities.set(keyOf(place), [...(entities.get(keyOf(place)) ?? []), entity]);
        let row = page.answers.find((a) => a.week === week && a.modelId === answer.modelId);
        if (!row) {
          row = rowOf(answer, week, []);
          page.answers.push(row);
        }
        row.sentences = [...new Set([...row.sentences, ...sentencesAbout(answer.text, entity.name.replace(/^\S+구\s+/, ""), place)])];
      }
    }
  }
  // GenRank 동네 목록에 없어도 답이 금액을 말했으면 그 동네를 말한 답이다
  for (const { week, answers } of weeks) {
    for (const answer of answers) {
      for (const { place, quote } of extractClaims(answer, week)) {
        const page = pages.get(keyOf(place));
        if (page && !page.answers.some((a) => a.week === week && a.modelId === answer.modelId)) page.answers.push(rowOf(answer, week, [plain(quote)]));
      }
    }
  }
  // 글에 동 이름이 있는데 GenRank 동네 목록에 없는 답도 그 동네를 말한 답이다. "신림·봉천"과 "낙성대"는 세고 "신림역"은 세지 않는다
  for (const page of pages.values()) {
    for (const { week, answers } of weeks) {
      for (const answer of answers) {
        if (page.answers.some((a) => a.week === week && a.modelId === answer.modelId)) continue;
        const said = sentencesAbout(answer.text, page.name, page.place).filter((s) => findNames(s).some((n) => keyOf(resolvePlace(n.name)) === keyOf(page.place) && s[n.end - 1] !== "역"));
        if (page.place.scope === "dongs" && said.length > 0) page.answers.push(rowOf(answer, week, said));
      }
    }
  }
  for (const [key, page] of pages) {
    page.answers.sort((a, b) => b.week.localeCompare(a.week));
    page.entity = mostCommon(entities.get(key)!);
  }
  return [...pages.values()].sort((a, b) => b.answers.length - a.answers.length);
}

function check(answer: AiAnswer, week: string, book: ContractBook, model: string, pageOf: (place: Place) => PlacePage | undefined): Checked[] {
  return extractClaims(answer, week).map((claim, i) => {
    const verdict = judge(book, claim);
    const contracts = verdict.kind === "notCompared" ? [] : wolse(contractsFor(book, claim.place));
    const label = `AI가 말한 ${claim.label}`;
    const page = pageOf(claim.place);
    // 낙성대역처럼 동 이름이 아니면 어느 동의 계약을 셌는지 밝힌다
    const placeName = page && page.name !== claim.placeName ? `${claim.placeName}(${page.name})` : claim.placeName;
    return {
      id: `${week}-${answer.modelId}-${i}`,
      week,
      model,
      placeName,
      placeHref: page ? `/n/${encodeURIComponent(page.name)}` : null,
      quote: shorten(plain(claim.quote)),
      said: claim.label,
      rank: verdict.kind === "rank" ? `${rankLabel(claim.said, verdict)}음` : null,
      range: claim.said.kind === "extreme" ? null : claim.said.kind === "band" ? { from: claim.said.from, to: claim.said.to } : { from: claim.said.value, to: claim.said.to ?? claim.said.value + 1 },
      verdict,
      hist: histogram(contracts.map((c) => (claim.said.kind === "median" || (claim.said.kind === "band" && !claim.said.converted) ? c.rent : convertedRent(c)))),
      mark: claim.said.kind === "band" ? { from: claim.said.from, to: claim.said.to, label } : claim.said.kind === "extreme" ? null : { at: claim.said.to ? claim.said.to - 1 : claim.said.value, label },
      result: resultLine({ ...claim, placeName }, verdict),
      detail: detailLine(verdict),
    };
  });
}

/** 저장본과 새로 읽은 주를 합쳐 화면에 쓸 검산 결과를 만든다. */
export function build(saved: GenRankSnapshot, book: ContractBook, fresh: NewWeeks): Site {
  const weeksOf = (slug: string) => [...(fresh.weeks[slug] ?? []), ...saved.questions[slug]!.weeks];
  const [jachi, loan] = [weeksOf(Q_JACHI), weeksOf(Q_LOAN)];
  const names = new Map([...fresh.models, ...saved.models].map((m) => [m.id, m]));
  const answered = new Set([...jachi, ...loan].flatMap((w) => w.answers.map((a) => a.modelId)));
  // 이름을 아직 모르는 새 AI도 줄에서 빠뜨리지 않는다
  const models = [
    ...[...names.values()].filter((m) => answered.has(m.id)),
    ...[...answered].filter((id) => !names.has(id)).map((id) => ({ id, name: id, retired: false })),
  ];
  const modelName = (id: string) => models.find((m) => m.id === id)!.name;
  const places = buildPlaces(jachi, modelName);
  const byKey = new Map(places.map((p) => [keyOf(p.place), p]));
  return {
    week: jachi[0]!.week,
    weeks: jachi.map((w) => w.week),
    models,
    jachi,
    loan,
    claims: jachi.flatMap((w) => w.answers.flatMap((a) => check(a, w.week, book, modelName(a.modelId), (place) => byKey.get(keyOf(place))))),
    places,
    book,
    stale: fresh.stale,
  };
}
