import {
  addDays,
  differenceInCalendarDays,
  endOfMonth,
  endOfWeek,
  format,
  startOfMonth,
  startOfWeek,
} from 'date-fns';

export const MELBOURNE_TIMEZONE = 'Australia/Melbourne';

/**
 * Returns today's calendar date in Australia/Melbourne as YYYY-MM-DD.
 * Uses formatToParts so it never depends on the browser's local timezone or locale quirks.
 */
export function getMelbourneTodayISO(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-AU', {
    timeZone: MELBOURNE_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

/**
 * Parses a YYYY-MM-DD string into a Date anchored at 12:00 local time
 * to prevent DST boundary shifts during calendar date arithmetic.
 */
export function parseISODate(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

/**
 * Formats a Date object as YYYY-MM-DD.
 */
export function toISODate(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

/**
 * Formats YYYY-MM-DD as DD/MM/YYYY (Australian standard).
 */
export function formatDDMMYYYY(isoDate: string): string {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

/**
 * Formats YYYY-MM-DD as e.g. "Thu 3 Dec 2026".
 */
export function formatFriendlyAU(isoDate: string): string {
  return format(parseISODate(isoDate), 'EEE d MMM yyyy');
}

/**
 * Formats HH:MM:SS or HH:MM as e.g. "09:30" (24h) or "9:30 AM".
 */
export function formatTimeShort(timeStr: string | null): string {
  if (!timeStr) return '';
  const [hStr, mStr] = timeStr.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return timeStr;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

/**
 * Calculates shift duration in decimal hours (supports overnight shifts).
 */
export function calculateHoursFromShift(start: string, end: string): number | null {
  if (!start || !end) return null;
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return null;

  const startMins = sh * 60 + sm;
  let endMins = eh * 60 + em;
  if (endMins <= startMins) {
    // Overnight shift (e.g., 22:00 -> 03:30)
    endMins += 24 * 60;
  }
  const diffHours = (endMins - startMins) / 60;
  return Math.round(diffHours * 100) / 100;
}

export interface DateRange {
  start: string; // YYYY-MM-DD
  end: string; // YYYY-MM-DD
  label?: string;
}

/**
 * Monday–Sunday week containing referenceDateISO.
 */
export function getWeekRange(referenceDateISO: string): DateRange {
  const ref = parseISODate(referenceDateISO);
  const start = startOfWeek(ref, { weekStartsOn: 1 });
  const end = endOfWeek(ref, { weekStartsOn: 1 });
  return { start: toISODate(start), end: toISODate(end) };
}

/**
 * 14-day pay period aligned to an anchor date.
 */
export function getFortnightRange(referenceDateISO: string, anchorDateISO: string): DateRange {
  const ref = parseISODate(referenceDateISO);
  const anchor = parseISODate(anchorDateISO || '2026-06-29');
  const diffDays = differenceInCalendarDays(ref, anchor);
  const periodIdx = Math.floor(diffDays / 14);
  const start = addDays(anchor, periodIdx * 14);
  const end = addDays(start, 13);
  return { start: toISODate(start), end: toISODate(end) };
}

/**
 * Calendar month containing referenceDateISO.
 */
export function getMonthRange(referenceDateISO: string): DateRange {
  const ref = parseISODate(referenceDateISO);
  return {
    start: toISODate(startOfMonth(ref)),
    end: toISODate(endOfMonth(ref)),
  };
}

/**
 * Australian Financial Year: 1 July to 30 June.
 */
export function getAustralianFYRange(referenceDateISO: string): DateRange {
  const [y, m] = referenceDateISO.split('-').map(Number);
  const startYear = m >= 7 ? y : y - 1;
  const endYear = startYear + 1;
  return {
    start: `${startYear}-07-01`,
    end: `${endYear}-06-30`,
    label: `FY ${startYear}–${String(endYear).slice(-2)}`,
  };
}
