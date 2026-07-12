// Generic reusable data grid: resizable columns, per-column Excel-style multi-select filters
// (with a hierarchical Рік→Місяць→День picker for date columns), per-column sort, global search,
// row virtualization (no pagination), and export of exactly what's currently filtered/sorted.

import type { ReactNode } from 'react';

export type DataGridColumnType = 'text' | 'number' | 'date' | 'boolean';

export interface DataGridColumn<T> {
  id: string;
  header: string;
  /** Raw value used for filtering/sorting. Dates: ISO string or null (parsed for the Y/M/D filter tree). */
  accessor: (row: T) => string | number | boolean | null | undefined;
  /** Value written to the exported Excel cell; defaults to `accessor`. Use for human-formatted dates etc. */
  exportAccessor?: (row: T) => string | number | boolean | null | undefined;
  type?: DataGridColumnType;
  /** Initial width in px. */
  width?: number;
  /** Resize floor in px (default 70). */
  minWidth?: number;
  sortable?: boolean;
  filterable?: boolean;
  /** Optional custom cell content; falls back to the stringified accessor value. */
  render?: (row: T) => ReactNode;
}

export interface SortState {
  columnId: string;
  dir: 'asc' | 'desc';
}

/** Per-column included-value set. Absent/undefined column entry = no filter (everything included). */
export type FilterState = Record<string, Set<string> | undefined>;

export interface DataGridPersistedState {
  columnWidths: Record<string, number>;
  filters: Record<string, string[]>; // serialized Sets
  sort: SortState | null;
  search: string;
  scrollOffset: number;
}
