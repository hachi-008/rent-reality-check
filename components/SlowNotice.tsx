/** 느린 응답: 계약 파일을 2초 넘게 기다릴 때 */
export function SlowNotice() {
  return (
    <div className="notice" role="status">
      <b>계약 파일을 받는 중이에요</b>
      <p>연결이 느려서 조금 걸려요. 아래 비율은 바꾸기 전 조건으로 계산한 값이에요.</p>
    </div>
  );
}
