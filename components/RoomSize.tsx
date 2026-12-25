"use client";

import { genrankQuestion, Q_JACHI } from "../lib/site-info.ts";
import { useState } from "react";
import { drawCard, fonts } from "../lib/card.ts";
import { BED, DESK, fits, shareHash, type Money, type Size, type SizeRow } from "../lib/size.ts";
import { HOUSES, type House } from "../lib/types.ts";
import { MIN_CONTRACTS } from "../lib/verdict.ts";
import { count, HOUSE_NAMES, josa, keep, pyeong, shortName, sizeLine } from "../lib/words.ts";
import { Ticks } from "./Tape.tsx";

/** 줄자 한 줄의 길이(m). 33㎡ 방의 한 변이 5.74m다. */
export const METRES = 6;
const side = (area: number) => Math.min(Math.sqrt(area), METRES);
/** 1m가 어느 폭에서나 줄자의 1m와 같다. */
const long = (metres: number) => `calc(${metres.toFixed(3)} * 100cqw / ${METRES})`;
const share = ({ w, h }: typeof BED, area: number) => ({ width: `${(w / side(area) * 100).toFixed(1)}%`, height: `${(h / side(area) * 100).toFixed(1)}%` });
const square = (area: number) => ({ width: long(side(area)), height: long(side(area)) });

/** 제목 글꼴에 ㎡가 없어 본문 글꼴로 작게 붙인다. */
export const units = (line: string) => line.split("㎡").flatMap((part, i) => (i ? [<span key={i} className="unit">㎡</span>, part] : [part]));

export type Named = { name: string; said: number };
type Spot = Named & Size;

/** "1000에 50이면 봉천동은 18㎡" 문장이 곧 입력 칸이다. */
export function RoomSentence({ text, onText, money, onHouse, names, others, here, there, onHere, onThere, waiting }: {
  text: { deposit: string; rent: string }; onText: (next: { deposit?: string; rent?: string }, done?: boolean) => void;
  money: Money; onHouse: (house: House) => void;
  names: React.ReactNode; others: string[]; here: SizeRow; there: SizeRow; onHere: (name: string) => void; onThere: (name: string) => void; /** 아직 재지 못했으면 그 까닭 */ waiting: string | false;
}) {
  const wide = (value: string) => ({ width: `${Math.max(2, value.replace(".", "").length) * 0.5 + (value.includes(".") ? 0.36 : 0.12)}em` });
  const size = (row: SizeRow) => row.room ? <span className="size">{pyeong(row.room.area)}</span> : <span className="few">{waiting || `계약이 ${count(row.n)}이라 안 쟀어요`}</span>;
  // 고른 이름만큼만 넓게 한다
  const fit = (name: string) => ({ width: `calc(${([...shortName(name)].reduce((w, c) => w + (c === " " ? 0.25 : 0.77), 0)).toFixed(2)}em + 26px)` });
  return (
    <div className="say" role="group" aria-label="내 보증금과 월세, 견줄 동네">
      <p>
        <span className="num"><input id="room-deposit" type="number" inputMode="numeric" min={0} step={100} aria-label="보증금 (만 원)" style={wide(text.deposit)} value={text.deposit} onFocus={(e) => e.target.select()} onChange={(e) => onText({ deposit: e.target.value })} onBlur={() => onText({}, true)} /><small aria-hidden="true">보증금(만 원)</small></span>
        <span>에</span>{" "}
        <span className="num"><input id="room-rent" type="number" inputMode="decimal" min={1} step="any" aria-label="월세 (만 원)" style={wide(text.rent)} value={text.rent} onFocus={(e) => e.target.select()} onChange={(e) => onText({ rent: e.target.value })} onBlur={() => onText({}, true)} /><small aria-hidden="true">월세(만 원)</small></span>
        <span>이면</span>
        <select id="room-house" className="kind" aria-label="집 종류" value={money.house} onChange={(e) => onHouse(e.target.value as House)}>
          {HOUSES.map((h) => <option key={h} value={h}>{HOUSE_NAMES[h]}</option>)}
        </select>
      </p>
      <p className="mine"><select id="room-place" aria-label="보는 동네" style={fit(here.name)} value={here.name} onChange={(e) => onHere(e.target.value)}>{names}</select><span>{josa(here.name, "은", "는").slice(here.name.length)}</span> {size(here)}</p>
      <p><select id="room-there" aria-label="견줄 동네" style={fit(there.name)} value={there.name} onChange={(e) => onThere(e.target.value)}>{others.map((n) => <option key={n} value={n}>{n === there.name ? shortName(n) : n}</option>)}</select><span>{josa(there.name, "은", "는").slice(there.name.length)}</span> {size(there)}</p>
    </div>
  );
}

