"use client";

import { useEffect, useMemo, useState } from "react";
import { fitBudget } from "../lib/budget.ts";
import type { Budget, Place } from "../lib/types.ts";
import { SMALL_COMPANY_CUT, YOUTH_RATES, youthLoan } from "../lib/loan-facts.ts";
import { contractsFor } from "../lib/verdict.ts";
import { count, keep, monthDay, percent, won } from "../lib/words.ts";
import { genrankEntity } from "../lib/site-info.ts";
import { ErrorNotice } from "./ErrorNotice.tsx";
import { SlowNotice } from "./SlowNotice.tsx";
import { TapeBand } from "./Tape.tsx";
import { useBook } from "./useBook.ts";

type Fit = ReturnType<typeof fitBudget>;
export type BudgetPlace = { name: string; href: string; genrankSlug: string; place: Place; first: Fit; said: number };

/** 입력은 이 화면 안에서만 계산하고 서버로 보내지 않는다. */
export function BudgetRuler({ places, start, week, answers }: { places: BudgetPlace[]; start: Budget; week: string; answers: number }) {
  const [budget, setBudget] = useState(start);
  // 지우고 다시 쓰는 동안 칸에 0이 끼어들지 않게 글자를 따로 둔다
  const [cash, setCash] = useState(String(start.cash));
  const [income, setIncome] = useState(1);
  const [smallCompany, setSmallCompany] = useState(false);
  const { file, load } = useBook();

  const change = (next: Partial<Budget>) => {
    setBudget((b) => ({ ...b, ...next }));
    void load();
  };
  // 화면이 준비되기 전에 바꾼 값을 이어받는다
  useEffect(() => {
    const [typed, monthly] = ["cash", "monthly"].map((id) => (document.getElementById(id) as HTMLInputElement).value) as [string, string];
    if (typed === cash && Number(monthly) === start.monthly) return;
    setCash(typed);
    change({ cash: Math.max(0, Number(typed) || 0), monthly: Number(monthly) });
  }, []);

  const book = file.state === "ready" ? file.book : null;
  const contracts = useMemo(() => (book ? places.map((p) => contractsFor(book, p.place)) : null), [book, places]);
  const rows = places
    .map((p, i) => ({ ...p, fit: contracts ? fitBudget(contracts[i] ?? [], budget) : p.first }))
    .sort((a, b) => b.fit.share - a.fit.share);

  return (
    <>
      <div className="in section">
        <h2>내 돈으로 다시 재기</h2>
        <p className="read">{keep("신고된 월세와 전세 계약마다 월세에 대출 이자를 더해 한 달 금액을 내고, 내 조건에 드는 계약이 몇 %인지 보여 줘요. 넣은 숫자는 서버로 보내지 않아요.")}</p>
        <fieldset className="fields" aria-label="내 조건">
          <div className="field">
            <label htmlFor="cash">내 돈으로 낼 보증금 (만 원)</label>
            <input autoComplete="off" id="cash" type="number" inputMode="numeric" min={0} max={50000} step={100} value={cash} onFocus={(e) => e.target.select()}
              onChange={(e) => { setCash(e.target.value); change({ cash: Math.max(0, Number(e.target.value) || 0) }); }} />
          </div>
          <label className="check">
            <input autoComplete="off" type="checkbox" checked={budget.loan !== null} onChange={(e) => change({ loan: e.target.checked ? youthLoan(income, smallCompany) : null })} />
            <span>청년전용 버팀목 대출을 받을 거예요</span>
          </label>
        </fieldset>
        {budget.loan && (
          <>
            <fieldset className="fields" aria-label="대출 조건">
              <div className="field">
                <label htmlFor="income">연소득 (부부합산)</label>
                <select autoComplete="off" id="income" value={income} onChange={(e) => { const i = Number(e.target.value); setIncome(i); change({ loan: youthLoan(i, smallCompany) }); }}>
                  {YOUTH_RATES.map((r, i) => <option key={r.income} value={i}>{r.income}, 연 {r.ratePercent}%</option>)}
                </select>
              </div>
              <label className="check">
                <input autoComplete="off" type="checkbox" checked={smallCompany} onChange={(e) => { setSmallCompany(e.target.checked); change({ loan: youthLoan(income, e.target.checked) }); }} />
                <span>중소기업에 다녀요 (금리 {SMALL_COMPANY_CUT}%p 우대)</span>
              </label>
            </fieldset>
            <p>보증금에서 모자란 만큼만 빌려요. 금리 연 {budget.loan.ratePercent}%, 보증금의 {budget.loan.maxShare * 100}%와 {won(budget.loan.limit)} 가운데 작은 금액까지, 보증금 {won(budget.loan.maxDeposit)} 이하인 집만 돼요. 월세가 있는 집은 보증기관에 따라 한도가 더 작을 수 있어요.</p>
          </>
        )}
        <label className="slide-label" htmlFor="monthly">한 달에 낼 수 있는 돈 <output htmlFor="monthly">{won(budget.monthly)}</output></label>
      </div>
      <TapeBand>
        <input autoComplete="off" id="monthly" className="slide" type="range" min={0} max={120} value={budget.monthly} aria-valuetext={won(budget.monthly)}
          onChange={(e) => change({ monthly: Number(e.target.value) })} />
      </TapeBand>
      <div className="in section" style={{ paddingTop: 40 }}>
        {budget !== start && file.state === "slow" && <SlowNotice>아래 비율은 바꾸기 전 조건으로 계산한 값이에요.</SlowNotice>}
        {budget !== start && file.state === "error" && <ErrorNotice onRetry={load}>아래 비율은 바꾸기 전 조건으로 계산한 값이에요.</ErrorNotice>}
        <ul className="fits">
          {rows.map(({ name, href, genrankSlug, fit, said }) => (
            <li key={name} className="fit">
              <a href={href} className="fit-name">{name}</a>
              <div className="fit-bar" aria-hidden="true"><i style={{ width: `${fit.share * 100}%` }} /></div>
              <b className="fit-num">{percent(fit.share)}</b>
              <p className="fit-note">월세와 전세 계약 {count(fit.n)} 중 {count(fit.fits)}. {said ? keep(`${monthDay(week)} 주 AI 답 ${answers}개 중 ${said}개가 말한 동네`) : `${monthDay(week)} 주에는 AI가 말하지 않은 동네`} <a href={genrankEntity(genrankSlug)} aria-label={`GenRank.com ${name}`}>GenRank.com</a></p>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
