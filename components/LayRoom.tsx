"use client";

import { useEffect, useRef, useState } from "react";
import { fonts } from "../lib/card.ts";
import { cover, drawLaid, paintRoom, type Laid, type View } from "../lib/lay-draw.ts";
import { type Axes, BEHIND, eyeHeight, focalLength, groundDistance, heading, rotation } from "../lib/lay.ts";
import { LAY_HASH } from "../lib/site-info.ts";
import { shareHash, type Money, type SizeRow } from "../lib/size.ts";
import { depthLine, keep, metres, pyeong, shortName } from "../lib/words.ts";
import { sendPicture, type Sent, SentPicture, units } from "./RoomSize.tsx";

const TROUBLES = {
  inApp: "카카오톡 같은 앱 안에서는 카메라를 못 쓸 때가 있어요. 이 주소를 사파리나 크롬으로 열어 주세요.",
  insecure: "주소가 https로 시작해야 카메라를 쓸 수 있어요.",
  denied: "카메라를 허용하지 않아서 비출 수 없어요. 브라우저 설정에서 이 사이트의 카메라를 허용해 주세요.",
  none: "쓸 수 있는 카메라를 찾지 못했어요. 다른 앱이 카메라를 쓰고 있으면 끄고 다시 눌러 주세요.",
  tiltDenied: "기울기 센서를 허용하지 않아서 바닥을 찾을 수 없어요. 브라우저를 완전히 닫았다가 열거나, 사이트 설정에서 동작 센서를 허용해 주세요.",
  noTilt: "이 기기는 기울기를 알려 주지 않아서 바닥을 찾을 수 없어요.",
};
type Trouble = keyof typeof TROUBLES;
/** 등 댄 벽에서 맞은편 벽까지 찍은 거리(m). 첫 번째가 깊이, 옆으로 돌아서 찍은 두 번째가 너비다. */
type Marks = [] | [depth: number] | [depth: number, width: number];
/** 이보다 가까우면 방의 벽이 아니라 발밑을 찍은 것으로 본다(m). */
const CLOSEST = 1;
type Step =
  | { at: "closed" }
  | { at: "ready"; trouble: Trouble | null }
  /** 카메라와 센서를 써도 되는지 묻는 동안 */
  | { at: "opening" }
  | { at: "live"; stream: MediaStream; marks: Marks; shot: Sent | "failed" | null }
  | { at: "drawn"; by: "hand" | "tilt" };

const byTouch = () => matchMedia("(pointer: coarse)").matches;
const stop = (stream: MediaStream) => stream.getTracks().forEach((track) => track.stop());
const inApp = (why: Trouble): Trouble => (/KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|\bLine\//i.test(navigator.userAgent) ? "inApp" : why);

/** 아이폰은 단추를 누른 바로 그때 물어야 센서를 쓰게 해 준다. 묻지 않는 기기는 그냥 된다. */
async function askTilt(): Promise<boolean> {
  const Tilt = window.DeviceOrientationEvent as (typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> }) | undefined;
  return !Tilt?.requestPermission || (await Tilt.requestPermission().catch(() => "denied")) === "granted";
}
async function openCamera(tilt: Promise<boolean>): Promise<MediaStream | Trouble> {
  if (!isSecureContext) return inApp("insecure");
  if (!(await tilt)) return inApp("tiltDenied");
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } } });
  } catch (e) {
    return inApp((e as Error).name === "NotAllowedError" ? "denied" : "none");
  }
}

type Pose = { axes: Axes; front: number };
/** 손으로 둘러볼 때. turn은 오른쪽으로, down은 아래로 돌린 각도(도) */
const lookBy = ({ turn, down }: { turn: number; down: number }): Pose => ({ axes: rotation(-turn, 90 - down, 0), front: 0 });
const KEYS: Record<string, [right: number, down: number]> = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] };

