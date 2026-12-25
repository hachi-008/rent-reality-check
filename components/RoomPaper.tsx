"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { allDayEvent } from "../lib/ics.ts";
import { brokerMessage, questionsFor, WHEN } from "../lib/questions.ts";
import type { Notebook, RoomCheck, SavedRoom } from "../lib/room.ts";
import { kakaoMap } from "../lib/site-info.ts";
import { HOUSE_NAMES, keep, roomLines, shortName, won } from "../lib/words.ts";
import { WRITER } from "./CheckMemo.tsx";

export const sheetId = (roomId: string) => `room-${roomId}`;
const BLANK = "blank";

/** 적어 둔 방마다 한 장. 아직 없으면 빈칸에 손으로 적을 수 있는 종이가 나온다. */
export function RoomPaper({ rooms, kept, checks, contracted, change }: { rooms: SavedRoom[]; kept: boolean; checks: Map<string, RoomCheck>; contracted: string; change: (edit: (now: Notebook) => Notebook) => void }) {
  const [removed, setRemoved] = useState<{ room: SavedRoom; at: number } | null>(null);
  /** 누를 때마다 새 객체라서, 끝났다고 알리지 않는 브라우저에서도 다시 인쇄된다 */
  const [printing, setPrinting] = useState<{ id: string } | null>(null);
  const [restored, setRestored] = useState<string | null>(null);

  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(null);
    addEventListener("afterprint", done);
    window.print();
    return () => removeEventListener("afterprint", done);
  }, [printing]);
  useEffect(() => {
    if (restored) document.getElementById(sheetId(restored))?.focus();
  }, [restored]);

  const edit = (id: string, next: Partial<SavedRoom>) => change((n) => ({ ...n, rooms: n.rooms.map((r) => (r.id === id ? { ...r, ...next } : r)) }));
  const sheets = rooms.map((room, at) => (
    <Sheet key={room.id} room={room} check={checks.get(room.id) ?? null} contracted={contracted} printing={printing?.id === room.id} onPrint={() => setPrinting({ id: room.id })}
      onEdit={(next) => edit(room.id, next)}
      onRemove={() => { setRemoved({ room, at }); setRestored(null); change((n) => ({ ...n, rooms: n.rooms.filter((r) => r.id !== room.id) })); }} />
  ));
  if (rooms.length === 0) sheets.push(<Sheet key={BLANK} room={null} check={null} contracted={contracted} printing={printing?.id === BLANK} onPrint={() => setPrinting({ id: BLANK })} />);
  if (removed) {
    sheets.splice(removed.at, 0, (
      <p key={`${removed.room.id} 지움`} className="undo" role="status">
        {keep(`${removed.room.place} ${won(removed.room.rent)} 방을 지웠어요.`)}{" "}
        <button type="button" className="text-button" autoFocus onClick={() => {
          change((n) => ({ ...n, rooms: n.rooms.toSpliced(removed.at, 0, removed.room) }));
          setRemoved(null);
          setRestored(removed.room.id);
        }}>되돌리기</button>
      </p>
    ));
  }
  return (
    <section className="in section" id="paper">
      <h2>방 보러 갈 때 들고 갈 종이</h2>
      <p className="read">{rooms.length > 0 ? `물어본 것은 체크해 두세요. ${kept ? "이 기기에만 남고 서버로 보내지 않아요." : "이 브라우저가 저장을 막고 있어서 화면을 닫으면 사라져요."}` : "위에서 방을 적어 두면 그 방 숫자가 채워지고 하나씩 체크할 수 있어요. 그냥 인쇄해서 손으로 적어도 돼요."}</p>
      {sheets}
      <p className="read"><b>만든 사람.</b> {WRITER}</p>
    </section>
  );
}

type SheetProps = { check: RoomCheck | null; contracted: string; printing: boolean; onPrint: () => void } & (
  | { room: SavedRoom; onEdit: (next: Partial<SavedRoom>) => void; onRemove: () => void }
  | { room: null; onEdit?: undefined; onRemove?: undefined }
);

