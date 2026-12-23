import { createReadStream } from "node:fs";
import { mkdir, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { gzipSync } from "node:zlib";
import { AREA_MAX, fromApi, fromCsv, pack, readLease, type RawLease } from "../lib/contracts.ts";
import type { ContractBook, DongKey, PackedContract } from "../lib/types.ts";

const DAY = 86_400_000;
const PAGE = 1000;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const digits = (day: string) => day.replaceAll("-", "");

/** 계약 뒤 30일까지 신고할 수 있어 한 달 전까지만 믿는다. 그날을 끝으로 하는 석 달. */
function lastThreeMonths(): { from: string; to: string } {
  const to = new Date(Date.now() + 9 * 3_600_000 - 30 * DAY);
  const from = new Date(to.getTime() + DAY);
  const day = from.getUTCDate();
  from.setUTCMonth(from.getUTCMonth() - 3);
  // 2월 31일처럼 없는 날은 다음 달로 넘어간다. 그달 말일 다음 날인 1일로 맞춘다
  if (from.getUTCDate() !== day) from.setUTCDate(1);
  return { from: iso(from), to: iso(to) };
}

// shortcut: 접수년도별 파일이라 이듬해 접수된 연말 계약이 빠짐, 인증키가 있으면 --csv 없이 API로 받는다
async function* csvRows(path: string): AsyncGenerator<RawLease | null> {
  const decoder = new TextDecoder("euc-kr");
  let rest = "";
  let header = true;
  for await (const chunk of createReadStream(path, { highWaterMark: 1 << 20 })) {
    const lines = (rest + decoder.decode(chunk, { stream: true })).split("\n");
    rest = lines.pop()!;
    if (header) lines.shift();
    header = false;
    for (const line of lines) yield fromCsv(line);
  }
  if (rest.trim()) yield fromCsv(rest);
}

type Page = { total: number; rows: Record<string, unknown>[] };

async function fetchPage(key: string, year: number, page: number): Promise<Page> {
  const start = (page - 1) * PAGE + 1;
  const where = `${year}년 접수 ${page}쪽`;
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(`http://openapi.seoul.go.kr:8088/${key}/json/tbLnOpendataRentV/${start}/${start + PAGE - 1}/${year}`, { signal: AbortSignal.timeout(30_000) });
      const body = await res.json();
      if (body.RESULT?.CODE === "INFO-200") return { total: 0, rows: [] };
      const data = body.tbLnOpendataRentV;
      if (data?.RESULT?.CODE !== "INFO-000") throw new Error(data?.RESULT?.CODE ?? body.RESULT?.CODE ?? `HTTP ${res.status}`);
      const total = Number(data.list_total_count);
      if (data.row.length !== Math.min(PAGE, total - start + 1)) throw new Error(`행이 ${data.row.length}개뿐`);
      return { total, rows: data.row };
    } catch (e) {
      // 주소에 인증키가 들어 있어 원래 오류를 그대로 내보내지 않는다
      if (attempt === 4) throw new Error(`${where}을 읽지 못함: ${(e as Error).name} ${(e as Error).message.replaceAll(key, "***")}`);
      await new Promise((r) => setTimeout(r, attempt * 1000));
    }
  }
}

/** 접수년도마다 새 계약부터 읽다가 from보다 오래된 계약이 나오면 멈춘다. */
async function* apiRows(key: string, from: string): AsyncGenerator<RawLease> {
  // 해를 넘긴 계약이 앞 해 접수로 들어 있는 경우가 있어 한 해 앞부터 본다
  for (let year = Number(from.slice(0, 4)) - 1; year <= new Date().getFullYear(); year++) {
    let pages = [await fetchPage(key, year, 1)];
    const { total } = pages[0]!;
    const lastPage = Math.ceil(total / PAGE);
    let day = "99999999";
    for (let next = 2; ; next += 4) {
      for (const got of pages) {
        if (got.total !== total) throw new Error(`${year}년 자료가 읽는 사이에 바뀜. 다시 실행`);
        for (const row of got.rows) {
          const raw = fromApi(row);
          if (/^\d{8}$/.test(raw.day)) {
            if (raw.day > day) throw new Error(`${year}년 자료가 계약일 순서가 아님`);
            day = raw.day;
          }
          yield raw;
        }
      }
      if (day < from || next > lastPage) break;
      pages = await Promise.all([0, 1, 2, 3].map((i) => next + i).filter((p) => p <= lastPage).map((p) => fetchPage(key, year, p)));
    }
  }
}

const { values: args } = parseArgs({ options: { csv: { type: "string" }, from: { type: "string" }, to: { type: "string" }, out: { type: "string" } } });
const range = { ...lastThreeMonths(), ...(args.from && { from: args.from }), ...(args.to && { to: args.to }) };
const [from, to] = [digits(range.from), digits(range.to)];
const out = args.out ?? fileURLToPath(new URL("../public/rent/seoul.json", import.meta.url));
const key = process.env.SEOUL_OPENAPI_KEY;
if (!args.csv && !key) throw new Error("SEOUL_OPENAPI_KEY가 없음. 파일로 만들려면 --csv <경로> --from --to");

const dongs = new Map<DongKey, PackedContract[]>();
let [read, kept, dirty] = [0, 0, 0];
for await (const raw of args.csv ? csvRows(args.csv) : apiRows(key!, from)) {
  read += 1;
  const lease = raw ? readLease(raw, from, to) : "dirty";
  if (lease === "out") continue;
  if (lease === "dirty") {
    dirty += 1;
    continue;
  }
  kept += 1;
  if (!dongs.has(lease.dong)) dongs.set(lease.dong, []);
  dongs.get(lease.dong)!.push(pack(lease.contract));
}
if (kept === 0) throw new Error("조건에 맞는 계약이 하나도 없음. 파일을 쓰지 않음");

const book: ContractBook = { ...range, fetchedAt: new Date().toISOString(), areaMax: AREA_MAX, dongs: Object.fromEntries([...dongs].sort(([a], [b]) => a.localeCompare(b, "ko"))) };
const json = JSON.stringify(book);
await mkdir(dirname(out), { recursive: true });
await writeFile(`${out}.tmp`, json);
await rename(`${out}.tmp`, out);
console.log(`${range.from}~${range.to} ${read}행을 읽어 ${kept}건을 담음, 깨진 행 ${dirty}개 버림, 법정동 ${dongs.size}곳`);
console.log(`${out} ${(Buffer.byteLength(json) / 1024).toFixed(0)} KB, gzip ${(gzipSync(json).length / 1024).toFixed(0)} KB`);
