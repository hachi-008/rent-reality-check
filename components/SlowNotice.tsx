/** 느린 응답: 계약 파일을 2초 넘게 기다릴 때. children은 그동안 화면에 남아 있는 것 */
export function SlowNotice({ children }: { children: React.ReactNode }) {
  return (
    <div className="notice" role="status">
      <b>계약 파일을 받는 중이에요</b>
      <p>연결이 느려서 조금 걸려요. {children}</p>
    </div>
  );
}
