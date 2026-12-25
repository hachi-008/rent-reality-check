import { existsSync } from "node:fs";
import { readFile, rename, writeFile } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { ASKED, countWeek, type Asked } from "../lib/asked.ts";
import { completedWeeks, fetchResults, type GenRankError } from "../lib/genrank.ts";

const WEEKS = 9;
/** 일요일 한도가 1분에 10번이다 */
const PAUSE = 6500;

/** 저장하지 않은 주의 답만 읽어 센다. 글 전체는 남기지 않아서, 세는 규칙을 바꾸면 data/asked.json을 지우고 모두 다시 받는다. */
export async function refreshAsked(saved: Asked[], key: string, pause = PAUSE): Promise<Asked[] | null> {
  const recent = (await completedWeeks(key)).slice(0, WEEKS);
  const all: Asked[] = [];
  let added = 0;
  for (const slug of ASKED) {
    const old = saved.find((q) => q.slug === slug);
    const weeks = [...(old?.weeks ?? [])];
    let text = old?.text ?? "";
    for (const week of recent.filter((w) => !weeks.some((have) => have.week === w))) {
      await wait(pause);
      try {
        const got = await fetchResults(slug, week, key);
        weeks.push(countWeek(got.week));
        text = got.text;
        added++;
      } catch (e) {
        // 측정을 시작하기 전 주는 원래 없다. 새 주가 없는 것은 실패다
        if (week === recent[0] || !(e as GenRankError).detail?.includes("WEEK_NOT_MEASURED")) throw e;
      }
    }
    all.push({ slug, text, weeks: weeks.sort((a, b) => b.week.localeCompare(a.week)) });
  }
  return added > 0 ? all : null;
}

if (import.meta.main) {
  const key = process.env.GENRANK_API_KEY;
  if (!key) throw new Error("GENRANK_API_KEY가 없음. node --env-file=<경로> scripts/refresh-asked.ts");
  const file = fileURLToPath(new URL("../data/asked.json", import.meta.url));
  const next = await refreshAsked(existsSync(file) ? (JSON.parse(await readFile(file, "utf8")) as Asked[]) : [], key).catch((e: GenRankError) => {
    throw new Error(`GenRank를 읽지 못해 파일을 그대로 둠: ${e.kind} ${e.detail}`);
  });
  if (!next) console.log("새 주 없음");
  else {
    await writeFile(`${file}.tmp`, `${JSON.stringify(next, null, 1)}\n`);
    await rename(`${file}.tmp`, file);
    for (const q of next) console.log(`${q.text}: ${q.weeks.map((w) => `${w.week}(${w.answers})`).join(" ")}`);
  }
}