/** 같은 돈으로 계약된 방을 지금 선 바닥에 실제 크기로 깔아 본다. 카메라 화면은 기기 밖으로 나가지 않는다. */
export function LayRoom({ money, here, there, onArea }: { money: Money; here: SizeRow; there: SizeRow; onArea: (area: number) => void }) {
  const [step, setStep] = useState<Step>({ at: "closed" });
  const [picked, setPicked] = useState("");
  const [tall, setTall] = useState("165");
  /** 등 댄 벽에서 조준점이 닿은 바닥까지(m). 0.1m씩만 바뀌어서 화면을 자주 다시 쓰지 않는다. */
  const [aim, setAim] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const tools = useRef<HTMLDivElement>(null);
  const pose = useRef<Pose | null>(null);
  const hand = useRef({ turn: 0, down: 10 });
  const grip = useRef({ x: 0, y: 0 });
  /** 허락을 기다리는 사이에 닫거나 다른 단추를 눌렀는지 알아내는 번호 */
  const asked = useRef(0);

  const rooms: Laid[] = [here, there].flatMap((r) => (r.room ? [{ name: shortName(r.name), area: r.room.area }] : []));
  const room = rooms.find((r) => r.name === picked) ?? rooms[0];
  const eye = eyeHeight(Number(tall) >= 100 && Number(tall) <= 220 ? Number(tall) : 165);
  const live = step.at === "live", drawn = step.at === "drawn";
  const stream = live ? step.stream : null;
  const mark = live ? step.marks.at(-1) : undefined;

  useEffect(() => () => { asked.current++; }, []);
  useEffect(() => {
    if (!stream) return;
    video.current!.srcObject = stream;
    // 전화가 오거나 다른 앱이 카메라를 가져가면 화면이 멈춘 채 거리만 바뀐다
    stream.getVideoTracks()[0]!.onended = () => setStep({ at: "ready", trouble: "none" });
    return () => stop(stream);
  }, [stream]);

  useEffect(() => {
    if (!live && !drawn) return;
    let felt = false;
    // 옆으로 긴 PC 화면은 위아래가 좁아서, 더 숙여야 바닥이 반을 채운다
    hand.current = { turn: 0, down: byTouch() ? 10 : 24 };
    pose.current = drawn ? lookBy(hand.current) : null;
    const tilt = ({ alpha, beta, gamma }: DeviceOrientationEvent) => {
      if (beta === null || gamma === null) return;
      const axes = rotation(alpha ?? 0, beta, gamma);
      pose.current = { axes, front: felt ? pose.current!.front : heading(axes) };
      if (!felt && drawn) setStep({ at: "drawn", by: "tilt" });
      felt = true;
    };
    // 책상에 놓인 노트북도 기울기를 알려 주는 것이 있어서, 그린 방에서는 손에 드는 기기만 듣는다
    if (live || byTouch()) addEventListener("deviceorientation", tilt);
    const quiet = setTimeout(() => { if (live && !felt) setStep({ at: "ready", trouble: inApp("noTilt") }); }, 1500);
    canvas.current!.focus();
    return () => {
      removeEventListener("deviceorientation", tilt);
      clearTimeout(quiet);
    };
  }, [step.at]);

  useEffect(() => {
    if ((!live && !drawn) || !room) return;
    const board = canvas.current!, g = board.getContext("2d")!, face = fonts().title;
    let frame = 0;
    const draw = () => {
      frame = requestAnimationFrame(draw);
      const width = Math.round(board.clientWidth * devicePixelRatio), height = Math.round(board.clientHeight * devicePixelRatio);
      if (board.width !== width || board.height !== height) Object.assign(board, { width, height });
      g.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
      g.clearRect(0, 0, board.clientWidth, board.clientHeight);
      const view = sight();
      if (!view) return;
      paintRoom(g, view, room, live ? "live" : "drawn", mark, face);
      const reach = live ? groundDistance(view.axes, eye) : null;
      setAim(reach === null ? null : Math.round((reach + BEHIND) * 10) / 10);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [step.at, mark, room?.name, room?.area, eye]);

  /** 지금 화면에 보이는 대로. 센서 값이 아직 없거나, 화면이 바뀌어 캔버스가 막 사라졌으면 null이다. */
  function sight(): View | null {
    if (!pose.current || !canvas.current) return null;
    const { clientWidth: w, clientHeight: h } = canvas.current, v = video.current;
    // 그린 방은 옆벽까지 보이게 카메라보다 넓게 본다
    const focal = v ? focalLength(Math.max(v.videoWidth || 9, v.videoHeight || 16) * cover(w, h, v)) : Math.max(w, h) / 2;
    return { ...pose.current, w, h, focal, eye, clear: tools.current ? tools.current.offsetTop + tools.current.offsetHeight : 0, aimed: live };
  }
  /** 지금 보는 쪽을 정면으로 잡는다. */
  function setFront() {
    if (pose.current) pose.current.front = heading(pose.current.axes);
  }
  function lookAround(right: number, down: number) {
    const now = hand.current;
    hand.current = { turn: now.turn + right, down: Math.max(-60, Math.min(80, now.down + down)) };
    pose.current = lookBy(hand.current);
  }

  function hold(e: React.PointerEvent) {
    e.currentTarget.setPointerCapture(e.pointerId);
    grip.current = { x: e.clientX, y: e.clientY };
  }
  function drag(e: React.PointerEvent) {
    if (!e.buttons || !e.isPrimary) return;
    // 그린 방의 초점 거리는 긴 쪽의 반이라, 화면 가운데의 1px이 이만큼(도)이다
    const degrees = 360 / Math.PI / Math.max(e.currentTarget.clientWidth, e.currentTarget.clientHeight);
    lookAround((grip.current.x - e.clientX) * degrees, (grip.current.y - e.clientY) * degrees);
    grip.current = { x: e.clientX, y: e.clientY };
  }
  function turnByKey(e: React.KeyboardEvent) {
    const by = KEYS[e.key];
    if (!by) return;
    e.preventDefault();
    lookAround(...by);
  }

  async function shine() {
    const tilt = askTilt(), turn = ++asked.current;
    setStep({ at: "opening" });
    const opened = await openCamera(tilt);
    if (typeof opened === "string") {
      if (asked.current === turn) setStep({ at: "ready", trouble: opened });
    } else if (asked.current === turn) setStep({ at: "live", stream: opened, marks: [], shot: null });
    else stop(opened);
  }
  async function standInDrawn() {
    const tilt = askTilt(), turn = ++asked.current;
    await tilt;
    if (asked.current === turn) setStep({ at: "drawn", by: "hand" });
  }
  async function send() {
    const view = sight();
    if (!live || !room || !view) return;
    const shown = (shot: Sent | "failed" | null) => setStep((now) => (now.at === "live" ? { ...now, shot } : now));
    const link = `${location.origin}/${shareHash({ ...money, here: here.name, there: there.name })}`;
    try {
      const blob = await drawLaid(video.current!, { ...view, clear: 0, aimed: false }, room, mark, money);
      shown(await sendPicture(blob, `${room.name} 방 깔아 보기.png`, `${room.name} ${room.area}㎡ 방을 내 방에 깔아 봤어. 네 방에도 깔아 봐.\n${link}`));
    } catch {
      shown("failed");
    }
  }

  function open() {
    dialog.current!.showModal();
    setStep(byTouch() ? { at: "ready", trouble: null } : { at: "drawn", by: "hand" });
  }
  // 다른 화면의 "휴대폰으로 방 재 보기"가 이 주소로 온다. 새로 고칠 때 또 열리지 않게 주소에서 지운다
  useEffect(() => {
    if (location.hash !== LAY_HASH || !room) return;
    history.replaceState(history.state, "", location.pathname + location.search);
    open();
  }, []);

  const close = <button type="button" className="pick shut" onClick={() => dialog.current!.close()}>닫기</button>;
  const byHand = step.at === "drawn" && step.by === "hand";
  return (
    <>
      <button type="button" className="pick main" disabled={!room} onClick={open}>내 방에 깔아 보기</button>
      <dialog ref={dialog} className="lay" aria-label="내 방에 깔아 보기" onClose={() => { asked.current++; setStep({ at: "closed" }); }}>
        {room && (step.at === "ready" || step.at === "opening") && <>
          <Peek room={room} eye={eye} />
          {close}
          <div className="lay-pad">
            <Ready name={room.name} opening={step.at === "opening"} trouble={step.at === "ready" ? step.trouble : null} tall={tall} onTall={setTall} onCamera={shine} onDrawn={standInDrawn} />
          </div>
        </>}
        {room && (live || drawn) && <>
          <div className="lay-stage">
            {live && <video ref={video} playsInline muted autoPlay />}
            <canvas ref={canvas} role="img" tabIndex={drawn ? 0 : -1} aria-label={live ? `카메라에 비친 바닥에 깐 ${room.name} 방` : `눈높이에서 본 ${room.name} 방.${byTouch() ? "" : " 화살표 키로 둘러봐요."}`}
              onClick={byHand ? undefined : setFront} onPointerDown={byHand ? hold : undefined} onPointerMove={byHand ? drag : undefined} onKeyDown={byHand ? turnByKey : undefined} />
            {live && <p className="lay-aim">{aim === null ? "조금 더 숙여요" : aim < CLOSEST ? "조금 더 올려요" : metres(aim)}</p>}
            {/* shortcut: 눕힌 화면의 각도는 바로잡지 않고 세워 달라고만 한다, 눕혀 쓰려는 사람이 있으면 screen.orientation.angle만큼 돌린다 */}
            <p className="lay-upright">휴대폰을 세워 주세요</p>
            <div className="lay-top" ref={tools}>
              <div role="group" aria-label="깔아 볼 방">
                {rooms.map((r) => <button key={r.name} type="button" className="pick" aria-pressed={r === room} onClick={() => setPicked(r.name)}>{keep(`${r.name} ${r.area}㎡`)}</button>)}
              </div>
              {close}
              {!byHand && !mark && <p>화면을 누르면 지금 보는 쪽이 정면이 돼요</p>}
            </div>
          </div>
          <div className="lay-foot">
            {!live ? <Stood room={room} other={rooms.find((r) => r !== room)} byHand={byHand} />
              : step.shot && step.shot !== "failed" ? (
                <div className="sent" role="status">
                  <SentPicture sent={step.shot} alt={step.shot.text.split("\n")[0]!} />
                  <button type="button" className="pick" onClick={() => setStep({ ...step, shot: null })}>다시 비추기</button>
                </div>
              ) : <>
                <Measured room={room} marks={step.marks} aim={aim} onMarks={(marks) => { setFront(); setStep({ ...step, marks }); }} onSend={send} onUse={(area) => { dialog.current!.close(); onArea(area); }} />
                {step.shot && <p role="alert">이 브라우저에서는 그림을 만들지 못했어요.</p>}
              </>}
          </div>
        </>}
      </dialog>
    </>
  );
}

/** 카메라를 켜기 전에 무엇이 깔리는지 보여 주는 그림 */
function Peek({ room, eye }: { room: Laid; eye: number }) {
  const board = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const { clientWidth: w, clientHeight: h } = board.current!, g = board.current!.getContext("2d")!;
    Object.assign(board.current!, { width: w * devicePixelRatio, height: h * devicePixelRatio });
    g.scale(devicePixelRatio, devicePixelRatio);
    paintRoom(g, { ...lookBy({ turn: 0, down: 14 }), w, h, focal: Math.max(w, h) / 2, eye, clear: 0, aimed: false }, room, "drawn", undefined, fonts().title);
  }, [room.name, room.area, eye]);
  return <canvas ref={board} className="lay-peek" aria-hidden="true" />;
}

