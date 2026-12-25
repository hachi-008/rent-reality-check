"use client";

import { useEffect, useRef, useState } from "react";
import { fonts } from "../lib/card.ts";
import { cover, drawLaid, paintRoom, type Laid, type View } from "../lib/lay-draw.ts";
import { type Axes, BEHIND, CEILING, farWall, focalLength, heading, rotation, sideWall, slope, STANDING } from "../lib/lay.ts";
import { LAY_HASH } from "../lib/site-info.ts";
import { shareHash, type Money, type SizeRow } from "../lib/size.ts";
import { depthLine, keep, metres, pyeong, shortName } from "../lib/words.ts";
import { sendPicture, type Sent, SentPicture } from "./RoomSize.tsx";

const TROUBLES = {
  inApp: "카카오톡 같은 앱 안에서는 카메라를 못 쓸 때가 있어요. 이 주소를 사파리나 크롬으로 열어 주세요.",
  insecure: "주소가 https로 시작해야 카메라를 쓸 수 있어요.",
  denied: "카메라를 허용하지 않아서 비출 수 없어요. 브라우저 설정에서 이 사이트의 카메라를 허용해 주세요.",
  none: "쓸 수 있는 카메라를 찾지 못했어요. 다른 앱이 카메라를 쓰고 있으면 끄고 다시 눌러 주세요.",
  tiltDenied: "기울기 센서를 허용하지 않아서 잴 수 없어요. 브라우저를 완전히 닫았다가 열거나, 사이트 설정에서 동작 센서를 허용해 주세요.",
  noTilt: "이 기기는 기울기를 알려 주지 않아서 잴 수 없어요.",
};
type Trouble = keyof typeof TROUBLES;
type Step =
  | { at: "closed" }
  | { at: "ready"; trouble: Trouble | null }
  /** 카메라와 센서를 써도 되는지 묻는 동안 */
  | { at: "opening" }
  /** taps는 맞은편 벽의 바닥 선, 천장 선, 옆으로 옮겨 본 벽의 천장 선을 차례로 겨눈 기울기. laid면 재고 나서 방을 겹쳐 보는 중이다. */
  | { at: "live"; stream: MediaStream; taps: number[]; laid: boolean; shot: Sent | "failed" | null }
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
export function LayRoom({ again, money, here, there, onArea }: { /** 이미 잰 방이 그림에 있는지 */ again: boolean; money: Money; here: SizeRow; there: SizeRow; onArea: (area: number) => void }) {
  const [step, setStep] = useState<Step>({ at: "closed" });
  const [picked, setPicked] = useState("");
  const [high, setHigh] = useState(String(CEILING));
  /** 노란 줄에 붙은 말과, 지금 눌러도 되는지 */
  const [aim, setAim] = useState({ ok: false, say: "" });
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const tools = useRef<HTMLDivElement>(null);
  const pose = useRef<Pose | null>(null);
  /** 조금 전까지의 기울기와 그 시각(ms) */
  const slopes = useRef<[at: number, slope: number][]>([]);
  const hand = useRef({ turn: 0, down: 10 });
  const grip = useRef({ x: 0, y: 0 });
  /** 허락을 기다리는 사이에 닫거나 다른 단추를 눌렀는지 알아내는 번호 */
  const asked = useRef(0);

  const rooms: Laid[] = [here, there].flatMap((r) => (r.room ? [{ name: shortName(r.name), area: r.room.area }] : []));
  const room = rooms.find((r) => r.name === picked) ?? rooms[0];
  const live = step.at === "live", drawn = step.at === "drawn";
  const stream = live ? step.stream : null;
  const measured = live ? measure(step.taps, Number(high) >= 1.8 && Number(high) <= 5 ? Number(high) : CEILING) : null;
  const laid = live && step.laid, eye = laid ? measured!.held! : STANDING, mark = laid ? measured!.width! : undefined;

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
    slopes.current = [];
    const tilt = ({ alpha, beta, gamma }: DeviceOrientationEvent) => {
      if (beta === null || gamma === null) return;
      const axes = rotation(alpha ?? 0, beta, gamma);
      pose.current = { axes, front: felt ? pose.current!.front : heading(axes) };
      slopes.current = [...slopes.current.slice(-60), [performance.now(), slope(axes)]];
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
      if (!live || laid) return paintRoom(g, view, room, live ? "live" : "drawn", mark, face);
      const next = measured!.aim(slope(view.axes));
      setAim((now) => (now.ok === next.ok && now.say === next.say ? now : next));
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [step.at, laid, live && step.taps.length, high, room?.name, room?.area]);

  /** 지금 화면에 보이는 대로. 센서 값이 아직 없거나, 화면이 바뀌어 캔버스가 막 사라졌으면 null이다. */
  function sight(): View | null {
    if (!pose.current || !canvas.current) return null;
    const { clientWidth: w, clientHeight: h } = canvas.current, v = video.current;
    // 그린 방은 옆벽까지 보이게 카메라보다 넓게 본다
    const focal = v ? focalLength(Math.max(v.videoWidth || 9, v.videoHeight || 16) * cover(w, h, v)) : Math.max(w, h) / 2;
    return { ...pose.current, w, h, focal, eye, clear: tools.current ? tools.current.offsetTop + tools.current.offsetHeight : 0 };
  }
  /** 지금 보는 쪽을 정면으로 잡는다. */
  function setFront() {
    if (pose.current) pose.current.front = heading(pose.current.axes);
  }
  /** 누르는 순간 손이 흔들려서, 누르기 조금 전에 멈춰 있던 동안의 가운데 값을 쓴다. */
  function tap() {
    if (!live || !pose.current) return;
    const now = performance.now(), still = slopes.current.filter(([at]) => at > now - 600 && at < now - 120).map(([, s]) => s).sort((a, b) => a - b);
    setStep({ ...step, taps: [...step.taps, still[still.length >> 1] ?? slope(pose.current.axes)] });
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
    } else if (asked.current === turn) setStep({ at: "live", stream: opened, taps: [], laid: false, shot: null });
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
      const blob = await drawLaid(video.current!, { ...view, clear: 0 }, room, mark, money);
      shown(await sendPicture(blob, `${room.name} 방 겹쳐 보기.png`, `${room.name} ${pyeong(room.area)} 방을 내 방에 겹쳐 봤어. 네 방도 재 봐.\n${link}`));
    } catch {
      shown("failed");
    }
  }

  function open() {
    dialog.current!.showModal();
    setStep(byTouch() ? { at: "ready", trouble: null } : { at: "drawn", by: "hand" });
  }
  // 다른 화면의 "내 방 크기 재기"가 이 주소로 온다. 새로 고칠 때 또 열리지 않게 주소에서 지운다
  useEffect(() => {
    if (location.hash !== LAY_HASH || !room) return;
    history.replaceState(history.state, "", location.pathname + location.search);
    open();
  }, []);

  const close = <button type="button" className="pick shut" onClick={() => dialog.current!.close()}>닫기</button>;
  const byHand = step.at === "drawn" && step.by === "hand";
  return (
    <>
      <button type="button" className="pick main" disabled={!room} onClick={open}>{again ? "지금 있는 방 다시 재기" : "지금 있는 방이랑 비교하기"}</button>
      <dialog ref={dialog} className="lay" aria-label="지금 있는 방 재기" onClose={() => { asked.current++; setStep({ at: "closed" }); }}>
        {room && (step.at === "ready" || step.at === "opening") && <>
          {close}
          <div className="lay-pad">
            <Ready name={room.name} opening={step.at === "opening"} trouble={step.at === "ready" ? step.trouble : null} onCamera={shine} onDrawn={standInDrawn} />
          </div>
        </>}
        {room && (live || drawn) && <>
          <div className="lay-stage">
            {live && <video ref={video} playsInline muted autoPlay />}
            <canvas ref={canvas} role="img" tabIndex={drawn ? 0 : -1} aria-label={live ? `${laid ? `카메라에 비친 바닥에 겹친 ${room.name} 방` : "방을 재는 카메라 화면"}` : `눈높이에서 본 ${room.name} 방.${byTouch() ? "" : " 화살표 키로 둘러봐요."}`}
              onClick={byHand || (live && !laid) ? undefined : setFront} onPointerDown={byHand ? hold : undefined} onPointerMove={byHand ? drag : undefined} onKeyDown={byHand ? turnByKey : undefined} />
            {live && !laid && !measured!.width && <p className="lay-aim">{aim.say}</p>}
            {/* shortcut: 눕힌 화면의 각도는 바로잡지 않고 세워 달라고만 한다, 눕혀 쓰려는 사람이 있으면 screen.orientation.angle만큼 돌린다 */}
            <p className="lay-upright">휴대폰을 세워 주세요</p>
            <div className="lay-top" ref={tools}>
              <div role="group" aria-label="겹쳐 볼 방">
                {(!live || laid) && rooms.map((r) => <button key={r.name} type="button" className="pick" aria-pressed={r === room} onClick={() => setPicked(r.name)}>{keep(`${r.name} ${pyeong(r.area)}`)}</button>)}
              </div>
              {close}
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
                <Measured room={room} money={money} at={step.taps.length} {...measured!} laid={laid} ready={aim.ok} high={high} onHigh={setHigh} onTap={tap} onAgain={() => setStep({ ...step, taps: [], laid: false })}
                  onLay={() => { setFront(); setStep({ ...step, laid: true }); }} onSend={send} onUse={(area) => { dialog.current!.close(); onArea(area); }} />
                {step.shot && <p role="alert">이 브라우저에서는 그림을 만들지 못했어요.</p>}
              </>}
          </div>
        </>}
      </dialog>
    </>
  );
}

