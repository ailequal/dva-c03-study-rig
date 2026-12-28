/** One finding of a content check. Problems are data: a check collects all of them. */
export interface Problem {
  /** File path relative to the repository root. */
  readonly file: string;
  readonly line?: number | undefined;
  /** What the problem is about inside the file, for example a question ID. */
  readonly subject?: string | undefined;
  readonly message: string;
}

export const problem = (
  file: string,
  message: string,
  location: { readonly line?: number | undefined; readonly subject?: string | undefined } = {},
): Problem => ({ file, message, line: location.line, subject: location.subject });

/** Formats a problem as `file:line subject: message`, leaving out the parts it lacks. */
export const formatProblem = (value: Problem): string => {
  const where = value.line === undefined ? value.file : `${value.file}:${value.line}`;
  const subject = value.subject === undefined ? "" : ` ${value.subject}`;
  return `${where}${subject}: ${value.message}`;
};
