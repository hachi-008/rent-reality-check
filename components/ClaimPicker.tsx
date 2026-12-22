"use client";

import { useState } from "react";
import { Q_JACHI } from "../lib/site-info.ts";
import type { Checked } from "../lib/view.ts";
import { keep } from "../lib/words.ts";
import { GenRankSource } from "./GenRankSource.tsx";
import { Tape } from "./Tape.tsx";

/** 첫 화면: AI가 말한 금액 하나를 줄자에 댄 모습. 다른 주장을 고르면 다시 잰다. */
export function ClaimPicker({ items, basis }: { items: Checked[]; basis: string }) {
  const [picked, setPicked] = useState(0);
  const now = items[picked];
  if (!now) return null;
  return (
    <>
      <div className="in asked">
        <p>“사회초년생이 자취하기 좋은 동네 추천해 줘”라고 물었더니</p>
        <blockquote className="quote read" style={{ margin: 0 }}>“{now.quote}”</blockquote>
        <GenRankSource week={now.week} model={now.model} question={Q_JACHI} />
      </div>
      <div key={now.id}>
        <Tape hist={now.hist} mark={now.mark} summary={now.result} />
      </div>
      <div className="in">
        <p className="result" aria-live="polite">{keep(now.result)}</p>
        <p className="read">{now.detail}</p>
        <p className="source">{basis}</p>
        <ul className="picks" aria-label="다른 말 검산하기">
          {items.map((c, i) => (
            <li key={c.id}>
              <button type="button" className="pick" aria-pressed={i === picked} onClick={() => setPicked(i)}>{c.placeName} {c.said}</button>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