function Sheet({ room, check, contracted, printing, onPrint, onEdit, onRemove }: SheetProps) {
  const [copied, setCopied] = useState<"yes" | "blocked" | null>(null);
  const ctx = { room, check, contracted };
  const questions = questionsFor(ctx);
  const message = brokerMessage(ctx);
  const lines = room && check && roomLines(room.place, check);

  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      setCopied("yes");
    } catch {
      setCopied("blocked");
    }
  }
  function addToCalendar() {
    if (!room?.visit) return;
    const description = [
      `보증금 ${won(room.deposit)}에 월세 ${won(room.rent)}`,
      "",
      ...questions.filter((q) => q.when === "visit").map((q) => `- ${q.text(ctx)}`),
      "",
      `${location.origin}/`,
    ].join("\n");
    const url = URL.createObjectURL(new Blob([allDayEvent({ id: room.id, day: room.visit, title: `${room.place} 방 보기`, description })], { type: "text/calendar" }));
    Object.assign(document.createElement("a"), { href: url, download: `${room.place} 방 보기.ics` }).click();
    // 바로 지우면 사파리가 파일을 받지 못한다
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  return (
    <article className={printing ? "paper printing" : "paper"} id={room ? sheetId(room.id) : undefined} tabIndex={-1} aria-label={room ? `${room.place} 월세 ${won(room.rent)} 방` : "빈 종이"}>
      <table className="form-sheet">
        <tbody>
          <tr>
            <th scope="row">본 방</th>
            <td>
              {room ? (
                <>
                  <p className="big">{keep(`${room.place}, ${HOUSE_NAMES[room.house]}, 보증금 ${won(room.deposit)}에 월세 ${won(room.rent)}`)}</p>
                  <p>{lines ? keep(lines.result) : "계약 파일을 받으면 몇 %가 이보다 싼지 나와요."}</p>
                  {lines && <p>{keep(`${lines.detail} ${contracted} 맺고 신고한 계약이에요.`)}</p>}
                </>
              ) : <p className="blanks"><span className="clause"><b>동네</b><Gap /></span><span className="clause"><b>집 종류</b><Gap /></span><span className="clause"><b>보증금</b><Gap />만 원</span><span className="clause"><b>월세</b><Gap />만 원</span></p>}
            </td>
          </tr>
          <tr>
            <th scope="row">{room ? <label htmlFor={`visit-${room.id}`}>방 보는 날</label> : "방 보는 날"}</th>
            <td>
              {room ? <input id={`visit-${room.id}`} type="date" max="9999-12-31" value={room.visit ?? ""} onChange={(e) => onEdit({ visit: e.target.value || null })} /> : <><Gap />월 <Gap />일</>}
              {room && !room.visit && <p className="note no-print">적으면 달력에 넣을 수 있어요.</p>}
            </td>
          </tr>
          <tr>
            <th scope="row">{room ? <label htmlFor={`fee-${room.id}`}>들은 관리비<span className="sr"> (만 원)</span></label> : "들은 관리비"}</th>
            <td>
              {room ? <input id={`fee-${room.id}`} type="number" inputMode="decimal" min={0} step="any" value={room.fee ?? ""} onFocus={(e) => e.target.select()} onChange={(e) => onEdit({ fee: e.target.value === "" ? null : Math.max(0, Number(e.target.value)) })} /> : <Gap />}
              만{"\u00a0"}원
              {room && room.fee !== null && <p>월세와 더하면 <b>{keep(`한 달에 ${won(room.rent + room.fee)}`)}</b>이에요.</p>}
            </td>
          </tr>
          {WHEN.map(([when, title]) => ({ title, asks: questions.filter((q) => q.when === when) })).filter(({ asks }) => asks.length > 0).map(({ title, asks }) => (
            <tr key={title}>
              <th scope="row">{title}</th>
              <td>
                <ul className="asks">
                  {asks.map((q) => (
                    <li key={q.id}>
                      {room ? (
                        <label className="check">
                          <input type="checkbox" checked={room.done.includes(q.id)} onChange={(e) => onEdit({ done: e.target.checked ? [...room.done, q.id] : room.done.filter((d) => d !== q.id) })} />
                          <span>{keep(q.text(ctx))}</span>
                        </label>
                      ) : <div className="check"><i className="box" /><span>{keep(q.text(ctx))}</span></div>}
                      {q.link && <Link className="no-print" href={q.link.href}>{q.link.text}</Link>}
                    </li>
                  ))}
                </ul>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="picks no-print">
        <button type="button" className="pick" onClick={copy}>중개사에게 보낼 글 복사</button>
        {room && <a className="pick" href={kakaoMap(`${shortName(room.place)} 부동산`)}>카카오맵에서 부동산 찾기</a>}
        {room && <button type="button" className="pick" disabled={!room.visit} onClick={addToCalendar}>달력에 넣기</button>}
        <button type="button" className="pick" onClick={onPrint}>인쇄</button>
        {onRemove && <button type="button" className="text-button" onClick={onRemove}>지우기</button>}
      </div>
      <p className="no-print" role="status">
        {copied === "yes" && "복사했어요. 문자나 메신저에 붙여 넣으세요."}
        {copied === "blocked" && "이 브라우저에서는 복사가 안 돼요. 아래 글을 길게 눌러 복사해 주세요."}
      </p>
      {copied === "blocked" && <textarea className="message no-print" readOnly aria-label="중개사에게 보낼 글" rows={9} value={message} onFocus={(e) => e.target.select()} />}
    </article>
  );
}

const Gap = () => <span className="gap"><span className="sr">빈칸</span></span>;
