import { dayNumber } from '../days';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const LONG_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const partsOf = (day: number) => {
  const d = new Date(day * 86_400_000);
  return { week: d.getUTCDay(), date: d.getUTCDate(), month: MONTHS[d.getUTCMonth()] ?? '', year: d.getUTCFullYear() };
};

export const dayName = (day: number) => DAYS[partsOf(day).week] ?? '';
export const longDayName = (day: number) => LONG_DAYS[partsOf(day).week] ?? '';
export const dateOf = (day: number) => partsOf(day).date;
/** 7 Nov */
export const shortDate = (day: number) => `${partsOf(day).date} ${partsOf(day).month.slice(0, 3)}`;
/** 20 July 2027 */
export const longDate = (day: number) => `${partsOf(day).date} ${partsOf(day).month} ${partsOf(day).year}`;

/** Today, Tomorrow, or Mon 28 Dec. The year is added when it is later than the next one. */
export function dayLabel(time: number, now = Date.now()): string {
  const day = dayNumber(time);
  const today = dayNumber(now);
  if (day === today) return 'Today';
  if (day === today + 1) return 'Tomorrow';
  const year = partsOf(day).year;
  return `${dayName(day)} ${shortDate(day)}${Math.abs(year - partsOf(today).year) > 1 ? ` ${year}` : ''}`;
}

export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** 37 or 37.5, never 37.499 */
export const hours = (n: number) => String(Math.floor(n * 10) / 10);
/** 5 h 30 min */
export function duration(minutes: number): string {
  const m = Math.round(minutes);
  return [m >= 60 ? `${Math.floor(m / 60)} h` : '', m % 60 || m < 60 ? `${m % 60} min` : ''].filter(Boolean).join(' ');
}
