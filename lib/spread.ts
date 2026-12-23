/** 가운데 절반이 든 구간 */
export function middleHalf(values: number[]): { from: number; to: number } {
  const sorted = values.toSorted((a, b) => a - b);
  const at = (p: number) => sorted[Math.round(p * (sorted.length - 1))]!;
  return { from: at(0.25), to: at(0.75) };
}
