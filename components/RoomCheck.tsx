"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { checkRoom, newsSince, sameRoom, type Room, type RoomCheck as Checkup } from "../lib/room.ts";
import { genrankQuestion, Q_JACHI, SITE_NAME } from "../lib/site-info.ts";
import { NEAR, ENOUGH, isDong, rankOf, readShared, rentOf, shareHash, sizeOf, START_MONEY, widest, type Money, type Shared, type SizeRow } from "../lib/size.ts";
import type { Place, House } from "../lib/types.ts";
import { contractsFor, convertedRent, histogram, wolse } from "../lib/verdict.ts";
import type { Checked } from "../lib/view.ts";
import { count, countedBy, dayName, HOUSE_NAMES, josa, keep, newsLine, percent, rankLine, roomLines, shortName, sizeLine, won } from "../lib/words.ts";
import { ErrorNotice } from "./ErrorNotice.tsx";
import { GenRankSource } from "./GenRankSource.tsx";
import { LayRoom } from "./LayRoom.tsx";
import { RoomPaper, sheetId } from "./RoomPaper.tsx";
import { METRES, RoomDrawing, RoomSentence, SendRooms, units } from "./RoomSize.tsx";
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
/** 계약 파일을 받기 전에 보여 줄 처음 화면. claim이 있으면 AI가 말한 월세로 잰 것이다. */
export type Start = { money: Money; claim: Checked | null; here: string; there: string | null; sizes: SizeRow[]; hist: number[]; check: Checkup };

const same = (a: Money, b: Money) => a.house === b.house && a.deposit === b.deposit && a.rent === b.rent;
const isBand = ({ mark }: Checked) => mark !== null && "from" in mark;
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);

/** 재던 돈과 동네. 다른 화면에 다녀와도 남게 이 탭에만 적어 둔다. 저장을 막은 브라우저에서는 처음 화면으로 돌아간다. */
const LAST = "jachi-last";
function recall() {
  try {
    return readShared(sessionStorage.getItem(LAST) ?? "");
  } catch {
    return null;
  }
}
function remember(hash: string) {
  try {
    sessionStorage.setItem(LAST, hash);
  } catch {}
}

