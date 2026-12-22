import assert from "node:assert/strict";
import { afterEach, mock, test } from "node:test";
import { completedWeeks, fetchResults, readNew } from "../lib/genrank.ts";
import { refresh } from "../scripts/refresh-genrank.ts";

const KEY = "비밀열쇠";
const JACHI = "realestate-best-general";
let calls: string[] = [];
let measured: string[] = [];
afterEach(() => mock.restoreAll());

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

/** measured에 있는 주만 측정한 GenRank */
function serve(weeks: string[], runs: { week_start: string; status: string }[] = weeks.map((w) => ({ week_start: w, status: "completed" }))) {
  calls = [];
  measured = weeks;
  mock.method(globalThis, "fetch", async (url: URL) => {
    calls.push(url.pathname.replace("/api/v2", "") + (url.searchParams.get("week") ?? ""));
    if (url.pathname.endsWith("/runs")) return json({ runs });
    if (url.pathname.endsWith("/models")) return json({ models: [{ model_id: "a/now", name: "지금 AI" }, { model_id: "a/unseen", name: "답 없음" }], retired: [{ model_id: "a/old", name: "옛 AI" }] });
    const week = url.searchParams.get("week")!;
    if (!measured.includes(week)) return json({ error: "", code: "WEEK_NOT_MEASURED" }, 404);
    return json({
      question: { text: "질문" }, week_start: week, methodology_version: "7.2",
      responses: [
        { model_id: "a/now", measured_at: null, status: "ok", response_text: "답", entities: [{ id: "1", slug: "신림", name: "신림", rank: 1 }, { id: "2", slug: null, name: "이름표 없음" }], citations: [{ url: "https://a.kr/1", domain: "a.kr" }, { url: "https://a.kr/2", domain: "a.kr" }, { domain: null }] },
        { model_id: "a/old", measured_at: `${week}T00:00:00Z`, status: "ok", response_text: "옛 답", entities: [], citations: [] },
        { model_id: "a/now", measured_at: null, status: "error", response_text: null, entities: [], citations: [] },
      ],
    });
  });
}
const respond = (answer: () => Promise<Response>) => mock.method(globalThis, "fetch", answer);
const kindOf = (kind: string) => (e: unknown) => {
  assert.equal((e as { kind: string }).kind, kind);
  assert.ok(!JSON.stringify(e).includes(KEY));
  return true;
};

test("질문 한 주의 답에서 쓰는 것만 남긴다", async () => {
  serve(["2026-12-20"]);
  assert.deepEqual((await fetchResults(JACHI, "2026-12-20", KEY)).week, {
    week: "2026-12-20",
    answers: [
      { modelId: "a/now", text: "답", entities: [{ slug: "신림", name: "신림" }], domains: ["a.kr"] },
      { modelId: "a/old", text: "옛 답", entities: [], domains: [] },
    ],
  });
});

test("답이 하나도 없는 주는 읽지 못한 것으로 본다", async () => {
  respond(async () => json({ question: { text: "질문" }, week_start: "2026-12-27", responses: [{ model_id: "a/now", status: "error" }] }));
  await assert.rejects(fetchResults(JACHI, "2026-12-27", KEY), kindOf("error"));
});

const newer = (fail: (slug: string, week: string) => boolean = () => false) => ({
  weeks: async () => ["2027-01-03", "2026-12-27", "2026-12-20"],
  models: async () => [{ id: "a/now", name: "지금 AI", retired: false }],
  answers: async (slug: string, week: string) => {
    if (fail(slug, week)) throw { kind: "slow", detail: "" };
    return { week, answers: [] };
  },
});
const weeksIn = (r: Awaited<ReturnType<typeof readNew>>) => Object.fromEntries(Object.entries(r.weeks).map(([slug, weeks]) => [slug, weeks.map((w) => w.week)]));

