"use client";

import { useEffect, useMemo, useState } from "react";
import { checkRoom, newsSince, sameRoom, type Room, type RoomCheck as Checkup } from "../lib/room.ts";
import { genrankQuestion, Q_JACHI, SITE_NAME } from "../lib/site-info.ts";
import { ENOUGH, isDong, readShared, shareHash, sizeOf, START_MONEY, widest, type Money, type SizeRow } from "../lib/size.ts";
import type { Place, House } from "../lib/types.ts";
import { contractsFor, convertedRent, histogram, wolse } from "../lib/verdict.ts";
import type { Checked } from "../lib/view.ts";
import { count, dayName, HOUSE_NAMES, josa, keep, newsLine, percent, roomLines, shortName, sizeLine, won } from "../lib/words.ts";
import { ErrorNotice } from "./ErrorNotice.tsx";
import { GenRankSource } from "./GenRankSource.tsx";
import { RoomPaper, sheetId } from "./RoomPaper.tsx";
import { RoomDrawing, RoomSentence, SendRooms, units } from "./RoomSize.tsx";
import { SlowNotice } from "./SlowNotice.tsx";
import { Tape, type Mark } from "./Tape.tsx";
import { useBook } from "./useBook.ts";
import { useNotebook } from "./useNotebook.ts";

export type RoomPlace = {
  name: string;
  /** 새 주가 들어오며 바뀌기 전의 이름까지 */
  names: string[];
  href: string;
  place: Place;
  entity: { slug: string; name: string };
  /** 이 동네 월세를 말한 가장 새 답 */
  claim: Checked | null;
  /** 월세를 말한 답이 없을 때 대신 옮기는 말 */
  sentence: { text: string; week: string; model: string } | null;
  /** 주마다 이 동네를 말한 답 수. 새 주가 먼저다. */
  said: number[];
};
/** 계약 파일을 받기 전에 보여 줄 START_MONEY의 결과 */
export type Start = { here: string; sizes: SizeRow[]; hist: number[]; check: Checkup };

const isBand = ({ mark }: Checked) => mark !== null && "from" in mark;
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);