/** 첫 화면. 같은 돈으로 계약된 두 동네의 방 크기를 재고, 아래에서 그 월세가 비싼지 본다. 넣은 숫자는 서버로 보내지 않는다. */
export function RoomCheck({ places, picks, weeks, answers, basis, contracted, areaMax, next, asked, start, children }: {
  places: RoomPlace[]; picks: Checked[]; weeks: string[];
  /** 주마다 받은 AI 답 수. 새 주가 먼저다. */
  answers: number[];
  basis: string;
  /** 방을 구할 때 묻는 질문의 답을 센 한 줄 */
  asked: string;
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
  const [picked, setPicked] = useState(start.there);
  /** 월세 줄자에 내 월세 대신 올린 AI의 말 */
  const [claim, setClaim] = useState(start.claim);
  /** money는 지금 재는 돈, own은 직접 넣은 돈. AI가 말한 월세로 재는 동안에만 다르다. */
  const [{ money, own }, setPaid] = useState<{ money: Money; own: Money | null }>({ money: start.money, own: null });
  const [text, setText] = useState({ deposit: String(start.money.deposit), rent: String(start.money.rent) });
  const [area, setArea] = useState("");
  /** 휴대폰으로 잰 넓이. 칸의 숫자가 이것이면 본 방이 아니라 내 방이다. */
  const [measured, setMeasured] = useState<number | null>(null);
  const { file, load } = useBook();
  const { notebook, change, kept } = useNotebook(placeNames);
  const [since, setSince] = useState("");
  /** 주소로 받은 방을 다 읽었는지, 읽은 주소의 # 뒤 */
  const [ready, setReady] = useState(false);
  const opened = useRef("");

  // 들어올 때 한 번만 본다
  useEffect(() => {
    const shared = readShared(location.hash);
    const asked = byName.get(shared?.here ?? new URLSearchParams(location.search).get("n") ?? "");
    const typed = (id: string) => (document.getElementById(id) as HTMLInputElement | HTMLSelectElement).value;
    const open = ({ house, deposit, rent, there }: Shared, at: RoomPlace) => {
      setHere(at);
      pay({ house, deposit, rent });
      setText({ deposit: String(deposit), rent: String(rent) });
      setPicked(dongs.includes(there) && there !== at.name ? there : null);
    };
    if (shared && asked) open(shared, asked);
    else {
      // 화면이 준비되기 전에 바꾼 값과, 뒤로 가기로 브라우저가 되살린 값을 이어받는다. 동네를 안 바꿨으면 주소의 동네를 쓴다
      const at = typed("room-place") === start.here && asked ? asked : byName.get(typed("room-place"))!;
      const next = { deposit: typed("room-deposit"), rent: typed("room-rent") };
      const changed = typed("room-house") !== start.money.house || next.deposit !== text.deposit || next.rent !== text.rent;
      const last = recall(), back = last && !changed && (at === asked ? asked : at.name === start.here && byName.get(last.here));
      if (last && back) open(last, back);
      else {
        if (at.name !== start.here) moveTo(at);
        if (changed || at === asked) {
          pay({ house: typed("room-house") as House });
          write(changed ? next : { deposit: String(START_MONEY.deposit), rent: String(START_MONEY.rent) });
        }
        if (![there.name, at.name].includes(typed("room-there"))) compare(typed("room-there"));
      }
      setArea(typed("room-area"));
    }
    change((now) => {
      if (now.rooms.length === 0 || now.seenWeek >= week) return now;
      setSince(now.seenWeek);
      return { ...now, seenWeek: week };
    });
    // 열려 있는 탭에 받은 주소를 붙여 넣으면 화면을 새로 열지 않고 # 뒤만 바뀐다
    opened.current = location.hash;
    setReady(true);
    const follow = () => { if (location.hash !== opened.current && readShared(location.hash)) location.reload(); };
    addEventListener("hashchange", follow);
    return () => removeEventListener("hashchange", follow);
  }, []);

  const placeOf = (c: Checked) => places.find((p) => p.href === c.placeHref) ?? here;
  const heard = Number(area) > 0 ? Number(area) : null;
  const mineName = heard !== null && heard === measured ? "내\u00a0방" : "본 방";
  /** 계약 자료에 담긴 것보다 넓은 방은 넓이를 견주지 않는다 */
  const within = (r: Room): Room => ({ ...r, area: r.area !== null && r.area <= areaMax ? r.area : null });
  const seen: Room = { place: here.name, ...money, area: heard };
  const room = within(seen);
  const atStart = same(money, start.money);
  // 견줄 동네를 고르지 않았으면 동네 이름 자리에 "-"를 적는다
  useEffect(() => {
    if (!ready) return;
    // AI가 말한 월세로 재는 동안에도 직접 넣은 돈을 적어 둔다
    const last = own ?? money, now = shareHash({ ...last, here: here.name, there: picked ?? "-" });
    remember(same(last, start.money) && here.name === start.here && picked === start.there ? "" : now);
    // 주소가 말하는 방과 다른 방을 재기 시작하면 주소를 지운다. 두면 다른 화면에 다녀올 때 그 방으로 돌아간다
    const shared = readShared(location.hash), asked = byName.get(new URLSearchParams(location.search).get("n") ?? "");
    if (shared ? shareHash(shared) === now : !asked || asked === here) return;
    history.replaceState(null, "", location.pathname);
    opened.current = "";
  }, [ready, money, own, here, picked]);
  const saved = notebook.rooms.find((r) => sameRoom(r, seen));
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

  // 재는 동안에는 앞서 잰 그림을 흐리게 남긴다
  const drawing = useRef({ mine, there });
  useEffect(() => { if (!waiting) drawing.current = { mine, there }; });
  const shown = waiting ? drawing.current : { mine, there };

  const near = contracts?.get(here.name);
  const check = near ? checkRoom(near, room) : atStart && here.name === start.here ? start.check : null;
  const checks = useMemo(
    () => new Map(contracts ? notebook.rooms.map((r) => [r.id, checkRoom(contracts.get(r.place)!, within(r))]) : []),
    [contracts, notebook],
  );

  function moveTo(place: RoomPlace) {
    setHere(place);
    setClaim(null);
    if (picked === place.name) setPicked(null);
  }
  function compare(name: string) {
    setPicked(name);
    setClaim(null);
  }
  function pay(next: Partial<Money>) {
    setPaid(({ money }) => ({ money: { ...money, ...next }, own: { ...money, ...next } }));
    if (measuring) setPicked(null);
    setClaim(null);
  }
  /** 보던 동네와 AI가 월세를 말한 동네를 그 월세로 다시 잰다. 한 번 더 누르면 직접 넣은 돈으로 돌아온다. 보증금은 말하지 않은 답이 많아 1,000만 원으로 둔다. */
  function measure(c: Checked) {
    const again = c.id === claim?.id;
    const next = again ? own ?? money : { ...money, deposit: 1000, rent: rentOf(c) };
    const at = placeOf(c).name;
    if (!again) setPicked(at === here.name ? null : at);
    setPaid({ money: next, own });
    setText({ deposit: String(next.deposit), rent: String(next.rent) });
    setClaim(again ? null : c);
  }
  /** 지우고 다시 쓰는 동안에는 마지막 숫자로 재고, 칸을 떠나면 그 숫자를 되돌려 적는다. 월세 0은 못 잰 까닭을 읽게 둔다. */
  function write(next: { deposit?: string; rent?: string }, done?: boolean) {
    if (done) return setText({ deposit: String(money.deposit), rent: noRent ? text.rent : String(money.rent) });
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

  const widerLine = heard === null ? null
    : room.area === null ? keep(`계약 자료에 ${areaMax}㎡보다 넓은 방이 없어서 견주지 않았어요.${heard > METRES ** 2 ? ` 그림도 한 변 ${METRES}m까지만 그려요.` : ""}`)
    : check?.kind === "share" && check.size ? keep(`같은 돈으로 계약된 ${here.name} 방 ${check.size.wider === check.size.n ? `${count(check.size.n)}이 모두` : `${count(check.size.n)} 중 ${josa(count(check.size.wider), "은", "는")}`} ${mineName}보다 넓어요. 점선은 ${here.name} 방의 보통 크기예요.`)
    : !contracts ? "계약을 받으면 몇 건이 더 넓은지 나와요."
    : `${here.name}에는 같은 돈으로 신고된 계약이 적어서 견주지 않았어요.`;

  function save() {
    if (saved) {
      document.getElementById(sheetId(saved.id))?.scrollIntoView();
      return document.getElementById(sheetId(saved.id))?.focus({ preventScroll: true });
    }
    change((n) => ({ ...n, seenWeek: week, rooms: [{ ...seen, id: Date.now().toString(36), fee: null, visit: null, done: [] }, ...n.rooms] }));
  }
  /** 잰 넓이를 칸에 넣고, 내 방이 든 그림으로 간다. */
  function hear(mine: number) {
    setArea(String(mine));
    setMeasured(mine);
    document.getElementById("room-drawing")!.scrollIntoView();
  }
  /** 고른 동네는 짧게, 목록에서는 이름을 다 보여 준다. */
  const option = ({ name }: RoomPlace) => <option key={name} value={name}>{name === here.name ? shortName(name) : name}</option>;
  // 두 동네가 왜 나왔는지. 직접 고른 동네는 말하지 않는다
  const rank = waiting ? null : rankOf(sizes.filter((r) => dongs.includes(r.name)), here.name);
  const reasons = waiting ? [] : [
    ...(!rank && here.name === start.here ? [`${josa(here.name, "은", "는")} AI가 가장 많이 말한 동네`] : []),
    ...(picked === null && there.room && there.room.area >= (mine.room?.area ?? 0) ? [`${josa(there.name, "은", "는")} ${others.some((r) => r.room && r.room.area > there.room!.area) ? `AI가 말한 곳 중 같은 돈 계약이 ${ENOUGH}건 이상이면서 ` : "AI가 말한 곳 중 같은 돈으로 "}방이 가장 넓은 동네`] : []),
  ];
  const why = reasons.length > 0 && `${reasons.join("고, ")}예요.`;
  const news = newsSince(since, weeks, notebook.rooms, (p) => byName.get(p)!.said);
  const told = claim ?? here.claim;
  const about = claim ? placeOf(claim) : here;
  const [byDong, byGu] = [true, false].map((yes) => picks.filter((c) => (c.range !== null && places.some((p) => p.href === c.placeHref && isDong(p.place))) === yes)) as [Checked[], Checked[]];
  const measuring = claim && byDong.includes(claim) ? claim : null;
  const noRent = text.rent !== "" && Number(text.rent) <= 0, tooBig = money.rent >= 1000 || money.deposit >= 100_000;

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
          <h1 className="lead">AI가 추천한 동네, 내 돈이면 몇 평일까?</h1>
          <p className="lead">{keep(`AI에게 자취하기 좋은 동네를 물었더니 답 ${sum(answers)}개 중 ${mine.said}개가 ${josa(here.name, "을", "를")} 말했어요.`)}{!waiting && (there.room?.area ?? 0) > (mine.room?.area ?? Infinity) && <> <span className="clause">{keep(`${there.said}개가 말한 ${shortName(there.name)} 방이 더 넓어요.`)}</span></>} <span className="clause">{noRent ? "월세가 있는 방만 재요." : tooBig ? "만 원 단위로 넣어 주세요." : measuring ? "숫자를 내 보증금과 월세로 바꿔 보세요." : "밑줄 친 숫자와 동네를 바꿔 보세요."}</span></p>
          <RoomSentence text={text} onText={write} money={money} onHouse={(house) => pay({ house })} here={noRent ? { ...mine, room: null } : mine} there={noRent ? { ...there, room: null } : there} waiting={noRent ? "안 쟀어요" : waiting && (file.state === "error" ? "아직 못 쟀어요" : "재고 있어요")}
            onHere={(name) => moveTo(byName.get(name)!)} onThere={compare} others={dongs.filter((n) => n !== here.name)}
            names={<>
              <optgroup label="AI가 월세를 말한 동네">{places.filter((p) => p.claim).map(option)}</optgroup>
              <optgroup label="AI가 추천한 동네">{places.filter((p) => !p.claim).map(option)}</optgroup>
            </>} />
        </div>
        <RoomDrawing waiting={waiting || noRent} here={shown.mine} there={shown.there} others={others} area={heard} areaName={mineName} onThere={compare}>
          <LayRoom again={heard !== null && heard === measured} money={money} here={mine} there={there} onArea={hear} />
          <p className="told-none">{widerLine ?? keep(`휴대폰 카메라로 지금 있는 방이 몇 평인지 재서 ${here.name} 방이랑 견줘요.`)}</p>
        </RoomDrawing>
        <div className="hero-result">
          {needsBook && file.state === "slow" && <SlowNotice>다 받으면 바로 재 볼게요.</SlowNotice>}
          {needsBook && file.state === "error" && <ErrorNotice onRetry={load}>넣은 숫자와 적어 둔 방은 그대로 있어요.</ErrorNotice>}
          <p className="result" aria-live="polite">{noRent ? keep(`월세가 있는 방만 재요. 아직 월세 ${won(money.rent)}으로 잰 크기예요.`) : tooBig ? "만 원 단위로 넣어 주세요. 월세 68만 원이면 68이에요." : waiting ? (file.state === "error" ? "계약을 받으면 방 크기가 나와요." : "신고된 계약에서 같은 돈으로 빌린 방을 찾고 있어요.") : units(keep(sizeLine(mine, there, heard !== null)))}</p>
          {!waiting && check?.kind === "share" && check.same && <p className="read"><b>{keep(`${here.name} ${HOUSE_NAMES[check.same.house]} 계약 ${count(check.same.n)}을 모두 보면 이\u00a0월세보다 싼 계약은 ${percent(check.same.share)}예요.`)}</b></p>}
          {rank && <p className="read">{keep(rankLine(here.name, rank, here.name === start.here))}</p>}
          <div className="keep">
            <button type="button" className="pick" disabled={noRent} onClick={save}>{saved ? "적어 둔 종이 보기" : "이 방 적어 두기"}</button>
            <SendRooms key={shareHash({ ...money, here: here.name, there: there.name })} blocked={noRent} money={money} here={mine} there={there} from={`서울에서 ${contracted} 맺고 신고한 계약의 가운데 값. ${SITE_NAME}`} />
          </div>
          {byDong.length > 0 && (
            <div role="group" aria-labelledby="told-title" onPointerEnter={() => void load()}>
              <h2 className="told-title" id="told-title">{byDong[0]!.week === week ? "AI가 말한 월세로 재 보기" : keep(`AI가 ${dayName(byDong[0]!.week)} 주에 말한 월세로 재 보기`)}</h2>
              <ul className="picks told">
                {byDong.map((c) => (
                  <li key={c.id}><button type="button" className="pick" aria-pressed={c.id === claim?.id} onClick={() => measure(c)}>{c.placeName} {c.said}</button></li>
                ))}
              </ul>
            </div>
          )}
          {measuring ? <>
            <p className="read">{keep(`지금은 AI가 말한 ${measuring.placeName} ${measuring.said}${rentOf(measuring) > measuring.range!.from ? `의 가운데인 ${won(rentOf(measuring))}` : ""}으로 재고 있어요.`)}</p>
            <GenRankSource week={measuring.week} model={measuring.model} question={Q_JACHI} />
          </> : why && <p className="read">{keep(why)}</p>}
          <p className="note" role="status">
            {!saved ? (measuring && own && !same(own, money) ? "눌린 단추를 한 번 더 누르면 먼저 재던 돈으로 돌아와요." : null)
              : kept ? "적어 뒀어요. 이 기기에만 남아요. 새 답이 나온 뒤에 다시 열면 이 동네를 말한 답이 늘었는지 맨 위에서 알려 줘요."
              : "이 브라우저가 저장을 막고 있어서 화면을 닫으면 사라져요. 종이를 인쇄하거나 글로 복사해 두세요."}
          </p>
        </div>
        <div className="hero-from">
          {children}
          <p className="read">{keep(asked)} <a className="clause" href="/ask">AI가 살펴보라고 한 것</a></p>
          {next && <p className="read">{keep(`AI의 ${next}`)}</p>}
          <details className="fold">
            <summary>어떤 계약과 답으로 쟀나요</summary>
            <p className="note">{keep(`보증금을 1,000만 원으로 맞춘 월세가 ${NEAR}만 원 안쪽으로 차이 나는 ${HOUSE_NAMES[money.house]} 계약을 같은 돈으로 봤어요. ${basis}`)} 넣은 숫자는 서버로 보내지 않아요. <a href="/how#size">재는 방법</a></p>
            <p className="note">{keep(`AI 답은 ${weeks.length}주 동안 모은 ${sum(answers)}개예요.`)}</p>
            <GenRankSource since={weeks.at(-1)} week={week} question={Q_JACHI} />
          </details>
        </div>
      </div>

      <div className="in heard">
        <div>
        <div className="field">
          <label htmlFor="room-area">본 방 넓이를 들었다면 (㎡)</label>
          <input id="room-area" type="number" inputMode="decimal" min={1} max={areaMax} step="any" value={area} onChange={(e) => setArea(e.target.value)} />
        </div>
        <p>
          {widerLine ?? "넣으면 빨간 방이 본 방으로 바뀌고, 같은 돈으로 계약된 방 중 몇 건이 더 넓은지 나와요."}
        </p>
        </div>
      </div>

      <section className="price">
        <div className="in section">
          <h2>{claim ? keep(`AI가 말한 ${claim.placeName} ${claim.said}`) : check?.kind === "share" ? keep(`${here.name} 계약의 ${percent(check.share)}가 이 월세보다 싸요`) : check ? `${here.name} 계약이 ${count(check.n)}이라 비율은 안 냈어요` : "이 월세가 비싼지 대 보기"}</h2>
        </div>
        <Tape key={claim?.id ?? here.name} hist={onTape.hist} mark={onTape.mark} summary={onTape.result} />
        <div className="in">
          <p className="price-result">{keep(onTape.result)}</p>
          <p className="read">{keep(onTape.detail)}{claim && ` ${keep(countedBy(claim.verdict))}`}</p>
          <div className="asked">
            <p>“사회초년생이 자취하기 좋은 동네 추천해 줘”{"\u2060라고 물었더니"}</p>
            <Answer here={about} claim={told} weeks={weeks} />
          </div>
          {byGu.length > 0 && <details className="fold">
          <summary>AI가 말한 다른 월세 {byGu.length}가지도 줄자에 올려 보기</summary>
          <GenRankSource week={byGu[0]!.week} question={Q_JACHI} />
          {[{ title: "구간으로 말한 곳", said: byGu.filter(isBand) }, { title: "한 금액으로 말한 곳", said: byGu.filter((c) => !isBand(c)) }].filter(({ said }) => said.length > 0).map(({ title, said }) => (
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
          </details>}
        </div>
      </section>
      <RoomPaper rooms={notebook.rooms} kept={kept} checks={checks} contracted={contracted} change={change} />
    </>
  );
}

function Answer({ here, claim, weeks }: { here: RoomPlace; claim: Checked | null; weeks: string[] }) {
  if (claim) return <><blockquote className="quote read">“{keep(claim.quote)}”</blockquote><GenRankSource week={claim.week} model={claim.model} question={Q_JACHI} entity={here.entity} /></>;
  if (here.sentence) return <><blockquote className="quote read">“{keep(here.sentence.text)}”</blockquote><GenRankSource week={here.sentence.week} model={here.sentence.model} question={Q_JACHI} entity={here.entity} /></>;
  return <><p className="quote read">AI가 {josa(here.name, "을", "를")} 추천했지만 따로 설명한 문장은 없어요.</p><GenRankSource week={weeks[here.said.findIndex((n) => n > 0)]!} question={Q_JACHI} entity={here.entity} /></>;
}
