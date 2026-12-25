import assert from "node:assert/strict";
import { test } from "node:test";
import { clipNear, farWall, focalLength, heading, project, rotation, sideWall, slope, toCamera, type Vec } from "../lib/lay.ts";
import { depthLine } from "../lib/words.ts";

const near = (got: number | null, want: number, what = "") => assert.ok(got !== null && Math.abs(got - want) < 1e-6, `${what} ${got} ≠ ${want}`);
const degrees = (radians: number) => (radians * 180) / Math.PI;
const eye = 1.5345;
/** 세워 든 휴대폰(beta 90)을, 눈높이와 거리가 만드는 직각삼각형의 각만큼 숙인다 */
const aimedAt = (metres: number) => 90 - degrees(Math.atan2(eye, metres));

/** 높이 held로 든 휴대폰으로 away만큼 떨어진 벽의 높이 z인 선을 겨눴을 때의 기울기. bias는 센서가 틀린 각도 */
const seen = (held: number, away: number, z: number, bias = 0, alpha = 0) => slope(rotation(alpha, 90 + degrees(Math.atan2(z - held, away)) + bias, 0));

test("휴대폰을 어느 높이로 들어도, 몸을 어느 쪽으로 돌려도 벽까지의 거리가 같다", () => {
  for (const held of [1.0, 1.25, 1.5]) for (const away of [2.0, 3.6, 5.2]) for (const alpha of [0, 90, 200]) {
    const wall = farWall(seen(held, away, 0, 0, alpha), seen(held, away, 2.3, 0, alpha), 2.3)!;
    near(wall.away, away, `${held}m 높이, ${away}m`);
    near(wall.held, held, `${away}m에서 든 높이`);
    near(sideWall(seen(held, 3, 2.3, 0, alpha + 90), wall.held, 2.3), 3, "옆 벽");
  }
});

test("센서가 2도 틀려도 거리는 5% 안쪽으로만 달라진다", () => {
  for (const bias of [-2, 2]) {
    const wall = farWall(seen(1.25, 3.6, 0, bias), seen(1.25, 3.6, 2.3, bias), 2.3)!;
    assert.ok(Math.abs(wall.away / 3.6 - 1) < 0.05, `맞은편 벽 ${wall.away}`);
    const side = sideWall(seen(1.25, 3, 2.3, bias), wall.held, 2.3)!;
    assert.ok(Math.abs(side / 3 - 1) < 0.05, `옆 벽 ${side}`);
  }
});

test("바닥 선과 천장 선이 뒤바뀌거나 사람이 들 수 없는 높이로 나오면 재지 않는다", () => {
  assert.equal(farWall(seen(1.25, 3.6, 2.3), seen(1.25, 3.6, 0), 2.3), null);
  assert.equal(farWall(-0.01, 0.6, 2.3), null);
  assert.equal(farWall(-0.05, 0.05, 2.3), null);
  assert.equal(sideWall(-0.2, 1.25, 2.3), null);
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
