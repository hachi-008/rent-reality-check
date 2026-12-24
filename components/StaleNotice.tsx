import { dayName } from "../lib/words.ts";

/** 지난 데이터: GenRank.com이 답하지 않아 저장해 둔 주를 보여 줄 때 */
export function StaleNotice({ week, reason }: { week: string; reason: "slow" | "limit" | "error" }) {
  const why = {
    slow: "GenRank.com 응답이 늦어서",
    limit: "GenRank.com 오늘 호출 한도를 다 써서",
    error: "GenRank.com에서 새 측정을 읽지 못해서",
  }[reason];
  return (
    <div className="notice" role="status">
      <b>{dayName(week)}에 잰 답이에요</b>
      <p>{why} 저장해 둔 답을 썼어요. 한 시간마다 다시 읽어 봐요.</p>
    </div>
  );
}