/** 첫 화면. 같은 돈으로 계약된 두 동네의 방 크기를 재고, 아래에서 그 월세가 비싼지 본다. 넣은 숫자는 서버로 보내지 않는다. */
export function RoomCheck({ places, picks, weeks, answers, basis, contracted, areaMax, next, start, children }: {
  places: RoomPlace[]; picks: Checked[]; weeks: string[];
  /** 주마다 받은 AI 답 수. 새 주가 먼저다. */
  answers: number[];
  basis: string;
  /** 견준 계약을 맺은 때 */
  contracted: string;
  /** 계약 자료에 담긴 가장 넓은 방(㎡) */
  areaMax: number;
  /** 다음 답이 나오는 날을 알리는 말 */
  next: string;
  start: Start;
  children?: React.ReactNode;
}) {
  const week = weeks[0]!;
  const byName = useMemo(() => new Map(places.flatMap((p) => p.names.map((n) => [n, p]))), [places]);
  const placeNames = useMemo(() => new Map(places.flatMap((p) => p.names.map((n) => [n, p.name]))), [places]);
  const dongs = useMemo(() => places.filter((p) => isDong(p.place)).map((p) => p.name), [places]);

  const [here, setHere] = useState(byName.get(start.here)!);
  /** 고르지 않았으면 같은 돈으로 방이 가장 넓은 동네 */
  const [picked, setPicked] = useState<string | null>(null);
  /** 월세 줄자에 내 월세 대신 올린 AI의 말 */
  const [claim, setClaim] = useState<Checked | null>(null);
  const [money, setMoney] = useState(START_MONEY);
  const [text, setText] = useState({ deposit: String(START_MONEY.deposit), rent: String(START_MONEY.rent) });
  const [area, setArea] = useState("");
  const { file, load } = useBook();
  const { notebook, change, kept } = useNotebook(placeNames);
  const [since, setSince] = useState("");

  // 들어올 때 한 번만 본다
  useEffect(() => {
    const shared = readShared(location.hash);
    const asked = byName.get(shared?.here ?? new URLSearchParams(location.search).get("n") ?? "");
    const typed = (id: string) => (document.getElementById(id) as HTMLInputElement | HTMLSelectElement).value;
    if (shared && asked) {
      setHere(asked);
      setMoney({ house: shared.house, deposit: shared.deposit, rent: shared.rent });
      setText({ deposit: String(shared.deposit), rent: String(shared.rent) });
      if (dongs.includes(shared.there) && shared.there !== asked.name) setPicked(shared.there);
    } else {
      // 화면이 준비되기 전에 바꾼 값과, 뒤로 가기로 브라우저가 되살린 값을 이어받는다. 동네를 안 바꿨으면 주소의 동네를 쓴다
      const at = typed("room-place") === start.here && asked ? asked : byName.get(typed("room-place"))!;
      setHere(at);
      if (![there.name, at.name].includes(typed("room-there"))) setPicked(typed("room-there"));
      pay({ house: typed("room-house") as House });
      write({ deposit: typed("room-deposit"), rent: typed("room-rent") });
      setArea(typed("room-area"));
    }
    change((now) => {
      if (now.rooms.length === 0 || now.seenWeek >= week) return now;
      setSince(now.seenWeek);
      return { ...now, seenWeek: week };
    });
    // 열려 있는 탭에 받은 주소를 붙여 넣으면 화면을 새로 열지 않고 # 뒤만 바뀐다
    const opened = location.hash;
    const follow = () => { if (location.hash !== opened && readShared(location.hash)) location.reload(); };
    addEventListener("hashchange", follow);
    return () => removeEventListener("hashchange", follow);
  }, []);

  const heard = Number(area) > 0 ? Number(area) : null;
  const room: Room = { place: here.name, ...money, area: heard !== null && heard <= areaMax ? heard : null };
  const atStart = money.house === START_MONEY.house && money.deposit === START_MONEY.deposit && money.rent === START_MONEY.rent;
  const saved = notebook.rooms.find((r) => sameRoom(r, room));
  const needsBook = !atStart || here.name !== start.here || room.area !== null || notebook.rooms.length > 0;
  useEffect(() => {
    if (needsBook) void load();
  }, [needsBook]);

  const book = file.state === "ready" ? file.book : null;
  const contracts = useMemo(() => book && new Map(places.map((p) => [p.name, wolse(contractsFor(book, p.place))])), [book, places]);
  const sizes: SizeRow[] = useMemo(() => {
    if (contracts) return places.map((p) => ({ name: p.name, ...sizeOf(contracts.get(p.name)!, money) }));
    return atStart ? start.sizes : places.map((p) => ({ name: p.name, n: 0, room: null }));
  }, [contracts, places, money, atStart, start]);
  const waiting = !contracts && !atStart;
  const others = useMemo(() => sizes.filter((r) => r.name !== here.name && dongs.includes(r.name)), [sizes, dongs, here]);
  const spot = (name: string) => ({ ...sizes.find((r) => r.name === name)!, said: sum(byName.get(name)!.said) });
  const mine = spot(here.name);
  // 받는 동안에는 처음 견주던 동네를 그대로 둔다
  const there = spot(picked ?? widest(waiting ? start.sizes.filter((r) => dongs.includes(r.name)) : others, here.name)?.name ?? others[0]!.name);

  const near = contracts?.get(here.name);
  const check = near ? checkRoom(near, room) : atStart && here.name === start.here ? start.check : null;
  const checks = useMemo(
    () => new Map(contracts ? notebook.rooms.map((r) => [r.id, checkRoom(contracts.get(r.place)!, r)]) : []),
    [contracts, notebook],
  );

  function moveTo(place: RoomPlace) {
    setHere(place);
    setClaim(null);
    if (picked === place.name) setPicked(null);
  }
  function pay(next: Partial<Money>) {
    setMoney((now) => ({ ...now, ...next }));
    setClaim(null);
  }
  /** 지우고 다시 쓰는 동안에는 마지막 숫자로 재고, 칸을 떠나면 그 숫자를 되돌려 적는다. */
  function write(next: { deposit?: string; rent?: string }, done?: boolean) {
    if (done) return setText({ deposit: String(money.deposit), rent: String(money.rent) });
    setText((now) => ({ ...now, ...next }));
    if (next.deposit && Number(next.deposit) >= 0) pay({ deposit: Number(next.deposit) });
    if (next.rent !== undefined && Number(next.rent) > 0) pay({ rent: Number(next.rent) });
  }

  const converted = convertedRent(money);
  const onTape: { hist: number[]; mark: Mark; result: string; detail: string } = claim?.mark ? { ...claim, mark: claim.mark } : {
    hist: near ? histogram(near.map(convertedRent)) : check ? start.hist : [],
    mark: { at: converted, below: true, label: keep(`이 월세 ${won(converted)}`), note: money.deposit === 1000 ? undefined : keep(`${won(money.rent)}을 보증금 1,000만 원에 맞춘 값`) },
    ...(check ? roomLines(here.name, check) : { result: `${here.name} 계약을 ${file.state === "error" ? "받지 못해서 아직 대 보지 못했어요" : "받고 있어요"}.`, detail: "" }),
  };

  function save() {
    if (saved) {
      document.getElementById(sheetId(saved.id))?.scrollIntoView();
      return document.getElementById(sheetId(saved.id))?.focus({ preventScroll: true });
    }
    change((n) => ({ ...n, seenWeek: week, rooms: [{ ...room, id: Date.now().toString(36), fee: null, visit: null, done: [] }, ...n.rooms] }));
  }
  /** 고른 동네는 짧게, 목록에서는 이름을 다 보여 준다. */
  const option = ({ name }: RoomPlace) => <option key={name} value={name}>{name === here.name ? shortName(name) : name}</option>;
  // 두 동네가 왜 나왔는지. 직접 고른 동네는 말하지 않는다
  const reasons = waiting ? [] : [
    ...(here.name === start.here ? [`${josa(here.name, "은", "는")} AI가 가장 많이 말한 동네`] : []),
    ...(picked === null && there.room && there.room.area >= (mine.room?.area ?? 0) ? [`${josa(there.name, "은", "는")} ${others.some((r) => r.room && r.room.area > there.room!.area) ? `AI가 말한 곳 중 같은 돈 계약이 ${ENOUGH}건 이상이면서 ` : "AI가 말한 곳 중 같은 돈으로 "}방이 가장 넓은 동네`] : []),
  ];
  const why = reasons.length > 0 && `${reasons.join("고, ")}예요.`;
  const news = newsSince(since, weeks, notebook.rooms, (p) => byName.get(p)!.said);
  const told = claim ?? here.claim;

  return (
    <>
      <div className="in hero">
        <div className="hero-say" onFocus={() => void load()}>
          {notebook.rooms.length > 0 && (
            <div className="notice again">
              <b><a href="#paper">적어 둔 방 {notebook.rooms.length}곳 보기</a></b>
              {news.length > 0 && <p><a href={genrankQuestion(Q_JACHI)}>GenRank.com</a>에 {dayName(week)} 주 답 {answers[0]}개가 나왔어요. 그중 {keep(news.map(newsLine).join(" "))}</p>}
            </div>
          )}
          <h1 className="lead">{"내 월세로 AI가 말한 동네 방을 재 봐요"}</h1>
          <p className="lead">밑줄 친 숫자와 동네를 바꿔 보세요.</p>
          <RoomSentence text={text} onText={write} money={money} onHouse={(house) => pay({ house })} here={mine} there={there} waiting={waiting && (file.state === "error" ? "아직 못 쟀어요" : "재고 있어요")}
            onHere={(name) => moveTo(byName.get(name)!)} onThere={setPicked} others={dongs.filter((n) => n !== here.name)}
            names={<>
              <optgroup label="AI가 월세를 말한 동네">{places.filter((p) => p.claim).map(option)}</optgroup>
              <optgroup label="AI가 추천한 동네">{places.filter((p) => !p.claim).map(option)}</optgroup>
            </>} />
        </div>
        <RoomDrawing here={mine} there={there} others={others} answers={sum(answers)} area={heard} onThere={setPicked} />
        <div className="hero-result">
          {needsBook && file.state === "slow" && <SlowNotice>다 받으면 바로 재 볼게요.</SlowNotice>}
          {needsBook && file.state === "error" && <ErrorNotice onRetry={load}>넣은 숫자와 적어 둔 방은 그대로 있어요.</ErrorNotice>}
          <p className="result" aria-live="polite">{money.rent >= 1000 || money.deposit >= 100_000 ? "만 원 단위로 넣어 주세요. 월세 68만 원이면 68이에요." : waiting ? (file.state === "error" ? "계약을 받으면 방 크기가 나와요." : "신고된 계약에서 같은 돈으로 빌린 방을 찾고 있어요.") : units(keep(sizeLine(mine, there, heard !== null)))}</p>
          <div className="keep">
            <button type="button" className="pick" onClick={save}>{saved ? "적어 둔 종이 보기" : "이 방 적어 두기"}</button>
            <SendRooms key={shareHash({ ...money, here: here.name, there: there.name })} money={money} here={mine} there={there} from={`서울에서 ${contracted} 맺고 신고한 계약의 가운데 값. ${SITE_NAME}`} />
          </div>
          {why && <p className="read">{keep(why)}</p>}
          <p className="note" role="status">
            {!saved ? "줄자 끝을 당겨도 견줄 동네가 바뀌어요."
              : kept ? "적어 뒀어요. 이 기기에만 남고, 다음에 열어도 그대로 있어요."
              : "이 브라우저가 저장을 막고 있어서 화면을 닫으면 사라져요. 종이를 인쇄하거나 글로 복사해 두세요."}
          </p>
          <p className="read">{keep(`AI 답은 ${weeks.length}주 동안 모은 ${sum(answers)}개예요. ${next}`)}</p>
          <GenRankSource since={weeks.at(-1)} week={week} question={Q_JACHI} />
        </div>
      </div>

      <div className="in heard">
        <div>
        <div className="field">
          <label htmlFor="room-area">본 방 넓이를 들었다면 (㎡)</label>
          <input id="room-area" type="number" inputMode="decimal" min={1} max={areaMax} step="any" placeholder="예) 16" value={area} onChange={(e) => setArea(e.target.value)} />
        </div>
        <p>
          {heard === null ? "넣으면 빨간 방이 내 방으로 바뀌고, 같은 돈으로 계약된 방 중 몇 건이 더 넓은지 나와요."
            : room.area === null ? `계약 자료에 ${areaMax}㎡보다 넓은 방이 없어서 견주지 않았어요.`
            : check?.kind === "share" && check.size ? keep(`같은 돈으로 계약된 ${here.name} 방 ${count(check.size.n)} 중 ${josa(count(check.size.wider), "은", "는")} 내 방보다 넓어요. 점선은 ${here.name} 방의 가운데 크기예요.`)
            : !check ? "계약을 받으면 몇 건이 더 넓은지 나와요."
            : `${here.name}에는 같은 돈으로 신고된 계약이 적어서 견주지 않았어요.`}
        </p>
        </div>
        <div>
          <p className="note">{keep(`${basis} 그중 같은 돈으로 계약된 ${HOUSE_NAMES[money.house]}의 가운데 크기예요.${waiting ? "" : ` ${josa(here.name, "은", "는")} ${count(mine.n)}, ${josa(there.name, "은", "는")} ${count(there.n)}이에요.`}`)} <a href="/how#size">재는 방법</a></p>
          <p className="note">넣은 숫자는 서버로 보내지 않아요.</p>
          {children}
        </div>
      </div>

      <section className="price">
        <div className="in section">
          <h2>{claim ? keep(`AI가 말한 ${claim.placeName} ${claim.said}`) : check?.kind === "share" ? keep(`${here.name} 계약의 ${percent(check.share)}가 이 월세보다 싸요`) : check ? `${here.name} 계약이 ${count(check.n)}이라 비율은 안 냈어요` : "이 월세가 비싼지 대 보기"}</h2>
        </div>
        <Tape key={claim?.id ?? here.name} hist={onTape.hist} mark={onTape.mark} summary={onTape.result} />
        <div className="in">
          <p className="price-result">{keep(onTape.result)}</p>
          <p className="read">{keep(onTape.detail)}</p>
          <div className="asked">
            <p>“사회초년생이 자취하기 좋은 동네 추천해 줘”라고 물었더니</p>
            <Answer here={here} claim={told} weeks={weeks} />
          </div>
          <p className="read">{keep(`${dayName(week)} 주에 ${josa(here.name, "을", "를")} 말한 AI 답은 ${answers[0]}개 중 ${here.said[0]}개예요.`)}</p>
          <GenRankSource week={week} entity={here.entity} />
          <h3 className="picks-title">AI가 말한 월세를 줄자에 올려 보기</h3>
          <GenRankSource week={week} question={Q_JACHI} />
          {[{ title: "구간으로 말한 곳", said: picks.filter(isBand) }, { title: "한 금액으로 말한 곳", said: picks.filter((c) => !isBand(c)) }].filter(({ said }) => said.length > 0).map(({ title, said }) => (
            <div key={title} role="group" aria-label={title}>
              <p className="note">{title}</p>
              <ul className="picks">
                {said.map((c) => (
                  <li key={c.id}>
                    <button type="button" className="pick" aria-pressed={c.id === claim?.id}
                      onClick={() => { const p = places.find((x) => x.href === c.placeHref); if (p) moveTo(p); setClaim(c.id === claim?.id ? null : c); }}>{c.placeName} {c.said}</button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
      <RoomPaper rooms={notebook.rooms} kept={kept} checks={checks} contracted={contracted} change={change} />
    </>
  );
}

function Answer({ here, claim, weeks }: { here: RoomPlace; claim: Checked | null; weeks: string[] }) {
  if (claim) return <><blockquote className="quote read">“{keep(claim.quote)}”</blockquote><GenRankSource week={claim.week} model={claim.model} question={Q_JACHI} /></>;
  if (here.sentence) return <><blockquote className="quote read">“{keep(here.sentence.text)}”</blockquote><GenRankSource week={here.sentence.week} model={here.sentence.model} question={Q_JACHI} /></>;
  return <><p className="quote read">AI가 {josa(here.name, "을", "를")} 추천했지만 따로 설명한 문장은 없어요.</p><GenRankSource week={weeks[here.said.findIndex((n) => n > 0)]!} question={Q_JACHI} entity={here.entity} /></>;
}