/** 두 방의 바닥을 겹쳐 놓고 노란 줄자로 잰다. 줄자 끝을 당기면 견줄 동네가 바뀐다. */
export function RoomDrawing({ waiting, here, there, others, area, areaName, onThere, children }: { waiting: boolean; here: Spot; there: Spot; others: SizeRow[]; area: number | null; areaName: string; onThere: (name: string) => void; /** 줄자 바로 아래에 둘 단추 */ children?: React.ReactNode }) {
  const mine = area ? { name: areaName, area, built: null, lines: [bothUnits(area)] } : here.room && drawn(here, here.room);
  const other = there.room && drawn(there, there.room);
  const outer = mine && other ? (mine.area > other.area ? mine : other) : null;
  // 빨간 방이 아주 조금 크면 흰 방에 덮여 테두리만 남는다. 그때는 다른 방을 검은 선으로만 겹치고 이름은 그림 위에 둔다
  const lined = !area && mine && other && outer === mine && side(mine.area) - side(other.area) < 0.3;
  const inside = mine && other ? (outer === mine && !lined ? other : mine) : mine || other;
  const above = lined ? other : outer;
  // 점선에 단 이름표가 그림 위의 이름과 겹치면 이름을 점선 위로 올린다
  const dashed = area && here.room ? side(here.room.area) : 0;
  const top = outer && (dashed - side(outer.area) < 0.66 ? `max(${long(side(outer.area))}, calc(${long(dashed)} + 13px))` : long(side(outer.area)));
  // 점선이 안쪽 방을 지나면 글은 점선 왼쪽에 두고, 이름표가 가구와 겹치면 가구를 뺀다
  const cut = inside && dashed < side(inside.area) ? dashed : 0;
  const bare = lined || (cut > 0 && side(inside!.area) - cut < BED.h + 0.2);
  const counted = [here, there].filter((r) => r.room).map((r) => `${shortName(r.name)} ${count(r.n)}`);
  // 바깥 방이 0.78m 넘게 크면 그 틈에 이름을 적어 어느 네모가 어느 동네인지 바로 보이게 한다
  const within = outer && above === outer && side(outer.area) - Math.max(side(inside!.area), dashed && dashed + 0.28) >= 0.78;
  const pulls = others.filter((r) => r.room).sort((a, b) => a.room!.area - b.room!.area || a.n - b.n);
  const end = side(there.room?.area ?? mine?.area ?? 0);

  function pullTo(metres: number) {
    const gap = (r: SizeRow) => Math.abs(side(r.room!.area) - metres);
    if (pulls.length > 0) onThere(pulls.reduce((a, b) => (gap(b) < gap(a) ? b : a)).name);
  }
  function step(e: React.KeyboardEvent) {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (!by) return;
    e.preventDefault();
    const next = pulls[pulls.findIndex((r) => r.name === there.name) + by];
    if (next) onThere(next.name);
  }
  if (!mine && !other) return (
    <div className="measure">
      <div className="rule" aria-hidden="true"><div className="blade" style={{ width: long(METRES) }}><Marks end={METRES} /></div></div>
      <p className="counted">같은 돈으로 신고된 계약이 {MIN_CONTRACTS}건은 있어야 재요.</p>
    </div>
  );
  return (
    <div id="room-drawing" className={waiting ? "measure waiting" : "measure"}>
      <div className="floor" aria-hidden="true" style={top && !within ? { marginTop: `max(0px, calc(var(--strip) - 96cqw + ${top}))` } : undefined}>
        {other && <div className={lined ? "sq other front lined" : outer === mine && mine ? "sq other front" : "sq other"} style={square(other.area)}>{lined && <Furniture area={other.area} />}{inside === other && <Inside {...other} bare={bare} cut={cut} />}</div>}
        {mine && <div className="sq own" style={square(mine.area)}>{inside === mine && <Inside {...mine} bare={bare} cut={cut} />}</div>}
        {area && here.room && <div className={area < here.room.area ? "sq typical mine" : "sq typical"} style={square(here.room.area)}><span className="tag">{shortName(here.name)} {pyeong(here.room.area)}</span></div>}
        {above && <p className={`strip${above === mine ? " on" : ""}${within ? " within" : ""}`} style={within ? { bottom: `calc(${long(side(outer.area))} - var(--strip))`, maxWidth: `calc(${long(side(outer.area))} - 16px)` } : { bottom: top! }}><b>{shortName(above.name)}</b> {bothUnits(above.area)}{lined && ", 검은 선"}{above.built && <span className={lined ? "wide" : within ? "tail" : undefined}>, {above.built}년쯤 지음</span>}</p>}
      </div>
      <div className="rule">
        <div className="blade" style={{ width: long(end) }}>
          <Marks end={end} />
        </div>
        <input className="pull" type="range" min={0} max={METRES} step={0.01} value={end} disabled={pulls.length === 0} aria-label="줄자를 당겨 견줄 동네 바꾸기"
          aria-valuetext={there.room ? `${there.name} ${there.room.area}㎡` : "없음"} onChange={(e) => pullTo(Number(e.target.value))} onKeyDown={step} />
        <div className="case" style={{ left: long(end) }} />
      </div>
      {children}
      {counted.length > 0 && <p className="counted">신고된 계약 중 돈이 같은 {counted.join(", ")}을 크기순으로 놓고 한가운데 값을 썼어요. 아파트는 빼고 33㎡ 이하만 셌어요. 부엌과 화장실까지 합친 넓이라 남는 바닥은 더 좁아요. <span className="clause">AI 답 <a href={genrankQuestion(Q_JACHI)}>출처: GenRank.com</a></span></p>}
    </div>
  );
}

