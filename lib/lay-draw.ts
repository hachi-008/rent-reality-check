import { fonts, INK, png, RED, TAPE } from "./card.ts";
import { type Axes, BEHIND, clipNear, project, toCamera, type Vec } from "./lay.ts";
import { SITE_NAME } from "./site-info.ts";
import { BED, DESK, fits, type Money } from "./size.ts";

/** 천장 높이(m) */
const HIGH = 2.3;
/** 줄자 폭의 반(m) */
const TAPE_HALF = 0.16;

/** 깔아 볼 방. 이름은 짧은 이름이다. */
export type Laid = { name: string; area: number };
/** 어디서 어느 쪽을 보는지. front는 방의 정면으로 잡은 쪽(라디안), w와 h는 화면 크기(px), eye는 눈높이(m), clear는 위쪽 단추가 가린 높이(px), aimed는 가운데에 조준점과 거리가 떠 있는지 */
export type View = { axes: Axes; front: number; w: number; h: number; focal: number; eye: number; clear: number; aimed: boolean };
/** 카메라 화면 위에는 바닥이 비치게 칠하고, 카메라가 없으면 천장까지 막힌 방을 그린다. */
export type Look = keyof typeof LOOKS;
const LOOKS = {
  live: { floor: "rgba(201, 29, 12, 0.62)", end: "rgba(201, 29, 12, 0.3)", sides: "rgba(201, 29, 12, 0.18)", ceiling: null, edge: "#fff" },
  drawn: { floor: RED, end: "#e6eaea", sides: "#d3dadb", ceiling: "#f6f8f8", edge: INK },
};

/** 벽에 등을 대고 선 눈높이에서 본 방. 자리는 (가운데에서 오른쪽, 등 뒤 벽에서 앞, 바닥에서 위)이고 단위는 m다. mark는 내 방 벽까지의 거리 */
export function paintRoom(g: CanvasRenderingContext2D, view: View, { name, area }: Laid, look: Look, mark: number | undefined, face: string) {
  const { floor, end, sides, ceiling, edge } = LOOKS[look];
  const side = Math.sqrt(area), half = side / 2;
  const seen = ([x, y, z]: Vec) => toCamera(view.axes, view.front, [x, y - BEHIND, z - view.eye]);
  function plane(corners: Vec[], fill: string | null, line?: string, width = 3) {
    const shown = clipNear(corners.map(seen)).map((p) => project(p, view));
    if (shown.length < 3) return;
    g.beginPath();
    for (const [x, y] of shown) g.lineTo(x, y);
    g.closePath();
    if (fill) {
      g.fillStyle = fill;
      g.fill();
    }
    if (line) {
      g.strokeStyle = line;
      g.lineWidth = width;
      g.stroke();
    }
  }
  const flat = (x0: number, y0: number, x1: number, y1: number, z = 0): Vec[] => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
  const wall = (x0: number, y0: number, x1: number, y1: number): Vec[] => [[x0, y0, 0], [x1, y1, 0], [x1, y1, HIGH], [x0, y0, HIGH]];
  /** tall은 글자의 실제 높이(m). 멀면 작아지되 16px보다 작아지지 않는다. lines만큼 아래로 내린다. over는 글자가 가리면 안 되는 자리라서, 위쪽 단추를 피해 내려와도 그 위에 남는다. 그럴 틈이 없으면 쓰지 않는다. */
  function write(text: string, at: Vec, tall: number, color: string, back?: string, lines = 0, over?: Vec) {
    const p = seen(at);
    const real = (view.focal * tall) / p[2];
    // 바탕 없는 글자는 억지로 키우면 그림의 선과 겹쳐서, 너무 작아지면 쓰지 않는다
    if (p[2] < 0.3 || (!back && real < 11)) return;
    const size = Math.max(16, Math.min(44, real));
    let [x, y] = project(p, view);
    const most = view.w * 0.92, below = view.clear + size * 0.68 + 10;
    y += lines * size;
    if (!back) {
      // 반쯤 가려지거나 조준점(위아래 34px, 그 밑에 거리)에 덮일 글자는 쓰지 않는다
      const top = y - size / 2, bottom = y + size / 2, middle = view.h / 2;
      if (top < view.clear || bottom > view.h) return;
      if (view.aimed && Math.abs(x - view.w / 2) < 60 && bottom > middle - 28 && top < middle + 72) return;
    }
    if (over && y < below) {
      if (project(seen(over), view)[1] < below + size * 0.7) return;
      y = below;
    }
    g.font = `${size}px ${face}`;
    if (back) {
      const width = Math.min(g.measureText(text).width, most) + size * 0.6;
      // 바탕이 있는 이름표는 화면 끝에서 잘리지 않게 안으로 당긴다
      if (x > 0 && x < view.w) x = Math.max(width / 2 + 8, Math.min(view.w - width / 2 - 8, x));
      g.fillStyle = back;
      g.fillRect(x - width / 2, y - size * 0.68, width, size * 1.36);
    }
    g.fillStyle = color;
    g.fillText(text, x, y, most);
  }
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineJoin = "round";

  if (ceiling) {
    plane(flat(-half, 0, half, side, HIGH), ceiling, edge);
    plane(wall(-half, 0, half, 0), end, edge);
  }
  plane(wall(-half, side, half, side), end, edge);
  for (const x of [-half, half]) plane(wall(x, 0, x, side), sides, edge);
  plane(flat(-half, 0, half, side), floor, edge, 4);
  if (fits(area)) {
    plane(flat(-half, side - BED.h, -half + BED.w, side), null, "#fff", 2);
    plane(flat(half - DESK.w, side - DESK.h, half, side), null, "#fff", 2);
    // 휴대폰 화면은 좁아서 침대가 다 안 들어온다. 글자는 줄자 쪽으로 당겨 둔다
    write("침대", [Math.min(-half + BED.w - 0.6, -0.7), side - BED.h / 2, 0], 0.17, "#fff");
    write("책상", [half - DESK.w / 2, side - DESK.h / 2, 0], 0.17, "#fff");
  }

  plane(flat(-TAPE_HALF, 0, TAPE_HALF, side), TAPE);
  for (let y = 0.5; y < side; y += 0.5) plane(flat(-TAPE_HALF, y - 0.012, y % 1 ? -TAPE_HALF / 2 : TAPE_HALF, y + 0.012), INK);
  for (let y = 1; y < side; y++) write(`${y}m`, [0, y, 0], 0.13, INK, undefined, 0.75);
  write(`${name} 방은 여기까지`, [0, side, 0.42], 0.22, "#fff", RED, 0, [0, side, 0]);
  if (mark !== undefined) {
    plane(flat(-3, mark - 0.03, 3, mark + 0.03), INK, "#fff", 2);
    // 깔린 방의 끝벽 글씨와 겹치지 않는 쪽에 적는다
    write("내 방 벽", [0.8, mark, 0], 0.17, "#fff", INK, mark > side ? 1 : -1);
  }
}

