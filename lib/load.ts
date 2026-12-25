import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { unstable_cache } from "next/cache";
import { completedWeeks, fetchModels, fetchResults, readNew, type NewWeeks } from "./genrank.ts";
import { Q_JACHI, Q_LOAN } from "./site-info.ts";
import type { Asked } from "./asked.ts";
import type { ContractBook, GenRankSnapshot } from "./types.ts";
import { build, type Site } from "./view.ts";

const HOUR = 3600;
const readJson = async <T>(...path: string[]) => JSON.parse(await readFile(join(process.cwd(), ...path), "utf8")) as T;
const key = () => process.env.GENRANK_API_KEY!;

// 캐시 안에서 던지면 Next가 앞서 읽은 값을 지킨다. 그래서 여기서는 실패를 잡지 않는다.
const read = {
  weeks: unstable_cache(() => completedWeeks(key()), ["genrank-weeks"], { revalidate: HOUR }),
  models: unstable_cache(() => fetchModels(key()), ["genrank-models"], { revalidate: 24 * HOUR }),
  /** 끝난 주의 답은 바뀌지 않으므로 한 번만 읽는다. */
  answers: unstable_cache(async (slug: string, week: string) => (await fetchResults(slug, week, key())).week, ["genrank-answers"], { revalidate: false }),
};

/** 못 읽었으면 10분 동안은 다시 부르지 않는다. 일요일 호출 한도가 하루 100번이다. */
let failed: { until: number; result: NewWeeks } | undefined;

async function newWeeks(savedWeek: string): Promise<NewWeeks> {
  if (!process.env.GENRANK_API_KEY) return { weeks: {}, models: [], stale: {} };
  if (failed && Date.now() < failed.until) return failed.result;
  const result = await readNew([Q_JACHI, Q_LOAN], savedWeek, read);
  failed = Object.keys(result.stale).length ? { until: Date.now() + 600_000, result } : undefined;
  return result;
}

const loadSaved = () => Promise.all([
  readJson<GenRankSnapshot>("data", "genrank.json"),
  readJson<ContractBook>("public", "rent", "seoul.json"),
]);
let askedFile: Promise<Asked[]> | undefined;
/** 방을 구할 때 묻는 질문 10가지를 센 것. 글 전체를 두지 않아서 새 주는 저장본을 올릴 때만 바뀐다. */
export const getAsked = () => (askedFile ??= readJson<Asked[]>("data", "asked.json"));

let savedFiles: ReturnType<typeof loadSaved> | undefined;
let built: { from: string; site: Site } | undefined;

/** 저장본은 배포 안에서 바뀌지 않으므로, 새로 읽은 답이 같으면 앞서 검산한 결과를 그대로 쓴다. */
export async function getSite(): Promise<Site> {
  const [saved, book] = await (savedFiles ??= loadSaved());
  const fresh = await newWeeks(saved.questions[Q_JACHI]!.weeks[0]!.week);
  const from = JSON.stringify([Object.entries(fresh.weeks).map(([slug, weeks]) => [slug, weeks.map((w) => w.week)]), fresh.models, fresh.stale]);
  if (built?.from !== from) built = { from, site: build(saved, book, fresh) };
  return built.site;
}
