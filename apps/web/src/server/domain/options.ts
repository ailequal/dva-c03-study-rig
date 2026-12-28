/**
 * The order in which the options of a question appear in a session.
 *.
 *
 * The order is a seeded shuffle of the session and question IDs, so it stays
 * the same across reloads without being stored. Options keep their letters,
 * because the explanations name options by letter.
 */
import { seededRandom, shuffle } from "./exam";

/** FNV-1a: a 32-bit hash of a string, as a fraction in [0, 1). */
const hashFraction = (text: string): number => {
  let hash = 0x81_1c_9d_c5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01_00_01_93) >>> 0;
  }
  return hash / 4_294_967_296;
};

/**
 * Options that point at a position, such as "all of the above". A reference by
 * letter ("both A and B") stays true after shuffling, because letters stay with
 * their options.
 */
const POSITIONAL =
  /\b(all|none|both|either|neither) of (the )?(above|below)\b|\bthe (first|last|previous|next) (option|answer|choice)\b/i;

/** True/False questions, and options that point at a position. */
export const keepsOptionOrder = (texts: ReadonlyArray<string>): boolean => {
  const plain = texts.map((text) => text.trim().toLowerCase());
  const trueFalse = plain.length === 2 && plain.includes("true") && plain.includes("false");
  return trueFalse || texts.some((text) => POSITIONAL.test(text.trim()));
};

/** The letters in the order of one session, the same every time for the same seed. */
export const optionOrder = (
  letters: ReadonlyArray<string>,
  seed: string,
): ReadonlyArray<string> => {
  const random = seededRandom(hashFraction(seed));
  // The first values of the generator follow the seed closely, so skip a few.
  for (let warmUp = 0; warmUp < 4; warmUp += 1) {
    random();
  }
  return shuffle(letters, random);
};
