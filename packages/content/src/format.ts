/**
 * Formats a number with one decimal, rounding an exact tie to the even digit.
 *
 * `Number.prototype.toFixed` rounds the exact binary value correctly, except
 * for exact ties, which it rounds up. A double is an exact tie at one decimal
 * only when it ends in .25 or .75, that is when four times the value is an odd
 * integer (multiplying by four never rounds). Those values are rounded half to
 * even, so 12.25 prints as 12.2 and 12.75 as 12.8.
 */
export const oneDecimal = (value: number): string => {
  const quarters = value * 4;
  if (Number.isInteger(quarters) && Math.abs(quarters % 2) === 1) {
    const tenths = value * 10;
    const lower = Math.floor(tenths);
    const even = lower % 2 === 0 ? lower : lower + 1;
    return (even / 10).toFixed(1);
  }
  return value.toFixed(1);
};

/** The share of `part` in `total` as a percentage with one decimal. */
export const percent = (part: number, total: number): string => oneDecimal((100 * part) / total);
