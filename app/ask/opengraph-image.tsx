import { askedTotal } from "../../lib/asked.ts";
import { getAsked } from "../../lib/load.ts";
import { ogImage, ogSize } from "../../lib/og.tsx";

export const alt = "방을 구할 때 묻는 질문에 AI가 한 답 가운데 방 재는 방법을 알려 준 답의 수";
export const size = ogSize;
export const contentType = "image/png";

export default async function Image() {
  const { answers, how } = askedTotal((await getAsked()).flatMap((q) => q.weeks));
  return ogImage({ lines: [`방 구할 때 묻는 AI 답 ${answers}개 중`, "방 재는 방법을 알려 준 답"], big: { size: 220, lines: [`${how}개`] }, hist: [], hit: () => false });
}
