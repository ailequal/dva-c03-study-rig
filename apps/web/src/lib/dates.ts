import { rootRouteId, useMatch } from "@tanstack/react-router";

/**
 * The time zone of the study days, from the settings. It follows the browser.
 * Dates are formatted in it on the server and in the browser alike, so the
 * page hydrates without a mismatch.
 */
export const useTimeZone = (): string => {
  const root = useMatch({ from: rootRouteId, shouldThrow: false });
  return root?.loaderData?.timeZone ?? "UTC";
};

/** An ISO timestamp as a date in a time zone, such as "Nov 27, 2026", or "never". */
export const formatDay = (iso: string | null, timeZone: string): string =>
  iso === null
    ? "never"
    : new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone }).format(new Date(iso));

/**
 * A study day, stored as `YYYY-MM-DD`, as a date such as "Nov 28, 2026". A
 * study day is already a calendar day, so no time zone applies.
 */
export const formatStudyDay = (day: string): string => formatDay(`${day}T12:00:00Z`, "UTC");
