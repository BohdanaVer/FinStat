import type { DataGridColumn, FilterState, SortState } from './types';

/** Normalizes a raw cell value into the string key used for filtering/distinct-values/search. */
export function toFilterKey(value: unknown, type: DataGridColumn<unknown>['type']): string {
  if (value == null || value === '') return '';
  if (type === 'date') {
    const d = new Date(String(value));
    if (Number.isNaN(d.getTime())) return String(value);
    // Local date (not UTC) so "2026-07-09T00:00:00+03:00" groups under 2026-07-09, not the previous UTC day.
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  if (type === 'boolean') return value ? 'Так' : 'Ні';
  return String(value);
}

/** Human label for a filter-key value (identical to the key for everything except empty). */
export function filterKeyLabel(key: string): string {
  return key === '' ? '(порожньо)' : key;
}

export interface DateTreeDay { day: string; key: string; }
export interface DateTreeMonth { month: string; label: string; days: DateTreeDay[]; }
export interface DateTreeYear { year: string; months: DateTreeMonth[]; }

const UA_MONTHS = [
  'Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень',
  'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень',
];

/** Groups ISO date keys ("YYYY-MM-DD") into a Рік → Місяць → День tree for the filter menu. */
export function buildDateTree(keys: string[]): DateTreeYear[] {
  const byYear = new Map<string, Map<string, DateTreeDay[]>>();
  for (const key of keys) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
    if (!m) continue;
    const [, y, mo, d] = m;
    if (!byYear.has(y)) byYear.set(y, new Map());
    const months = byYear.get(y)!;
    if (!months.has(mo)) months.set(mo, []);
    months.get(mo)!.push({ day: d, key });
  }
  return Array.from(byYear.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([year, months]) => ({
      year,
      months: Array.from(months.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([month, days]) => ({
          month,
          label: UA_MONTHS[Number(month) - 1] ?? month,
          days: days.sort((a, b) => a.day.localeCompare(b.day)),
        })),
    }));
}

/** Distinct filter-key values per column, computed once over the full row set. */
export function buildDistinctValues<T>(rows: T[], columns: DataGridColumn<T>[]): Record<string, string[]> {
  const sets: Record<string, Set<string>> = {};
  for (const col of columns) sets[col.id] = new Set();
  for (const row of rows) {
    for (const col of columns) {
      sets[col.id].add(toFilterKey(col.accessor(row), col.type));
    }
  }
  const result: Record<string, string[]> = {};
  for (const col of columns) {
    result[col.id] = Array.from(sets[col.id]).sort((a, b) => a.localeCompare(b, 'uk'));
  }
  return result;
}

function passesRowFilter<T>(row: T, columns: DataGridColumn<T>[], filters: FilterState, search: string): boolean {
  for (const col of columns) {
    const included = filters[col.id];
    if (!included) continue;
    const key = toFilterKey(col.accessor(row), col.type);
    if (!included.has(key)) return false;
  }
  if (search) {
    const term = search.toLowerCase();
    const hit = columns.some(col => toFilterKey(col.accessor(row), col.type).toLowerCase().includes(term));
    if (!hit) return false;
  }
  return true;
}

function compareValues(a: string | number | boolean | null | undefined, b: string | number | boolean | null | undefined): number {
  if (a == null && b == null) return 0;
  if (a == null) return -1;
  if (b == null) return 1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b), 'uk', { numeric: true });
}

/** Applies filters + global search + sort, in that order. Pure — safe to call from useMemo. */
export function applyFiltersSortSearch<T>(
  rows: T[],
  columns: DataGridColumn<T>[],
  filters: FilterState,
  search: string,
  sort: SortState | null
): T[] {
  const filtered = rows.filter(row => passesRowFilter(row, columns, filters, search));
  if (!sort) return filtered;
  const col = columns.find(c => c.id === sort.columnId);
  if (!col) return filtered;
  const dir = sort.dir === 'asc' ? 1 : -1;
  return [...filtered].sort((a, b) => dir * compareValues(col.accessor(a), col.accessor(b)));
}