/** 겨눈 기울기로 낸 깊이와 너비(m), 휴대폰을 든 높이, 그리고 지금 겨눈 곳에 할 말 */
function measure([floor, ceiling, across]: number[], high: number) {
  const far = floor !== undefined && ceiling !== undefined ? farWall(floor, ceiling, high) : null;
  const side = far && across !== undefined ? sideWall(across, far.held, high) : null;
  const near = (away: number | null) => (away === null ? { ok: false, say: "천장 선에 맞추세요" } : { ok: true, say: `벽까지 ${metres(away + BEHIND)}` });
  return {
    depth: far && far.away + BEHIND, held: far?.held, width: side && side + BEHIND,
    aim: (now: number) => floor === undefined ? (now < -0.06 ? { ok: true, say: "바닥 선" } : { ok: false, say: "아래로 기울이세요" })
      : now < 0.03 ? { ok: false, say: "위로 기울이세요" }
      : near(far ? sideWall(now, far.held, high) : farWall(floor, now, high)?.away ?? null),
  };
}

/** 어디에 서서 어느 선을 겨누는지 옆에서 본 그림 */
const HowTo = () => (
  <svg className="lay-how" viewBox="0 0 360 170" role="img" aria-label="벽에 등을 붙이고 서서 맞은편 벽의 바닥 선과 천장 선을 겨누는 그림">
    <path d="M40 20H320V150H40Z" fill="#fff" stroke="var(--ink)" strokeWidth="4" />
    <path d="M78 84 320 150M78 84 320 20" stroke="var(--tape)" strokeWidth="5" />
    <circle cx="54" cy="64" r="10" fill="var(--ink)" />
    <path d="M52 76V112L48 148M52 112 60 148M52 84 74 88" fill="none" stroke="var(--ink)" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M77 74V94" stroke="var(--red)" strokeWidth="6" />
    <g fill="var(--red)"><circle cx="320" cy="150" r="13" /><circle cx="320" cy="20" r="13" /></g>
    <g fill="#fff" textAnchor="middle" fontSize="17" fontWeight="700"><text x="320" y="156">1</text><text x="320" y="26">2</text></g>
    <g fill="var(--ink)" textAnchor="end" fontSize="17" fontWeight="600"><text x="296" y="122">바닥 선</text><text x="296" y="58">천장 선</text></g>
  </svg>
);

