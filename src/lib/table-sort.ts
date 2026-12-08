/**
 * Sorting for the staff tables (CISers, Servants): pressing a column header sorts
 * by it, and pressing it again flips the direction. Kept apart from the header
 * component so the order itself can be tested without rendering a table.
 */

export type SortDir = 'asc' | 'desc';

export interface SortState<K extends string> {
  key: K;
  dir: SortDir;
}

/**
 * The sort after a header is pressed: the same column flips direction, a new
 * column starts at `firstDir` (ascending unless the column reads better newest
 * or most first).
 */
export function nextSort<K extends string>(
  current: SortState<K>,
  key: K,
  firstDir: SortDir = 'asc',
): SortState<K> {
  if (current.key === key) return { key, dir: current.dir === 'asc' ? 'desc' : 'asc' };
  return { key, dir: firstDir };
}

/**
 * A sorted copy. `compare` orders by the column; `tieBreak` (always ascending,
 * usually the name) settles equal values, so rows with the same grade or the
 * same answer stay in a predictable order whichever way the column runs.
 */
export function sortRows<T>(
  rows: readonly T[],
  compare: (a: T, b: T) => number,
  dir: SortDir,
  tieBreak: (a: T, b: T) => number = () => 0,
): T[] {
  const sign = dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => sign * compare(a, b) || tieBreak(a, b));
}

/** Text order that ignores case and accents and reads "Grade 10" after "Grade 9". */
export const compareText = (a: string, b: string) =>
  a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });
