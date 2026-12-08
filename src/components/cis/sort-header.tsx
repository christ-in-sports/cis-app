/**
 * A column header that sorts its table: the header text is a button, pressing it
 * sorts by that column, and pressing it again flips the direction.
 *
 * The same treatment as the Standings table's headers (`standings-table.tsx`):
 * the sorted column's label turns slate (an action colour, since it is the
 * pressed control) with a ▴ or ▾ after it, and the others stay muted. The arrow
 * is decoration; `aria-sort` on the `<th>` is what tells a screen reader. The
 * button is the full 44px tap height, unlike Standings' 34px, because these
 * tables are used on a phone rather than read on a sideline.
 */

import type { ThHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';
import type { SortState } from '@/lib/table-sort';

export function SortHeader<K extends string>({
  label,
  sortKey,
  sort,
  onSort,
  align = 'left',
  className,
  ...th
}: {
  label: string;
  sortKey: K;
  sort: SortState<K>;
  onSort: (key: K) => void;
  align?: 'left' | 'right';
} & Omit<ThHTMLAttributes<HTMLTableCellElement>, 'onClick'>) {
  const active = sort.key === sortKey;

  return (
    <th
      scope="col"
      aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
      className={cn('p-0 pb-1 text-cis-sm font-bold', align === 'right' ? 'text-right' : 'text-left', className)}
      {...th}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={cn(
          'inline-flex min-h-cis-tap-min items-center gap-1 text-cis-sm font-bold hover:underline',
          'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-cis-action',
          align === 'right' && 'flex-row-reverse',
          active ? 'text-cis-action' : 'text-cis-ink-muted',
        )}
      >
        {label}
        {/* Always takes its width, so the label does not shift when it appears. */}
        <span aria-hidden className="inline-block w-[0.75em] text-center">
          {active ? (sort.dir === 'asc' ? '▴' : '▾') : ''}
        </span>
      </button>
    </th>
  );
}
