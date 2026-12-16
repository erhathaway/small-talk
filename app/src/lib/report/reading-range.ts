// A point represents one exact value on a two-ended interval. A comparator
// such as "<5", a qualitative result or a single limit has no such position.
// Never strip qualifiers or use a different report's reference interval.
const decimal = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/;
const interval =
  /^([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*[-–—]\s*([+-]?(?:\d+(?:\.\d+)?|\.\d+))$/;

export function readingRange(value: string, range: string) {
  const limits = interval.exec(range.trim());
  if (!limits || !decimal.test(value.trim())) return;
  const n = Number(value),
    low = Number(limits[1]),
    high = Number(limits[2]);
  if (![n, low, high, high - low].every(Number.isFinite) || high <= low) return;

  // The printed interval spans the middle 60% of the track. Reserve the
  // ends for outliers and keep the marker inside the card at extreme values.
  const point = 20 + 60 * ((n - low) / (high - low));
  return {
    point: Math.max(3, Math.min(97, point)),
    comparison: n < low ? "Below range" : n > high ? "Above range" : "In range",
  };
}
