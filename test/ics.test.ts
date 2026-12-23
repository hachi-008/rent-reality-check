import assert from "node:assert/strict";
import { test } from "node:test";
import { allDayEvent } from "../lib/ics.ts";

const event = (more: Partial<Parameters<typeof allDayEvent>[0]> = {}) =>
  allDayEvent({ id: "a", day: "2026-12-31", title: "봉천동 방 보기", description: "보증금 1,000만 원; 월세 55만 원\n- 역\\출구\r\nhttps://a.kr/", ...more }, new Date("2026-12-22T05:06:07.890Z"));
const unfold = (ics: string) => ics.replaceAll("\r\n ", "").split("\r\n");

test("해를 넘기는 하루 종일 일정이 된다", () => {
  const lines = unfold(event());
  assert.deepEqual([lines[0], lines.at(-2), lines.at(-1)], ["BEGIN:VCALENDAR", "END:VCALENDAR", ""]);
  for (const line of ["UID:a@rent-reality-check", "DTSTAMP:20261222T050607Z", "DTSTART;VALUE=DATE:20261231", "DTEND;VALUE=DATE:20270101", "SUMMARY:봉천동 방 보기"]) assert.ok(lines.includes(line), line);
});

test("쉼표, 쌍반점, 역빗금, 줄바꿈을 달력 파일의 꼴로 바꾼다", () => {
  assert.ok(unfold(event()).includes(String.raw`DESCRIPTION:보증금 1\,000만 원\; 월세 55만 원\n- 역\\출구\nhttps://a.kr/`));
});

test("모든 줄은 CRLF로 끝나고 75바이트를 넘지 않으며, 이으면 원래 글이 된다", () => {
  const long = "관리비가 얼마이고 무엇이 들어 있는지 물어보세요. ".repeat(12).trim();
  const ics = event({ description: long });
  assert.equal(ics.replaceAll("\r\n", "").match(/[\r\n]/), null);
  for (const line of ics.split("\r\n")) assert.ok(Buffer.byteLength(line) <= 75, line);
  assert.ok(unfold(ics).includes(`DESCRIPTION:${long}`));
});
