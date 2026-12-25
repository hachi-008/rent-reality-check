import { BED, DESK, fits, type SizeRow } from "./size.ts";
import type { House } from "./types.ts";
import { HOUSE_NAMES, josa, pyeong } from "./words.ts";

export const INK = "#17191a", RED = "#c91d0c", TAPE = "#ffc914";
export const CARD = { width: 1080, height: 1350 };

type Card = { house: House; deposit: number; rent: number; here: SizeRow; there: SizeRow; from: string; font: { title: string; body: string } };

/** 캔버스에는 CSS 변수를 바로 쓸 수 없어 글꼴 이름을 꺼내 쓴다. */
export function fonts() {
  const css = getComputedStyle(document.body);
  return { title: css.getPropertyValue("--font-title"), body: css.getPropertyValue("--font-body") };
}
export const png = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error("그림을 만들지 못했어요"))), "image/png"));

/** 친구에게 보낼 그림. 넣은 숫자가 밖으로 나가지 않게 브라우저 안에서 그린다. */
export async function drawCard({ house, deposit, rent, here, there, from, font }: Card): Promise<Blob> {
  await Promise.all([document.fonts.load(`80px ${font.title}`, "가"), document.fonts.load(`500 66px ${font.body}`, "㎡서울")]);
  const canvas = Object.assign(document.createElement("canvas"), CARD);
  const g = canvas.getContext("2d")!;
  const text = (t: string, x: number, y: number, size: number, color = INK, face = font.title) => {
    g.fillStyle = color;
    g.font = `${size}px ${face}`;
    g.fillText(t, x, y);
    return x + g.measureText(t).width;
  };
  /** 이름이 긴 동네는 폭에 맞게 줄인다 */
  const shrink = (t: string, size: number, max: number) => {
    g.font = `${size}px ${font.title}`;
    return Math.min(size, (size * max) / g.measureText(t).width);
  };
  const rooms = [{ row: here, fill: RED, on: "#fff" }, { row: there, fill: "#fff", on: INK }];

  g.fillStyle = "#e6eaea";
  g.fillRect(0, 0, CARD.width, CARD.height);
  text(HOUSE_NAMES[house].replace(/\(.*/, ""), text(`${deposit}에 ${rent}이면`, 60, 130, 92) + 28, 130, 44, INK, font.body);
  rooms.forEach(({ row, fill }, i) => {
    const color = fill === RED ? RED : INK;
    const line = `${josa(row.name, "은", "는")} ${row.room!.area}`;
    const y = 236 + i * 106;
    const size = shrink(line, 92, 880);
    text("㎡", text(line, 60, y, size, color) + 4, y, size * 0.72, color, font.body);
  });

  const floor = 1112;
  const metre = 722 / Math.sqrt(Math.max(here.room!.area, there.room!.area));
  const side = (row: SizeRow) => Math.sqrt(row.room!.area) * metre;
  const [big, small] = rooms.toSorted((a, b) => b.row.room!.area - a.row.room!.area) as [typeof rooms[0], typeof rooms[0]];
  for (const { row, fill } of [big, small]) {
    g.fillStyle = fill;
    g.fillRect(60, floor - side(row), side(row), side(row));
    if (fill === RED) continue;
    g.lineWidth = 7;
    g.strokeStyle = INK;
    g.strokeRect(63.5, floor - side(row) + 3.5, side(row) - 7, side(row));
  }
  const outer = `${big.row.name} ${pyeong(big.row.room!.area)}`;
  if (side(big.row) - side(small.row) > 70) text(outer, 88, floor - side(big.row) + 62, shrink(outer, 50, side(big.row) - 56), big.on);
  if (fits(small.row.room!.area)) {
    const top = floor - side(small.row), right = 60 + side(small.row);
    g.lineWidth = 4;
    g.strokeStyle = small.on;
    for (const [name, x, { w, h }] of [["침대", 60, BED], ["책상", right - DESK.w * metre, DESK]] as const) {
      g.strokeRect(x, top, w * metre, h * metre);
      text(name, x + (w * metre) / 2 - 34, top + (h * metre) / 2 + 13, 38, small.on);
    }
  }
  text(small.row.name, 92, floor - 190, shrink(small.row.name, 64, side(small.row) - 64), small.on);
  text(pyeong(small.row.room!.area), 92, floor - 60, 130, small.on);

  const end = 60 + side(big.row);
  g.fillStyle = TAPE;
  g.fillRect(60, floor, end - 60, 104);
  g.fillStyle = "#b98d00";
  g.fillRect(60, floor + 104, end - 60, 10);
  g.fillStyle = INK;
  for (let i = 0; 60 + (i * metre) / 10 < end; i++) g.fillRect(58 + (i * metre) / 10, floor, i % 5 ? 2 : 5, i % 10 ? (i % 5 ? 16 : 30) : 44);
  for (let i = 0; 60 + i * metre < end - 60; i++) text(i ? `${i}m` : "0", 60 + i * metre - (i ? 26 : -8), floor + 92, 42);
  g.fillRect(end - 6, floor - 6, 56, 126);
  text(from, 60, 1272, 30, "#474e50", font.body);
  text(location.host, 60, 1312, 30, INK, font.body);
  return png(canvas);
}