const Marks = ({ end }: { end: number }) => (
  <div className="marks">
    <Ticks from={0} to={METRES * 10} />
    {Array.from({ length: METRES }, (_, i) => i < end - 0.2 && <span key={i} className={end - i < 0.4 ? "near" : undefined} style={{ left: long(i) }}>{i ? `${i}m` : 0}</span>)}
  </div>
);
const Furniture = ({ area }: { area: number }) => fits(area) && <><span className="bed" style={share(BED, area)}>침대</span><span className="bed desk" style={share(DESK, area)}>책상</span></>;
const Inside = ({ name, area, lines, bare, cut }: { name: string; area: number; lines: string[]; bare: boolean | null; cut: number }) => <>
  {!bare && <Furniture area={area} />}
  <div className="inside" style={cut ? { right: `calc(${((1 - cut / side(area)) * 100).toFixed(1)}% + 6px)` } : undefined}><b>{shortName(name)}</b>{lines.filter(Boolean).map((l) => <span key={l}>{keep(l)}</span>)}</div>
</>;
const drawn = ({ name }: Named, { area, built }: NonNullable<Size["room"]>) =>
  ({ name, area, built, lines: [bothUnits(area), built ? `${built}년쯤 지음` : ""] });
const bothUnits = (area: number) => `${pyeong(area)}(${area}㎡)`;

export type Sent = { src: string; text: string; copied: boolean };

/** 그림을 기기의 공유 창으로 보낸다. 공유 창이 없으면 글을 복사하고, 화면에 보여 줄 그림을 돌려준다. */
export async function sendPicture(blob: Blob, name: string, text: string): Promise<Sent | null> {
  const file = new File([blob], name, { type: "image/png" });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text });
      return null;
    } catch (e) {
      // 공유 창을 그냥 닫은 것은 오류가 아니다
      if ((e as Error).name === "AbortError") return null;
    }
  }
  // http나 앱 안 브라우저에는 클립보드가 없다
  const copied = await (navigator.clipboard?.writeText(text).then(() => true, () => false) ?? false);
  return { src: URL.createObjectURL(blob), text, copied };
}
export const SentPicture = ({ sent, alt, height }: { sent: Sent; alt: string; height?: number }) => <>
  <p>{sent.copied ? "글과 주소를 복사했어요." : "아래 글을 길게 눌러 복사하세요."} 그림은 길게 누르거나 마우스 오른쪽 단추로 저장하세요. 주소에는 보증금과 월세가 들어 있어요.</p>
  {!sent.copied && <textarea className="message" readOnly aria-label="보낼 글" rows={4} value={sent.text} onFocus={(e) => e.target.select()} />}
  <img src={sent.src} alt={alt} width={240} height={height} />
</>;

/** 두 방 그림을 보낸다. 공유 창이 없으면 단추 아래에 그림을 보여 준다. */
export function SendRooms({ blocked, money, here, there, from }: { blocked: boolean; money: Money; here: SizeRow; there: SizeRow; from: string }) {
  const [card, setCard] = useState<Sent | null>(null);
  const [failed, setFailed] = useState(false);
  async function send() {
    const text = `${money.deposit}에 ${money.rent}이면 ${HOUSE_NAMES[money.house]} 방이 ${josa(here.name, "은", "는")} ${here.room!.area}㎡, ${josa(there.name, "은", "는")} ${there.room!.area}㎡래. 네 보증금이랑 월세도 넣어 봐.\n${location.origin}/${shareHash({ ...money, here: here.name, there: there.name })}`;
    setFailed(false);
    try {
      const sent = await sendPicture(await drawCard({ ...money, here, there, from, font: fonts() }), "같은 돈 다른 방.png", text);
      if (sent) setCard(sent);
    } catch {
      setFailed(true);
    }
  }
  return (
    <>
      <button type="button" className="pick" disabled={blocked || !here.room || !there.room} onClick={send}>친구에게 그림 보내기</button>
      <div className="sent" role="status">
        {failed && <p>이 브라우저에서는 그림을 만들지 못했어요.</p>}
        {card && <SentPicture sent={card} alt={sizeLine(here, there)} height={300} />}
      </div>
    </>
  );
}
