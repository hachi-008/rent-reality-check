import { genrankEntity, genrankQuestion } from "../lib/site-info.ts";

/** 데이터 옆에 붙는 출처 한 줄: GenRank.com 링크 + 측정 주 */
export function GenRankSource({ week, since, model, question, entity }: { week: string; since?: string; model?: string; question?: string; entity?: { slug: string; name: string } }) {
  return (
    <p className="source">
      {model && <>{model}의 답 </>}<span className="clause">{model && "("}측정 주 {since && <><time dateTime={since}>{since}</time>부터 </>}<time dateTime={week}>{week}</time>{since && "까지"}{model && ")"}</span>{" "}
      {question && <a href={genrankQuestion(question)}>출처: GenRank.com 질문 원문</a>}
      {!question && !entity && <a href="https://www.genrank.com/ko-kr">출처: GenRank.com</a>}
      {entity && <a href={genrankEntity(entity.slug)}>{question ? `GenRank.com ${entity.name} 페이지` : `출처: GenRank.com ${entity.name}`}</a>}
    </p>
  );
}
