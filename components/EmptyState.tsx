/** 빈 결과: 신고 계약이 적거나 AI가 금액을 말하지 않은 동네 */
export function EmptyState({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="notice"><b>{title}</b>{children}</div>;
}
