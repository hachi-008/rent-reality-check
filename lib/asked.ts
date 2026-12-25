import { Q_JACHI } from "./site-info.ts";
import type { QuestionWeek } from "./types.ts";

/** 방을 구할 때 AI에게 물을 만한 질문. GenRank.com이 매주 같은 말로 묻는 것 가운데 골랐다. */
export const ASKED = [
  Q_JACHI,
  "realestate-agents-best-studio-rental",
  "realestate-agents-best-studio-rental-2",
  "realestate-agents-transactional-proptech-agent",
  "realestate-agents-best-proptech-agent",
  "lifestyle-realestate-best-general-2",
  "realestate-coliving-best-general",
  "realestate-coliving-best-general-2",
  "realestate-coliving-best-general-3",
  "realestate-coliving-transactional-general",
];

/** 방을 보러 가거나 계약하기 전에 살펴볼 것 */
export const TOPICS = {
  fee: { name: "관리비", said: /관리비/ },
  deed: { name: "등기부등본", said: /등기부|등기사항/ },
  insurance: { name: "보증금 반환 보증", said: /보증보험|반환\s?보증|보증\s?가입/ },
  night: { name: "밤길과 치안", said: /치안|밤길|가로등|골목길|CCTV/ },
  noise: { name: "소음과 방음", said: /소음|방음/ },
  light: { name: "채광, 수압, 곰팡이", said: /채광|햇빛|수압|곰팡이|결로/ },
  size: { name: "방 크기", said: /(?:방|개인실|호실|개인 공간)(?:의|\s)*(?:실제\s*)?(?:크기|넓이|면적|평수)|전용\s?면적|실평수|실제\s*(?:크기|넓이|면적|평수)/ },
};
export type Topic = keyof typeof TOPICS;
const topics = Object.keys(TOPICS) as Topic[];

export type Quote = { modelId: string; text: string };
/** said = 살펴보라고 한 답의 수, size = 그중 방 크기를 말한 문장, how = 방을 재는 방법을 말한 문장. 답 하나에 문장 하나만 남긴다. */
export type AskedWeek = { week: string; answers: number; said: Record<Topic, number>; size: Quote[]; how: Quote[] };
/** data/asked.json. weeks는 새 주가 먼저 */
export type Asked = { slug: string; text: string; weeks: AskedWeek[] };

const LOOK = /확인하|확인해|확인이 필요|체크|따져|살펴|비교하|비교해|문의|직접 (?:방문|보)|투어|정하|설정|추가하/;
/** "평면도를 확인할 수 있어요"는 앱의 기능이지 하라는 말이 아니다 */
const FEATURE = /(?:확인|비교|살펴볼|체크)할 수 있/;
/** "방 크기에 따라 값이 달라진다"는 크기를 보라는 말이 아니다 */
const VARIES = /(?:크기|넓이|면적|평수)[^.]{0,24}(?:에 따라|달라|다르)|별로 방 크기|(?:크기|넓이|면적)를 줄이/;
const HOW = /줄자|치수|실측|측정(?:해|하)|(?:직접|방을|방바닥을|벽을|길이를)\s*재(?:어|\s?보|고|면|세)|(?<!헛|첫)걸음(?:으로|을 세|\s*수)|(?:침대|책상)[^.\n]{0,12}(?:들어가|놓을 수|놓아)/;

const sentences = (text: string) => text.split(/(?<=[.!?])\s+|\n+/).map((s) => s.replace(/\*\*|`|^[\s*#>|-]+|\s*\[[\d, ]+\]/g, "").trim()).filter(Boolean);
const tells = (topic: Topic) => (s: string) => TOPICS[topic].said.test(s) && LOOK.test(s) && !FEATURE.test(s) && !(topic === "size" && VARIES.test(s));

export function countWeek({ week, answers }: QuestionWeek): AskedWeek {
  const split = answers.map(({ modelId, text }) => ({ modelId, lines: sentences(text) }));
  const quotes = (test: (s: string) => boolean): Quote[] => split.flatMap(({ modelId, lines }) => {
    const text = lines.find(test);
    return text ? [{ modelId, text }] : [];
  });
  const said = Object.fromEntries(topics.map((t) => [t, quotes(tells(t)).length])) as Record<Topic, number>;
  return { week, answers: answers.length, said, size: quotes(tells("size")), how: quotes((s) => HOW.test(s)) };
}

/** 문장이 되도록 마침표 없이 끝난다 */
export const askedLine = ({ answers, how }: AskedTotal) => `AI 답 ${answers}개 중 방 재는 방법을 알려 준 답은 ${how ? `${how}개예요` : "없어요"}`;

export type AskedTotal = { answers: number; how: number; said: { topic: Topic; name: string; answers: number }[] };
/** 많이 말한 것부터 */
export function askedTotal(weeks: AskedWeek[]): AskedTotal {
  const sum = (of: (w: AskedWeek) => number) => weeks.reduce((a, w) => a + of(w), 0);
  return {
    answers: sum((w) => w.answers),
    how: sum((w) => w.how.length),
    said: topics.map((topic) => ({ topic, name: TOPICS[topic].name, answers: sum((w) => w.said[topic]) })).sort((a, b) => b.answers - a.answers),
  };
}