function Ready({ name, opening, trouble, onCamera, onDrawn }: { name: string; opening: boolean; trouble: Trouble | null; onCamera: () => void; onDrawn: () => void }) {
  return (
    <>
      <h2>지금 있는 방이 몇 평인지 재요</h2>
      <HowTo />
      <p>{keep("벽에 등을 붙이고 서서, 카메라에 나온 노란 줄을 선에 맞추고 눌러요.")}</p>
      <ol>
        <li>맞은편 벽의 바닥 선</li>
        <li>같은 벽의 천장 선</li>
        <li>{keep("옆으로 돌아서 한 번 더 천장 선")}</li>
      </ol>
      {trouble && <p className="notice" role="alert">{TROUBLES[trouble]}</p>}
      <button type="button" className={trouble ? "pick" : "pick main"} disabled={opening} onClick={onCamera}>{opening ? "카메라를 켜고 있어요" : trouble ? "카메라 다시 켜 보기" : "카메라 켜고 재기"}</button>
      <button type="button" className={trouble ? "pick main" : "text-button"} onClick={onDrawn}>{keep(`재지 않고 ${name} 방만 그림으로 보기`)}</button>
      <p className="note">{keep("카메라 화면은 저장하거나 보내지 않아요. 사진은 마지막에 직접 보낼 때만 나가요.")}</p>
    </>
  );
}

