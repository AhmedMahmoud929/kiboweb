/** More squares than this are too small to see on a phone. */
const MOST = 300;
const HOURS = [1, 2, 5, 10, 20];

/** The squares of each row, from the base up. Every row has an odd number, so the squares stand in straight columns. */
export function pyramidRows(squares: number): number[] {
  const height = Math.floor(Math.sqrt(squares));
  // 1 + 3 + 5 … is a square number; what is left over makes one more row, or widens the lowest ones.
  const rows = Array.from({ length: height }, (_, i) => 2 * (height - i) - 1);
  const left = squares - height * height;
  if (left % 2) return [...rows, left].sort((a, b) => b - a);
  return rows.map((n, i) => (i < left / 2 ? n + 2 : n));
}

/** One square for each hour of the goal, or for a few hours when the goal is large. */
export function pyramidOf(goalHours: number): { rows: number[]; hoursEach: number } {
  const hoursEach = HOURS.find((h) => goalHours / h <= MOST) ?? Math.ceil(goalHours / MOST);
  return { rows: pyramidRows(Math.ceil(goalHours / hoursEach)), hoursEach };
}
