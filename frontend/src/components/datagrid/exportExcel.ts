import * as XLSX from 'xlsx';
import type { DataGridColumn } from './types';

/** Exports exactly the given (already filtered/sorted) rows, in that order — 100% client-side. */
export function exportRowsToExcel<T>(
  rows: T[],
  columns: DataGridColumn<T>[],
  fileName: string,
  sheetName = 'Дані'
): void {
  const headers = columns.map(c => c.header);
  const body = rows.map(row => columns.map(c => {
    const v = (c.exportAccessor ?? c.accessor)(row);
    if (v === null || v === undefined) return '';
    return c.type === 'boolean' && typeof v === 'boolean' ? (v ? 'Так' : 'Ні') : v;
  }));
  const ws = XLSX.utils.aoa_to_sheet([headers, ...body]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  XLSX.writeFile(wb, fileName);
}
