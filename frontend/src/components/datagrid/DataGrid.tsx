// Reusable virtualized data grid: resizable columns (first fixed, last auto-fills the viewport
// and can only grow further right), per-column Excel-style multi-select filters (hierarchical
// Рік→Місяць→День for date columns), per-column sort, global search, and export of exactly what's
// currently filtered/sorted. No pagination — the caller fetches the full scoped dataset once.
//
// UI state (widths/filters/sort/search/scroll) persists across unmount via `cacheKey` (tableCache) —
// leaving the page and coming back shows the grid exactly as it was, without refetching.

import { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import type { DataGridColumn, FilterState, SortState, DataGridPersistedState } from './types';
import { toFilterKey, buildDistinctValues, applyFiltersSortSearch } from './filterUtils';
import { exportRowsToExcel } from './exportExcel';
import ColumnFilterMenu from './ColumnFilterMenu';
import { getCached, setCached } from '../../utils/tableCache';

const DEFAULT_WIDTH = 140;
const FIRST_COL_WIDTH = 110;
const MIN_WIDTH = 70;
const ROW_HEIGHT = 30;

function widthOf<T>(col: DataGridColumn<T>, isFirst: boolean): number {
  return col.width ?? (isFirst ? FIRST_COL_WIDTH : DEFAULT_WIDTH);
}

interface DataGridProps<T> {
  rows: T[];
  columns: DataGridColumn<T>[];
  getRowId: (row: T) => string;
  cacheKey: string;
  emptyMessage?: string;
  exportFileName?: string;
  maxHeight?: number | string;
  onRowContextMenu?: (row: T, e: React.MouseEvent) => void;
  rowClassName?: (row: T) => string;
}

export default function DataGrid<T>({
  rows, columns, getRowId, cacheKey, emptyMessage = 'Дані відсутні',
  exportFileName = 'export.xlsx', maxHeight = 560, onRowContextMenu, rowClassName,
}: DataGridProps<T>) {
  const uiCacheKey = `datagrid-ui:${cacheKey}`;
  const persisted = useMemo(() => getCached<DataGridPersistedState>(uiCacheKey), [uiCacheKey]);

  const [widths, setWidths] = useState<Record<string, number>>(() => persisted?.columnWidths ?? {});
  const [filters, setFilters] = useState<FilterState>(() => {
    if (!persisted) return {};
    const restored: FilterState = {};
    for (const [colId, arr] of Object.entries(persisted.filters)) restored[colId] = new Set(arr);
    return restored;
  });
  const [sort, setSort] = useState<SortState | null>(() => persisted?.sort ?? null);
  const [search, setSearch] = useState(() => persisted?.search ?? '');
  const [pendingSearch, setPendingSearch] = useState(search);

  const parentRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(0);

  useEffect(() => {
    const el = parentRef.current;
    if (!el) return;
    const ro = new ResizeObserver(entries => setContainerWidth(entries[0].contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Persist UI state on every change (cheap in-memory write).
  useEffect(() => {
    const serializedFilters: Record<string, string[]> = {};
    for (const [colId, set] of Object.entries(filters)) if (set) serializedFilters[colId] = Array.from(set);
    setCached<DataGridPersistedState>(uiCacheKey, {
      columnWidths: widths, filters: serializedFilters, sort, search,
      scrollOffset: parentRef.current?.scrollTop ?? 0,
    });
  }, [uiCacheKey, widths, filters, sort, search]);

  const distinctValues = useMemo(() => buildDistinctValues(rows, columns), [rows, columns]);
  const visibleRows = useMemo(
    () => applyFiltersSortSearch(rows, columns, filters, search, sort),
    [rows, columns, filters, search, sort]
  );

  // Last column auto-fills any remaining viewport width; dragging it further right grows the table.
  const lastCol = columns[columns.length - 1];
  const otherWidth = columns.slice(0, -1).reduce((sum, c, i) => sum + (widths[c.id] ?? widthOf(c, i === 0)), 0);
  const lastStoredWidth = lastCol ? (widths[lastCol.id] ?? widthOf(lastCol, columns.length === 1)) : 0;
  const lastEffectiveWidth = Math.max(lastStoredWidth, containerWidth - otherWidth);

  const effectiveWidth = useCallback((col: DataGridColumn<T>, index: number): number => {
    if (col.id === lastCol?.id) return lastEffectiveWidth;
    return widths[col.id] ?? widthOf(col, index === 0);
  }, [widths, lastCol, lastEffectiveWidth]);

  const totalWidth = columns.reduce((sum, c, i) => sum + effectiveWidth(c, i), 0);

  // ── column resize (pointer drag) ──────────────────────────────────────────
  const resizingRef = useRef<{ colId: string; startX: number; startWidth: number } | null>(null);

  const startResize = (colId: string, startWidth: number) => (e: React.PointerEvent) => {
    e.preventDefault();
    resizingRef.current = { colId, startX: e.clientX, startWidth };
    const onMove = (ev: PointerEvent) => {
      const r = resizingRef.current;
      if (!r) return;
      const next = Math.max(MIN_WIDTH, r.startWidth + (ev.clientX - r.startX));
      setWidths(prev => ({ ...prev, [r.colId]: next }));
    };
    const onUp = () => {
      resizingRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // ── sort ───────────────────────────────────────────────────────────────────
  const toggleSort = (col: DataGridColumn<T>) => {
    if (col.sortable === false) return;
    setSort(prev => {
      if (!prev || prev.columnId !== col.id) return { columnId: col.id, dir: 'asc' };
      if (prev.dir === 'asc') return { columnId: col.id, dir: 'desc' };
      return null;
    });
  };

  // ── virtualization ────────────────────────────────────────────────────────
  const rowVirtualizer = useVirtualizer({
    count: visibleRows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 12,
    initialOffset: persisted?.scrollOffset ?? 0,
  });
  const virtualRows = rowVirtualizer.getVirtualItems();

  // ── toolbar actions ───────────────────────────────────────────────────────
  const activeFilterCount = Object.values(filters).filter(Boolean).length;

  const handleSearch = () => setSearch(pendingSearch.trim());
  const handleResetFilters = () => { setFilters({}); setSearch(''); setPendingSearch(''); };
  const handleResetSort = () => setSort(null);
  const handleExport = () => exportRowsToExcel(visibleRows, columns, exportFileName);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2 flex-wrap">
        <input
          value={pendingSearch}
          onChange={e => setPendingSearch(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') handleSearch(); }}
          placeholder="Пошук по таблиці…"
          className="text-xs border border-gray-300 rounded-lg px-2 py-1.5 w-56 focus:outline-none focus:ring-1 focus:ring-blue-400"
        />
        <button onClick={handleSearch} className="text-xs px-3 py-1.5 border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50">
          Пошук
        </button>
        <button
          onClick={handleResetFilters}
          disabled={activeFilterCount === 0 && !search}
          className="text-xs px-3 py-1.5 border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50 disabled:opacity-40"
        >
          Скинути всі фільтри{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
        </button>
        <button
          onClick={handleResetSort}
          disabled={!sort}
          className="text-xs px-3 py-1.5 border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50 disabled:opacity-40"
        >
          Скинути сортування
        </button>
        <div className="ml-auto flex items-center gap-3">
          <span className="text-xs text-gray-400">
            {visibleRows.length === rows.length ? `Всього: ${rows.length}` : `Показано: ${visibleRows.length} з ${rows.length}`}
          </span>
          <button onClick={handleExport} className="text-xs px-3 py-1.5 bg-green-600 text-white rounded-lg hover:bg-green-700">
            Завантажити в Excel
          </button>
        </div>
      </div>

      <div className="border border-gray-200 rounded-xl overflow-hidden">
        <div ref={parentRef} className="overflow-auto" style={{ maxHeight }}>
          <div style={{ width: Math.max(totalWidth, containerWidth) }}>
            {/* header */}
            <div className="sticky top-0 z-10 bg-gray-50 border-b border-gray-200 flex" role="row">
              {columns.map((col, i) => {
                const w = effectiveWidth(col, i);
                const isLast = col.id === lastCol?.id;
                const sortedHere = sort?.columnId === col.id;
                return (
                  <div
                    key={col.id}
                    role="columnheader"
                    style={{ width: w, minWidth: w, maxWidth: w }}
                    className="relative shrink-0 flex items-center gap-0.5 px-2 py-2 text-xs font-medium text-gray-600 border-r border-gray-200 last:border-r-0 select-none"
                  >
                    <span
                      onClick={() => toggleSort(col)}
                      className={`truncate flex-1 ${col.sortable === false ? '' : 'cursor-pointer hover:text-gray-900'}`}
                      title={col.header}
                    >
                      {col.header}
                    </span>
                    {col.sortable !== false && (
                      <span className="text-[10px] text-gray-300 shrink-0">
                        {sortedHere ? (sort!.dir === 'asc' ? '↑' : '↓') : '↕'}
                      </span>
                    )}
                    {col.filterable !== false && (
                      <ColumnFilterMenu
                        column={col}
                        distinctValues={distinctValues[col.id] ?? []}
                        selected={filters[col.id]}
                        active={!!filters[col.id]}
                        onChange={next => setFilters(prev => ({ ...prev, [col.id]: next }))}
                      />
                    )}
                    {i > 0 && (
                      <div
                        onPointerDown={startResize(col.id, w)}
                        className="absolute top-0 right-0 h-full w-1.5 cursor-col-resize hover:bg-blue-300/60"
                        title={isLast ? 'Тягнути вправо — розширити таблицю' : 'Змінити ширину'}
                      />
                    )}
                  </div>
                );
              })}
            </div>

            {/* virtualized body */}
            <div style={{ height: rowVirtualizer.getTotalSize(), position: 'relative' }}>
              {virtualRows.map(vRow => {
                const row = visibleRows[vRow.index];
                return (
                  <div
                    key={getRowId(row)}
                    role="row"
                    style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: vRow.size, transform: `translateY(${vRow.start}px)` }}
                    className={`flex border-b border-gray-100 hover:bg-gray-50 ${rowClassName?.(row) ?? ''}`}
                    onContextMenu={onRowContextMenu ? e => { e.preventDefault(); onRowContextMenu(row, e); } : undefined}
                  >
                    {columns.map((col, i) => {
                      const w = effectiveWidth(col, i);
                      const raw = col.accessor(row);
                      const defaultText = raw === null || raw === undefined ? ''
                        : col.type === 'boolean' ? (raw ? 'Так' : 'Ні')
                        : String(raw);
                      return (
                        <div
                          key={col.id}
                          role="cell"
                          style={{ width: w, minWidth: w, maxWidth: w }}
                          className="shrink-0 px-2 py-1.5 text-xs text-gray-700 border-r border-gray-100 last:border-r-0 truncate"
                          title={typeof raw === 'string' ? raw : undefined}
                        >
                          {col.render ? col.render(row) : defaultText}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        {rows.length === 0 && <p className="text-center text-sm text-gray-400 py-10">{emptyMessage}</p>}
        {rows.length > 0 && visibleRows.length === 0 && (
          <p className="text-center text-sm text-gray-400 py-10">Жоден рядок не відповідає фільтру/пошуку</p>
        )}
      </div>
    </div>
  );
}

// Re-exported so callers can build filter-friendly accessors without importing internals directly.
export { toFilterKey };
