/** 오류: 계약 파일을 못 받았을 때. children은 그동안 화면에 남아 있는 것 */
export function ErrorNotice({ onRetry, children }: { onRetry: () => void; children: React.ReactNode }) {
  return (
    <div className="notice" role="alert">
      <b>계약 파일을 받지 못했어요</b>
      <p>인터넷 연결을 확인하고 다시 받아 주세요. {children}</p>
      <button type="button" className="pick" onClick={onRetry}>다시 받기</button>
    </div>
  );
}