function Ready({ name, opening, trouble, tall, onTall, onCamera, onDrawn }: { name: string; opening: boolean; trouble: Trouble | null; tall: string; onTall: (tall: string) => void; onCamera: () => void; onDrawn: () => void }) {
  const box = useRef<HTMLInputElement>(null);
  return (
    <>
      <h2>{keep(`지금 있는 방에 ${name} 방을 깔아 봐요`)}</h2>
      <ol>
        <li>벽에 등을 붙이고 서요.</li>
        <li>휴대폰을 눈앞에 들고 맞은편 바닥을 비춰요.</li>
        <li>{keep("벽 아래를 두 번 찍으면 지금 있는 방의 넓이도 나와요.")}</li>
      </ol>
      <div className="field">
        <label htmlFor="lay-tall">내 키 (cm)</label>
        <input id="lay-tall" ref={box} type="number" inputMode="decimal" min={100} max={220} step="any" required disabled={opening} value={tall} onFocus={(e) => e.target.select()} onChange={(e) => onTall(e.target.value)} />
      </div>
      {trouble && <p className="notice" role="alert">{TROUBLES[trouble]}</p>}
      <button type="button" className={trouble ? "pick" : "pick main"} disabled={opening} onClick={() => box.current!.reportValidity() && onCamera()}>{opening ? "카메라를 켜고 있어요" : trouble ? "카메라 다시 켜 보기" : "카메라로 비춰 보기"}</button>
      <button type="button" className={trouble ? "pick main" : "text-button"} onClick={() => box.current!.reportValidity() && onDrawn()}>카메라 없이 그린 방에서 보기</button>
      <p className="note">카메라 화면은 이 기기 밖으로 나가지 않아요.</p>
    </>
  );
}

