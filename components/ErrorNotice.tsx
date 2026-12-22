"use client";

/** 오류: 계약 파일을 못 받았을 때. 다시 받기 버튼을 준다. */
export function ErrorNotice({ onRetry }: { onRetry?: () => void }) {
  return (
    <div className="notice" role="alert">
      <b>계약 파일을 받지 못했어요</b>
      <p>인터넷 연결을 확인하고 다시 받아 주세요. 아래 비율은 바꾸기 전 조건으로 계산한 값이에요.</p>
      {onRetry && <button type="button" className="pick" onClick={onRetry}>다시 받기</button>}
    </div>
  );
}
