/**
 * Study days. A study day starts at a configurable hour, 04:00 by default, so a
 * late-night session counts for the day it started..
 */

/**
 * The local study day of an instant, as `YYYY-MM-DD`. It compares the hour on
 * the local clock with the start hour, so a daylight saving change, which makes
 * a day 23 or 25 hours long, does not move the boundary.
 */
export const studyDay = (instant: Date, timeZone: string, dayStartHour: number): string => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);
  const part = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((entry) => entry.type === type)?.value ?? "0");
  const before = part("hour") < dayStartHour ? 1 : 0;
  // Date.UTC normalizes day 0 to the last day of the previous month.
  return new Date(Date.UTC(part("year"), part("month") - 1, part("day") - before))
    .toISOString()
    .slice(0, 10);
};

/** True when the runtime knows the IANA time zone name. */
export const isValidTimeZone = (timeZone: string): boolean => {
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone }).resolvedOptions().timeZone.length > 0;
  } catch {
    return false;
  }
};

/** The `count` study days that end with `lastDay`, oldest first. */
export const daysEndingWith = (lastDay: string, count: number): ReadonlyArray<string> => {
  const end = Date.parse(`${lastDay}T00:00:00Z`);
  return Array.from({ length: count }, (_, index) =>
    new Date(end - (count - 1 - index) * 86_400_000).toISOString().slice(0, 10),
  );
};
