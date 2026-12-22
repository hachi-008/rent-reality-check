import assert from "node:assert/strict";
import { test } from "node:test";
import { resolvePlace } from "../lib/places.ts";

const dongs = (name: string) => {
  const place = resolvePlace(name);
  return place.scope === "dongs" ? place.dongs.map((d) => d.split(" ")[1]) : place.scope;
};

test("같은 곳을 부르는 여러 이름이 같은 법정동으로 간다", () => {
  for (const name of ["신림", "신림동", "관악구 신림동", "서울 관악구 신림동", "신림역"])
    assert.deepEqual(resolvePlace(name), { scope: "dongs", gu: "관악구", dongs: ["관악구 신림동"] }, name);
});

test("역, 생활권, 행정동 이름", () => {
  assert.deepEqual(dongs("서울대입구"), ["봉천동"]);
  assert.deepEqual(dongs("낙성대역 일대"), ["봉천동"]);
  assert.deepEqual(dongs("홍대"), ["서교동", "동교동", "창전동", "상수동"]);
  assert.deepEqual(dongs("까치산"), ["화곡동"]);
  assert.deepEqual(dongs("월곡동"), ["하월곡동", "상월곡동"]);
  assert.deepEqual(dongs("역삼1동"), ["역삼동"]);
  assert.deepEqual(dongs("구로디지털단지"), ["구로동"]);
  assert.deepEqual(dongs("성수동"), ["성수동1가", "성수동2가"]);
  assert.deepEqual(dongs("동작구 상도동"), ["상도동", "상도1동"]);
});

test("구와 함께 여러 동을 부른 이름", () => {
  assert.deepEqual(dongs("관악구(신림/봉천)"), ["신림동", "봉천동"]);
  assert.deepEqual(dongs("노원 공릉"), ["공릉동"]);
  assert.deepEqual(dongs("구산 (은평구)"), ["구산동"]);
});

test("구, 서울, 서울 밖", () => {
  assert.deepEqual(resolvePlace("노원"), { scope: "gu", gu: "노원구" });
  assert.deepEqual(resolvePlace("중구 (서울)"), { scope: "gu", gu: "중구" });
  assert.deepEqual(resolvePlace("서울"), { scope: "seoul" });
  for (const name of ["창원", "부산 사상구", "성남시 수정구"]) assert.deepEqual(resolvePlace(name), { scope: "outside" }, name);
});

test("여러 구에 있는 이름은 구를 붙여야 안다", () => {
  assert.equal(dongs("신사동"), "unknown");
  assert.deepEqual(resolvePlace("은평구 신사동"), { scope: "dongs", gu: "은평구", dongs: ["은평구 신사동"] });
  assert.deepEqual(resolvePlace("신정동"), { scope: "dongs", gu: "양천구", dongs: ["양천구 신정동"] });
  assert.deepEqual(resolvePlace("마포구 신정동"), { scope: "dongs", gu: "마포구", dongs: ["마포구 신정동"] });
});

test("동네가 아니거나 뜻이 갈리면 모른다고 한다", () => {
  for (const name of ["직방", "불광천", "네이버 부동산", "신대방삼거리", "양평", "가산·화곡동", "강남·역삼 일대", "성동구 답십리동", "성북구 대학가 주변", ""])
    assert.equal(dongs(name), "unknown", name);
});
