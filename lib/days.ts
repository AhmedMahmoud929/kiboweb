/** Number of the local calendar day: consecutive days differ by one, whatever daylight saving does. */
export function dayNumber(time: number): number {
  const d = new Date(time);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
}

export function endOfDay(time: number): number {
  // Not 23:59: when the clocks go back at midnight, that hour comes twice.
  return new Date(time).setHours(24, 0, 0, 0) - 1;
}

/** Days since Saturday, which starts the week: 0 for Saturday, 6 for Friday. */
export const weekday = (day: number) => (((day + 5) % 7) + 7) % 7;
export const weekStart = (day: number) => day - weekday(day);

/** Minutes a week over the last four full weeks. Null with less than a week of history. */
export function paceOf(minutesByDay: ReadonlyMap<number, number>, today: number): number | null {
  if (!minutesByDay.size) return null;
  const first = Math.min(...minutesByDay.keys());
  const end = weekStart(today);
  const start = Math.max(end - 28, first === weekStart(first) ? first : weekStart(first) + 7);
  // No full week from Saturday to Friday yet: the last seven days are a week too.
  const [from, to] = start < end ? [start, end] : today - first >= 7 ? [today - 7, today] : [0, 0];
  if (from === to) return null;
  let total = 0;
  for (const [day, minutes] of minutesByDay) if (day >= from && day < to) total += minutes;
  return (total / (to - from)) * 7;
}

/** Null when nothing was studied lately, so there is no honest date to show. */
export function finishDay(minutesLeft: number, pace: number | null, today: number): number | null {
  if (minutesLeft <= 0) return today;
  return pace ? today + Math.ceil((minutesLeft / pace) * 7) : null;
}
