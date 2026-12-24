import type { Metadata } from "next";

export const metadata: Metadata = { title: "없는 화면이에요" };

export default function NotFound() {
  return (
    <div className="in">
      <h1 className="page-title">없는 화면이에요</h1>
      <p className="read">AI가 말한 동네만 화면이 있어요. <a href="/n" style={{ whiteSpace: "nowrap" }}>동네 목록</a>에서 찾아보세요.</p>
    </div>
  );
}