test("저장한 뒤 끝난 주를 빠짐없이 읽는다", async () => {
  const got = await readNew(["a", "b"], "2026-12-20", newer());
  assert.deepEqual(weeksIn(got), { a: ["2027-01-03", "2026-12-27"], b: ["2027-01-03", "2026-12-27"] });
  assert.deepEqual([got.stale, got.models.length], [{}, 1]);
});

test("한 질문을 못 읽어도 다른 질문과 읽은 주는 살린다", async () => {
  const got = await readNew(["a", "b"], "2026-12-20", newer((slug, week) => slug === "b" && week === "2027-01-03"));
  assert.deepEqual(weeksIn(got), { a: ["2027-01-03", "2026-12-27"], b: ["2026-12-27"] });
  assert.deepEqual(got.stale, { b: "slow" });
});

test("주 목록을 못 읽으면 저장본을 쓰고 까닭을 남기며, 새 주가 없으면 더 부르지 않는다", async () => {
  const failing = { ...newer(), weeks: async () => { throw { kind: "limit", detail: "" }; } };
  assert.deepEqual(await readNew(["a", "b"], "2026-12-20", failing), { weeks: {}, models: [], stale: { a: "limit", b: "limit" } });
  const never = async () => assert.fail("부르면 안 됨");
  assert.deepEqual(await readNew(["a"], "2027-01-03", { ...newer(), models: never, answers: never }), { weeks: {}, models: [], stale: {} });
});

test("아직 도는 중인 주는 최신 주로 보지 않는다", async () => {
  serve([], [{ week_start: "2026-12-27", status: "running" }, { week_start: "2026-12-13", status: "completed" }, { week_start: "2026-12-20", status: "completed" }]);
  assert.deepEqual(await completedWeeks(KEY), ["2026-12-20", "2026-12-13"]);
});

test("실패한 까닭을 알려 준다", async () => {
  respond(async () => json({ code: "RATE_LIMITED" }, 429));
  await assert.rejects(completedWeeks(KEY), kindOf("limit"));
  respond(async () => { throw new DOMException("", "TimeoutError"); });
  await assert.rejects(completedWeeks(KEY), kindOf("slow"));
  respond(async () => { throw new TypeError("fetch failed"); });
  await assert.rejects(completedWeeks(KEY), kindOf("error"));
  respond(async () => new Response("<html>점검 중</html>", { status: 503 }));
  await assert.rejects(completedWeeks(KEY), kindOf("error"));
  respond(async () => json({ runs: "없음" }));
  await assert.rejects(completedWeeks(KEY), kindOf("error"));
});

test("처음에는 다 읽고, 새 주가 없으면 한 번만 부르고, 새 주가 생기면 그 주만 읽는다", async () => {
  serve(["2026-12-20", "2026-12-13"], ["2026-12-20", "2026-12-13", "2026-12-06"].map((w) => ({ week_start: w, status: "completed" })));
  const first = await refresh(null, KEY);
  assert.deepEqual(first?.questions[JACHI]?.weeks.map((w) => w.week), ["2026-12-20", "2026-12-13"]);
  assert.deepEqual(first?.models, [{ id: "a/now", name: "지금 AI", retired: false }, { id: "a/old", name: "옛 AI", retired: true }]);

  calls = [];
  assert.equal(await refresh(first, KEY), null);
  assert.deepEqual(calls, ["/runs"]);

  serve(["2026-12-27", "2026-12-20", "2026-12-13"]);
  const second = await refresh(first, KEY);
  assert.deepEqual(second?.questions[JACHI]?.weeks.map((w) => w.week), ["2026-12-27", "2026-12-20", "2026-12-13"]);
  assert.deepEqual(calls.filter((c) => c.includes("/results")), [`/questions/${JACHI}/results2026-12-27`, "/questions/financial-loans-transactional-general-2/results2026-12-27"]);
});

test("새 주의 답을 못 읽으면 실패한다", async () => {
  serve(["2026-12-13"], ["2026-12-20", "2026-12-13"].map((w) => ({ week_start: w, status: "completed" })));
  await assert.rejects(refresh(null, KEY), kindOf("error"));
});