/** 겨눌 곳을 하나씩 알려 주고, 다 재면 몇 평인지와 같은 돈의 다른 동네 방을 말한다. */
function Measured({ room: { name, area }, money, at, depth, width, laid, ready, high, onHigh, onTap, onAgain, onLay, onSend, onUse }: {
  room: Laid; money: Money; at: number; depth: number | null; width: number | null; laid: boolean; ready: boolean; high: string; onHigh: (high: string) => void;
  onTap: () => void; onAgain: () => void; onLay: () => void; onSend: () => void; onUse: (area: number) => void;
}) {
  const again = <button type="button" className="pick" onClick={onAgain}>다시 재기</button>;
  if (!depth || !width) {
    const [say, more] = at === 0 ? ["1/3 맞은편 벽의 바닥 선", "벽에 등을 붙이고 서서, 노란 줄을 맞은편 벽과 바닥이 만나는 곳에 맞추세요. 가구가 가리면 옆의 보이는 바닥 선에 맞춰도 돼요."]
      : at === 1 ? ["2/3 같은 벽의 천장 선", "서 있는 자리와 손 높이는 그대로 두고, 휴대폰만 천장 쪽으로 기울여 그 벽과 천장이 만나는 곳에 맞추세요."]
      : at === 2 && depth ? ["3/3 옆으로 돌아서 천장 선", `방 깊이는 ${metres(depth)}예요. 이제 왼쪽이나 오른쪽 벽에 등을 붙이고, 마주 보이는 벽의 천장 선에 맞추세요.`]
      : ["선이 맞지 않았어요", "바닥 선부터 다시 맞춰 주세요."];
    return (
      <>
        <p className="lay-say" role="status">{say}</p>
        <p>{keep(more)}</p>
        {at < 2 || depth ? <button type="button" className="pick main" disabled={!ready} onClick={onTap}>{at === 0 ? "바닥 선에 맞췄어요" : "천장 선에 맞췄어요"}</button> : null}
        {at > 0 && <div className="lay-row">{again}</div>}
      </>
    );
  }
  const mine = Math.round(depth * width), more = Math.round((parseFloat(pyeong(area)) - parseFloat(pyeong(mine))) * 10) / 10;
  if (laid) return (
    <>
      <p className="lay-say" role="status">{keep(Math.abs(more) < 0.3 ? `${name} 방이랑 크기가 비슷해요` : `${name} 방이 ${Math.abs(more)}평 더 ${more > 0 ? "넓어요" : "좁아요"}`)}</p>
      <p>{keep(`빨간 바닥이 ${name} 방의 보통 크기예요. 모양은 실제와 달라요. 비뚤면 벽을 똑바로 보고 화면을 누르세요.`)}</p>
      <button type="button" className="pick main" onClick={() => onUse(mine)}>세 방을 한 그림에서 보기</button>
      <div className="lay-row">{again}<button type="button" className="pick" onClick={onSend}>사진 보내기</button></div>
    </>
  );
  return (
    <>
      <p className="lay-say" role="status">{keep(`지금 있는\u00a0방은 약 ${pyeong(mine)}`)}</p>
      <p>{keep(`${metres(depth)} × ${metres(width)}, 약 ${mine}㎡예요. 보증금 ${money.deposit}에 월세 ${money.rent}이면 ${name} 방은 보통 ${pyeong(area)}이에요.`)}</p>
      <button type="button" className="pick main" onClick={onLay}>{keep(`${name} 방을 이 바닥에 겹쳐 보기`)}</button>
      <div className="lay-row">{again}</div>
      <details className="fold">
        <summary>평수가 이상하면 천장 높이 고치기</summary>
        <div className="field">
          <label htmlFor="lay-high">천장 높이 (m)</label>
          <input id="lay-high" type="number" inputMode="decimal" min={1.8} max={5} step={0.1} value={high} onChange={(e) => onHigh(e.target.value)} />
        </div>
        <p className="note">{keep("천장 높이로 거리를 계산해요. 모르면 2.3m로 두세요. 천장이 그보다 높은 방은 실제보다 작게 나와요.")}</p>
      </details>
    </>
  );
}

/** 카메라 없이 그린 방에 서 있을 때의 말 */
function Stood({ room: { name, area }, other, byHand }: { room: Laid; other: Laid | undefined; byHand: boolean }) {
  const side = Math.sqrt(area);
  return (
    <>
      <p className="lay-say" role="status">{other ? depthLine(name, side, `${other.name} 방`, Math.sqrt(other.area)) : `${name} 방에 서서 본 눈높이예요`}</p>
      <p>{keep(`${pyeong(area)}(${area}㎡)을 한 변 ${metres(side)} 정사각형으로 그렸어요. ${byHand ? (byTouch() ? "끌어서 둘러봐요." : "끌거나 화살표 키로 둘러봐요.") : "휴대폰을 눈앞에 들고 둘러봐요."}`)}</p>
      {/* shortcut: 처음 화면의 주소만 담은 그림이다, 넣은 돈까지 넘겨야 하면 QR을 그 자리에서 그린다 */}
      {byHand && !byTouch() && <p className="lay-qr"><img src="/qr.svg" alt="rent-reality-check-rosy.vercel.app 주소가 담긴 QR 코드" width={112} height={112} /><span>{keep("지금 있는 방을 재려면 휴대폰 카메라로 이 QR을 찍고, 열린 화면에서 “지금 있는 방이랑 비교하기”를 누르세요.")}</span></p>}
    </>
  );
}