/** 카메라 화면을 w, h 칸에 꽉 채울 때의 배율. 영상 크기를 아직 모르면 세로 9:16으로 본다. */
export const cover = (w: number, h: number, { videoWidth, videoHeight }: HTMLVideoElement) => Math.max(w / (videoWidth || 9), h / (videoHeight || 16));

/** 지금 카메라 화면에 방을 깔아 한 장으로 만든다. 기기 안에서만 그린다. */
export async function drawLaid(video: HTMLVideoElement, view: View, room: Laid, mark: number | undefined, { deposit, rent }: Money): Promise<Blob> {
  const width = 1080, strip = 270, scale = width / view.w, top = Math.round(view.h * scale);
  const canvas = Object.assign(document.createElement("canvas"), { width, height: top + strip });
  const g = canvas.getContext("2d")!;
  const font = fonts();
  const k = cover(view.w, view.h, video), w = video.videoWidth * k, h = video.videoHeight * k;
  g.scale(scale, scale);
  g.drawImage(video, (view.w - w) / 2, (view.h - h) / 2, w, h);
  paintRoom(g, view, room, "live", mark, font.title);
  // 글꼴을 기다리는 동안 손이 움직여도 누른 순간의 화면이 남게, 띠는 맨 나중에 그린다
  await Promise.all([document.fonts.load(`66px ${font.title}`, "가"), document.fonts.load(`66px ${font.body}`, "㎡")]);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = TAPE;
  g.fillRect(0, top, width, strip);
  g.fillStyle = "#b98d00";
  g.fillRect(0, top + strip - 10, width, 10);
  g.fillStyle = INK;
  g.textAlign = "left";
  g.textBaseline = "alphabetic";
  // 제목 글꼴에 없는 ㎡는 뒤에 적은 본문 글꼴로 나온다
  for (const [text, y, size] of [[`${room.name} ${room.area}㎡ 방을 깔아 봤어요`, 88, 66], [`보증금 ${deposit}에 월세 ${rent}`, 158, 48], [`${SITE_NAME}  ${location.host}`, 220, 40]] as const) {
    g.font = `${size}px ${font.title}, ${font.body}`;
    g.fillText(text, 48, top + y, width - 96);
  }
  return png(canvas);
}
