/** 내 방에 깔아 보기의 계산. 땅은 x가 동쪽, y가 북쪽, z가 위이고 길이는 모두 m다. */
export type Vec = [number, number, number];
/** 휴대폰의 오른쪽, 위쪽, 뒤 카메라가 보는 쪽이 땅에서 가리키는 방향 */
export type Axes = { right: Vec; up: Vec; ahead: Vec };

/** 눈높이는 키의 0.93배쯤이다. */
export const eyeHeight = (tallCm: number) => (tallCm / 100) * 0.93;
/** 벽에 등을 대고 휴대폰을 눈앞에 들면 휴대폰은 벽에서 이만큼 앞에 있다. 더하지 않으면 방이 그만큼 얕게 재진다. */
export const BEHIND = 0.3;
/** 이보다 멀면 손이 조금만 떨려도 몇 m씩 바뀐다. */
const FAR = 15;
const NEAR = 0.05;

const RAD = Math.PI / 180;
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** deviceorientation의 각도(도)를 방향 셋으로 바꾼다. 도는 순서는 W3C가 정한 z, x, y다. */
export function rotation(alpha: number, beta: number, gamma: number): Axes {
  const [sa, sb, sg] = [Math.sin(alpha * RAD), Math.sin(beta * RAD), Math.sin(gamma * RAD)];
  const [ca, cb, cg] = [Math.cos(alpha * RAD), Math.cos(beta * RAD), Math.cos(gamma * RAD)];
  return {
    right: [ca * cg - sa * sb * sg, sa * cg + ca * sb * sg, -cb * sg],
    up: [-sa * cb, ca * cb, sb],
    ahead: [-ca * sg - sa * sb * cg, ca * sb * cg - sa * sg, -cb * cg],
  };
}

/** 지금 보는 쪽이 북쪽에서 오른쪽으로 돈 각도(라디안). 발밑을 볼 때는 휴대폰 위쪽이 향한 쪽으로 본다. */
export function heading({ up, ahead }: Axes): number {
  const [x, y] = Math.hypot(ahead[0], ahead[1]) > 0.35 ? ahead : up;
  return Math.atan2(x, y);
}

/** 휴대폰에서 화면 가운데가 닿는 바닥까지. 바닥에 닿지 않거나 너무 멀면 null이다. */
export function groundDistance({ ahead: [x, y, z] }: Axes, eye: number): number | null {
  if (z >= 0) return null;
  const metres = (eye * Math.hypot(x, y)) / -z;
  return metres > FAR ? null : metres;
}

/** front를 정면으로 둔 자리(오른쪽, 앞, 눈높이에서 위)를 카메라에서 본 자리(오른쪽, 위, 앞)로 바꾼다. */
export function toCamera({ right, up, ahead }: Axes, front: number, [x, y, z]: Vec): Vec {
  const s = Math.sin(front), c = Math.cos(front);
  const place: Vec = [x * c + y * s, y * c - x * s, z];
  return [dot(right, place), dot(up, place), dot(ahead, place)];
}

/** 카메라 뒤로 넘어간 부분을 잘라 낸다. 그대로 투영하면 화면이 뒤집힌다. */
export function clipNear(corners: Vec[]): Vec[] {
  return corners.flatMap((a, i) => {
    const b = corners[(i + 1) % corners.length]!;
    const seen = a[2] >= NEAR;
    if (seen === b[2] >= NEAR) return seen ? [a] : [];
    const t = (NEAR - a[2]) / (b[2] - a[2]);
    const cut: Vec = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR];
    return seen ? [a, cut] : [cut];
  });
}

/** 카메라에서 본 자리가 화면의 어느 점인지 */
export const project = ([x, y, z]: Vec, { w, h, focal }: { w: number; h: number; focal: number }): [number, number] => [w / 2 + (focal * x) / z, h / 2 - (focal * y) / z];

/** 카메라 화면의 긴 쪽이 long일 때의 초점 거리. */
// shortcut: 긴 쪽 화각을 어느 기기나 64도로 어림한다(조준점까지의 거리는 화각과 관계없다), 깔린 방이 실제 벽과 눈에 띄게 어긋나는 기기가 나오면 맞추는 손잡이를 넣는다
export const focalLength = (long: number) => long / 2 / Math.tan(32 * RAD);
