/** What to multiply a filing's values by, from the middle price per share it implies. */
export function unitScale(medianPrice: number | null, lines: number): number {
  if (medianPrice == null || !(medianPrice > 0) || lines < 4) return 1;
  if (medianPrice < 1) return 1000;
  return medianPrice > 20_000 ? 0.001 : 1;
}
