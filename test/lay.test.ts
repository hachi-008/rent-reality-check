import assert from "node:assert/strict";
import { test } from "node:test";
import { clipNear, eyeHeight, focalLength, groundDistance, heading, project, rotation, toCamera, type Vec } from "../lib/lay.ts";
import { depthLine } from "../lib/words.ts";

const near = (got: number | null, want: number, what = "") => assert.ok(got !== null && Math.abs(got - want) < 1e-6, `${what} ${got} ≠ ${want}`);
const degrees = (radians: number) => (radians * 180) / Math.PI;
const eye = 1.5345;
/** 세워 든 휴대폰(beta 90)을, 눈높이와 거리가 만드는 직각삼각형의 각만큼 숙인다 */
const aimedAt = (metres: number) => 90 - degrees(Math.atan2(eye, metres));

test("키 165cm의 눈높이에서 겨눈 바닥까지의 거리가 나오고, 몸을 어느 쪽으로 돌려도 같다", () => {
  near(eyeHeight(165), eye);
  for (const metres of [2.0, 3.6, 4.36, 5.2]) {
    for (const alpha of [0, 37, 90, 200, 359]) near(groundDistance(rotation(alpha, aimedAt(metres), 0), eye), metres, `${metres}m, ${alpha}도`);
  }
});

test("휴대폰을 눕혀 들어도 카메라가 보는 바닥까지 잰다", () => {
  // 화면을 하늘로 눕힌 채 왼쪽 모서리로 50도 세우면, 카메라는 발밑에서 50도 벗어난 오른쪽을 본다
  const axes = rotation(0, 0, -50);
  near(groundDistance(axes, eye), eye * Math.tan((50 * Math.PI) / 180));
  near(degrees(heading(axes)), 90);
});

test("위나 수평을 보거나 15m보다 멀면 거리가 없다", () => {
  for (const beta of [90, 120, 180]) assert.equal(groundDistance(rotation(40, beta, 0), eye), null, `${beta}도`);
  near(groundDistance(rotation(0, aimedAt(14.9), 0), eye), 14.9);
  assert.equal(groundDistance(rotation(0, aimedAt(15.1), 0), eye), null);
});

test("정면은 카메라가 보는 쪽이고, 발밑을 볼 때는 휴대폰 위쪽이 향한 쪽이다", () => {
  // alpha는 왼쪽으로 돈 각도라서 북쪽에서 왼쪽으로 90도 돌면 서쪽이다
  near(degrees(heading(rotation(90, 70, 0))), -90);
  near(degrees(heading(rotation(-30, 70, 0))), 30);
  near(degrees(heading(rotation(-30, 5, 0))), 30);
});

test("겨눈 바닥은 화면 가운데에, 그 오른쪽과 먼 곳은 화면의 오른쪽과 위쪽에 온다", () => {
  const screen = { w: 390, h: 844, focal: 600 };
  for (const alpha of [0, 125, 300]) {
    const axes = rotation(alpha, aimedAt(3.6), 0);
    const at = (x: number, y: number) => project(toCamera(axes, heading(axes), [x, y, -eye]), screen);
    const [x, y] = at(0, 3.6);
    near(x, 195);
    near(y, 422);
    assert.ok(at(0.5, 3.6)[0] > 195 && at(-0.5, 3.6)[0] < 195, "좌우가 뒤집혔다");
    assert.ok(at(0, 5)[1] < 422 && at(0, 2)[1] > 422, "멀고 가까움이 뒤집혔다");
    // 0.5m 옆은 눈에서 그 바닥까지의 빗변만큼 떨어져 있다
    near(at(0.5, 3.6)[0] - 195, (600 * 0.5) / Math.hypot(3.6, eye));
  }
});

test("화면 긴 쪽의 끝은 가운데에서 32도 벗어난 곳이다", () => {
  const edge: Vec = [0, Math.sin((32 * Math.PI) / 180), Math.cos((32 * Math.PI) / 180)];
  near(project(edge, { w: 390, h: 800, focal: focalLength(800) })[1], 0);
});

test("카메라 뒤로 넘어간 바닥은 잘라 내고 앞쪽은 그대로 둔다", () => {
  const ahead: Vec[] = [[-1, -1, 1], [1, -1, 1], [1, -1, 3], [-1, -1, 3]];
  assert.deepEqual(clipNear(ahead), ahead);
  assert.deepEqual(clipNear(ahead.map(([x, y, z]): Vec => [x, y, -z])), []);
  const cut = clipNear([[-1, -1, -1], [1, -1, -1], [1, -1, 3], [-1, -1, 3]]);
  assert.equal(cut.length, 4);
  for (const [x, y, z] of cut) assert.ok(z > 0 && Math.abs(x) === 1 && y === -1, `${x}, ${y}, ${z}`);
  assert.equal(Math.max(...cut.map((p) => p[2])), 3);
});

test("한 변의 차이는 0.1m까지 말하고, 0.15m보다 덜 다르면 비슷하다고 한다", () => {
  assert.equal(depthLine("봉천동", 4.36, "내 방", 3.6), "봉천동 방은 내 방보다 한 변이 0.8m 길어요");
  assert.equal(depthLine("봉천동", 4.36, "면목동 방", 5.2), "봉천동 방은 면목동 방보다 한 변이 0.8m 짧아요");
  for (const mine of [4.3, 4.5]) assert.equal(depthLine("봉천동", 4.36, "내 방", mine), "봉천동 방은 내 방이랑 한 변이 비슷해요");
});
