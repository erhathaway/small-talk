/**
 * A fragment is one piece of text the PDF gives us. A span is the part of
 * that text we want to point to, like selecting a few characters with a mouse.
 * It tells us where to start and where to stop counting from the left.
 *
 * In sample 123638, page 9, one fragment reads “575 (06/18/2024)”.
 * Counting from zero, the result starts at 0 and stops before the space at
 * 3. The date starts at 5 and stops before the closing parenthesis at 15.
 *
 *   text.slice(0, 3)  gives “575”
 *   text.slice(5, 15) gives “06/18/2024”
 *
 * Both citations can now point to the same fragment without accidentally
 * including the date in the number or the number in the date.
 *
 * The same result can appear twice in one chart, once for each of two dates.
 * A span identifies characters inside a particular fragment. To find the
 * right measurement we also need the page and the fragment that contains it.
 *
 * history.ts checks the surrounding test label and the date before using
 * these positions. If the text has two possible numbers or the parentheses
 * contain a word like “calculated”, this helper leaves the text together so
 * we do not invent a date.
 */

// Only split a number followed by a date in parentheses. “575 (calculated)”
// looks similar, but the word in parentheses tells us how the lab got the
// number. Leave that text alone.
export function historySpans(text: string) {
  // The first pair of capturing parentheses picks out the result, including
  // signs such as <. The second picks out the date. The d at the end asks
  // JavaScript to tell us where each part began and ended.
  const match =
    /^([<>≤≥]?[0-9]+(?:\.[0-9]+)?)\s+\((\d{2}\/\d{2}\/\d{4})\)$/d.exec(text);
  if (!match?.indices) return null;
  const span = (index: number) => {
    const [start, end] = match.indices![index]!;
    return { start, end, text: text.slice(start, end) };
  };
  return { value: span(1), date: span(2) };
}