/** 카메라로 비추는 동안의 말과 단추. 깊이를 찍고, 옆으로 돌아서 너비를 찍으면 넓이가 나온다. */
function Measured({ room: { name, area }, marks, aim, onMarks, onSend, onUse }: { room: Laid; marks: Marks; aim: number | null; onMarks: (marks: Marks) => void; onSend: () => void; onUse: (area: number) => void }) {
  const side = Math.sqrt(area), blocked = aim === null || aim < CLOSEST;
  const mine = marks.length === 2 ? Math.round(marks[0] * marks[1]) : 0;
  const [say, more] = marks.length === 0 ? [`빨간 바닥이 ${name} 방이에요`, `${area}㎡를 한 변 ${metres(side)} 정사각형으로 깔았어요. 맞은편 벽 아래에 동그라미를 맞추고 찍어 보세요.`]
    : marks.length === 1 ? [depthLine(name, side, "내 방", marks[0]), `내 방 ${metres(marks[0])}, ${name} ${metres(side)}예요. 옆 벽에 등을 대고 맞은편 벽도 찍으면 넓이가 나와요.`]
    : [`내 방은 약 ${mine}㎡(${pyeong(mine)})`, `찍은 ${metres(marks[0])}와 ${metres(marks[1])}를 곱한 어림값이에요. ${name} 방은 ${area}㎡예요.`];
  return (
    <>
      <p className="lay-say" role="status">{units(keep(say))}</p>
      <p>{keep(more)}</p>
      {marks.length === 0 ? <button type="button" className="pick main" disabled={blocked} onClick={() => onMarks([aim!])}>맞은편 벽 아래를 찍기</button>
        : marks.length === 1 ? <button type="button" className="pick main" disabled={blocked} onClick={() => onMarks([marks[0], aim!])}>옆쪽 벽도 찍기</button>
        : <button type="button" className="pick main" onClick={() => onUse(mine)}>이 넓이로 견주기</button>}
      <div className="lay-row">
        {marks.length > 0 && <button type="button" className="pick" onClick={() => onMarks([])}>다시 찍기</button>}
        <button type="button" className="pick" onClick={onSend}>사진 보내기</button>
      </div>
    </>
  );
}

