/**
 * The formats of the IDs in URLs. The server functions validate their input
 * with the same patterns, and the routes check a URL parameter before they call
 * one: a parameter that cannot be an ID names no page, so the answer is a
 * "not found" and not a server error.
 */
import { notFound } from "@tanstack/react-router";

export const ID_PATTERNS = {
  /** A question of any bank: the prefix of the bank, a hyphen, and three digits. */
  question: /^[A-Z][A-Z0-9]{0,7}-\d{3}$/,
  puzzle: /^ORD-\d{3}$/,
  bug: /^BUG-\d{3}$/,
  quickPickItem: /^QP-\d{3}$/,
  matching: /^MAT-\d{3}$/,
  /** A theory category or topic. */
  slug: /^[a-z0-9-]+$/,
  path: /^[a-z0-9]+(-[a-z0-9]+)*$/,
  /** A quiz or recap session: a UUID, checked loosely. */
  session: /^[A-Za-z0-9-]{1,64}$/,
} as const;

/** The parameter itself, or a "not found" when it cannot be an ID of this kind. */
export const requireId = (kind: keyof typeof ID_PATTERNS, value: string): string => {
  if (!ID_PATTERNS[kind].test(value)) {
    throw notFound();
  }
  return value;
};
