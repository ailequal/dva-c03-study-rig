/** A share from 0 to 1 as a whole percent, such as "70%". */
export const percent = (value: number): string => `${Math.round(value * 100)}%`;

/** Milliseconds as minutes and seconds, such as "44:05". */
export const clock = (milliseconds: number): string => {
  const total = Math.max(0, Math.ceil(milliseconds / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
};

/**
 * An ISO timestamp as a date and time in a time zone, such as "Nov 27, 2026, 1:20 PM".
 * Pass the time zone of the settings (`useTimeZone`): the server and the browser
 * then render the same text.
 */
export const formatDateTime = (iso: string, timeZone: string): string =>
  new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short", timeZone }).format(
    new Date(iso),
  );

/** Validation issues of a server function arrive as a JSON list in the message. */
const isIssueList = (message: string): boolean => {
  if (!message.startsWith("[")) {
    return false;
  }
  try {
    return Array.isArray(JSON.parse(message));
  } catch {
    return false;
  }
};

/** The message of an error thrown by a server function, readable by the learner. */
export const errorMessage = (error: unknown): string => {
  if (!(error instanceof Error)) {
    return "Something went wrong.";
  }
  return isIssueList(error.message)
    ? "A value in the request is not valid. Reload the page and try again."
    : error.message;
};