/** 카메라 없이 그린 방에 서 있을 때의 말 */
function Stood({ room: { name, area }, other, byHand }: { room: Laid; other: Laid | undefined; byHand: boolean }) {
  const side = Math.sqrt(area);
  return (
    <>
      <p className="lay-say" role="status">{other ? depthLine(name, side, `${other.name} 방`, Math.sqrt(other.area)) : `${name} 방에 서서 본 눈높이예요`}</p>
      <p>{keep(`${area}㎡를 한 변 ${metres(side)} 정사각형으로 그렸어요. ${byHand ? (byTouch() ? "끌어서 둘러봐요." : "끌거나 화살표 키로 둘러봐요.") : "휴대폰을 눈앞에 들고 둘러봐요."}`)}</p>
      {/* shortcut: 처음 화면의 주소만 담은 그림이다, 넣은 돈까지 넘겨야 하면 QR을 그 자리에서 그린다 */}
      {byHand && !byTouch() && <p className="lay-qr"><img src="/qr.svg" alt="rent-reality-check-rosy.vercel.app 주소가 담긴 QR 코드" width={112} height={112} /><span>{keep("지금 있는 방 바닥에 깔려면 휴대폰 카메라로 이 QR을 찍고, 열린 화면에서 “내 방에 깔아 보기”를 누르세요.")}</span></p>}
    </>
  );
}
