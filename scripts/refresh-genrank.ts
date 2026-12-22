import { existsSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { completedWeeks, fetchModels, fetchResults, type GenRankError } from "../lib/genrank.ts";
import type { GenRankSnapshot } from "../lib/types.ts";

const SLUGS = ["realestate-best-general", "financial-loans-transactional-general-2"];
const WEEKS = 9;

/** 저장한 주보다 새로 끝난 주가 없으면 null. 그때는 /runs 한 번만 부른다. */
export async function refresh(saved: GenRankSnapshot | null, key: string): Promise<GenRankSnapshot | null> {
  const recent = (await completedWeeks(key)).slice(0, WEEKS);
  if (saved && SLUGS.every((slug) => (saved.questions[slug]?.weeks[0]?.week ?? "") >= recent[0]!)) return null;

  const questions: GenRankSnapshot["questions"] = {};
  for (const slug of SLUGS) {
    const old = saved?.questions[slug];
    const weeks = [...(old?.weeks ?? [])];
    let text = old?.text ?? "";
    for (const week of recent.filter((w) => !weeks.some((have) => have.week === w))) {
      try {
        const got = await fetchResults(slug, week, key);
        weeks.push(got.week);
        text = got.text;
      } catch (e) {
        // 측정을 시작하기 전 주는 원래 없다. 새 주가 없는 것은 실패다
        if (week === recent[0] || !(e as GenRankError).detail?.includes("WEEK_NOT_MEASURED")) throw e;
      }
    }
    questions[slug] = { slug, text, weeks: weeks.sort((a, b) => b.week.localeCompare(a.week)) };
  }

  const answered = new Set(Object.values(questions).flatMap((q) => q.weeks.flatMap((w) => w.answers.map((a) => a.modelId))));
  const models = (await fetchModels(key)).filter((m) => answered.has(m.id));
  return { fetchedAt: new Date().toISOString(), models, questions };
}

if (import.meta.main) {
  const key = process.env.GENRANK_API_KEY;
  if (!key) throw new Error("GENRANK_API_KEY가 없음. node --env-file=<경로> scripts/refresh-genrank.ts");
  const file = fileURLToPath(new URL("../data/genrank.json", import.meta.url));
  const saved = existsSync(file) ? (JSON.parse(await readFile(file, "utf8")) as GenRankSnapshot) : null;
  const next = await refresh(saved, key).catch((e: GenRankError) => {
    throw new Error(`GenRank를 읽지 못해 파일을 그대로 둠: ${e.kind} ${e.detail}`);
  });
  if (!next) console.log(`새 주 없음. 저장된 최신 주 ${saved!.questions[SLUGS[0]!]!.weeks[0]!.week}`);
  else {
    await mkdir(fileURLToPath(new URL("../data", import.meta.url)), { recursive: true });
    await writeFile(`${file}.tmp`, `${JSON.stringify(next, null, 1)}\n`);
    await rename(`${file}.tmp`, file);
    for (const q of Object.values(next.questions)) console.log(`${q.text}: ${q.weeks.map((w) => `${w.week}(${w.answers.length})`).join(" ")}`);
  }
}
