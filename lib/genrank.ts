import type { Model, QuestionWeek } from "./types.ts";

/** 이 파일의 함수는 실패하면 늘 이 모양을 던진다. detail은 로그용이고 키가 들어가지 않는다. */
export type GenRankError = { kind: "slow" | "limit" | "error"; detail: string };

type Json = Record<string, unknown>;

const failure = (kind: GenRankError["kind"], detail: string): GenRankError => ({ kind, detail });
const text = (v: unknown, name: string): string => {
  if (typeof v !== "string") throw failure("error", `모양이 다름: ${name}`);
  return v;
};
const list = (v: unknown, name: string): Json[] => {
  if (!Array.isArray(v)) throw failure("error", `모양이 다름: ${name}`);
  return v;
};

function parseJson(raw: string): Json | null {
  try {
    const v: unknown = JSON.parse(raw);
    return v && typeof v === "object" ? (v as Json) : null;
  } catch {
    return null;
  }
}

export async function fetchGenRank(path: string, key: string): Promise<Json> {
  const url = new URL(`https://www.genrank.com/api/v2${path}`);
  url.searchParams.set("language", "ko");
  let res: Response;
  let raw: string;
  try {
    res = await fetch(url, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(8000) });
    raw = await res.text();
  } catch (e) {
    const { name } = e as Error;
    throw failure(name === "TimeoutError" ? "slow" : "error", `${path} ${name}`);
  }
  const body = parseJson(raw);
  if (res.status === 429) throw failure("limit", `${path} ${body?.code}`);
  if (!res.ok || !body) throw failure("error", `${path} ${res.status} ${body?.code}`);
  return body;
}

/** 측정이 끝난 전국 주. 새 주가 먼저다. */
export async function completedWeeks(key: string): Promise<string[]> {
  const body = await fetchGenRank("/runs?scope=national&weeks=26", key);
  const weeks = list(body.runs, "runs").filter((r) => r.status === "completed").map((r) => text(r.week_start, "week_start")).sort().reverse();
  if (weeks.length === 0) throw failure("error", "끝난 측정이 없음");
  return weeks;
}

/** 지금 쓰는 AI와 그만 쓰는 AI의 이름 */
export async function fetchModels(key: string): Promise<Model[]> {
  const body = await fetchGenRank("/models", key);
  const named = (v: unknown, name: string, retired: boolean) => list(v, name).map((m) => ({ id: text(m.model_id, "model_id"), name: text(m.name, "name"), retired }));
  return [...named(body.models, "models", false), ...named(body.retired ?? [], "retired", true)];
}

const isText = (v: unknown): v is string => typeof v === "string" && v !== "";

/** /questions/{slug}/results 응답에서 쓰는 것만 남긴다. 이름이 빠진 동네나 인용은 그것만 버린다. */
export function parseResults(body: Json): { text: string; week: QuestionWeek } {
  return {
    text: text((body.question as Json | undefined)?.text, "question.text"),
    week: {
      week: text(body.week_start, "week_start"),
      answers: list(body.responses, "responses").filter((r) => r.status === "ok" && r.response_text).map((r) => ({
        modelId: text(r.model_id, "model_id"),
        text: text(r.response_text, "response_text"),
        entities: list(r.entities ?? [], "entities").flatMap(({ slug, name }) => (isText(slug) && isText(name) ? [{ slug, name }] : [])),
        domains: [...new Set(list(r.citations ?? [], "citations").map((c) => c.domain).filter(isText))],
      })),
    },
  };
}

export async function fetchResults(slug: string, week: string, key: string) {
  const parsed = parseResults(await fetchGenRank(`/questions/${slug}/results?week=${week}`, key));
  if (parsed.week.week !== week) throw failure("error", `${slug} ${week} 대신 ${parsed.week.week}이 옴`);
  if (parsed.week.answers.length === 0) throw failure("error", `${slug} ${week}에 답이 하나도 없음`);
  return parsed;
}

/** 질문 slug마다 새로 읽은 주(새 주가 먼저)와, 가장 새 주를 못 읽은 까닭 */
export type NewWeeks = { weeks: Record<string, QuestionWeek[]>; models: Model[]; stale: Partial<Record<string, GenRankError["kind"]>> };
type Reads = {
  weeks: () => Promise<string[]>;
  models: () => Promise<Model[]>;
  answers: (slug: string, week: string) => Promise<QuestionWeek>;
};

/** 저장해 둔 주보다 새로 끝난 주를 모두 읽는다. 한 질문이나 한 주를 못 읽어도 나머지는 살린다. */
export async function readNew(slugs: string[], savedWeek: string, read: Reads): Promise<NewWeeks> {
  const kindOf = (e: unknown) => (e as Partial<GenRankError> | null)?.kind ?? "error";
  const result: NewWeeks = { weeks: {}, models: [], stale: {} };
  let newer: string[];
  try {
    newer = (await read.weeks()).filter((w) => w > savedWeek);
  } catch (e) {
    return { ...result, stale: Object.fromEntries(slugs.map((slug) => [slug, kindOf(e)])) };
  }
  if (newer.length === 0) return result;
  await Promise.all(slugs.map(async (slug) => {
    const got = await Promise.allSettled(newer.map((week) => read.answers(slug, week)));
    result.weeks[slug] = got.flatMap((g) => (g.status === "fulfilled" ? [g.value] : []));
    if (got[0]!.status === "rejected") result.stale[slug] = kindOf(got[0]!.reason);
  }));
  // 이름을 못 읽으면 화면에 AI의 id가 나온다
  result.models = await read.models().catch(() => []);
  return result;
}
