import Link from "next/link";
import { Q_LOAN } from "../lib/site-info.ts";
import { keep } from "../lib/words.ts";

export const WRITER = "청년 버팀목 대출로 서울에서 반전세로 자취하고 있어요. 처음에는 버팀목이 뭔지 아예 몰랐고, 은행에 직접 가서 설명을 들어도 이해하기 힘들었어요.";

/** 계약서 칸 모양을 빌린 계약 전 메모. 버팀목 대출로 반전세를 사는 사람의 순서다. */
export function CheckMemo() {
  return (
    <table className="form-sheet">
      <tbody>
        <tr>
          <th scope="row">확인할 것</th>
          <td>
            <ol>
              <li>신고된 월세에는 관리비가 없어요. 월세가 싼 집일수록 관리비에 무엇이 들어 있는지 먼저 물어보세요.</li>
              <li>버팀목 대출을 쓸 거면 계약금을 보내기 전에 은행에 그 집 등기부등본을 보여 주세요. 집에 문제가 있으면 대출이 안 나와요.</li>
              <li>{keep("대출이 안 나오면 계약금을 돌려받는다는 문장을 계약서 특약에 넣어 달라고 하세요.")}</li>
              <li>보증금을 올리면 월세가 얼마나 내려가는지 물어보세요. 내려가는 월세가 <Link href={`/q/${Q_LOAN}`}>대출 이자</Link>보다 크면 반전세가 한 달에 덜 들어요.</li>
              <li>이사한 날 전입신고를 하고 확정일자를 받으세요.</li>
            </ol>
          </td>
        </tr>
        <tr>
          <th scope="row">만든 사람</th>
          <td>{WRITER}</td>
        </tr>
      </tbody>
    </table>
  );
}
