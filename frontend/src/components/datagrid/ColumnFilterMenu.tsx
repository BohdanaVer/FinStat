import { useState, useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import type { DataGridColumn } from './types';
import { buildDateTree, filterKeyLabel, type DateTreeYear } from './filterUtils';

interface ColumnFilterMenuProps<T> {
  column: DataGridColumn<T>;
  distinctValues: string[];
  selected: Set<string> | undefined;
  onChange: (next: Set<string> | undefined) => void;
  active: boolean;
}

export default function ColumnFilterMenu<T>({ column, distinctValues, selected, onChange, active }: ColumnFilterMenuProps<T>) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const dropRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<React.CSSProperties>({});
  const [search, setSearch] = useState('');

  const effectiveSelected = useMemo(
    () => selected ?? new Set(distinctValues),
    [selected, distinctValues]
  );

  const toggle = () => {
    if (!open && btnRef.current) {
      const r = btnRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - r.bottom;
      const openUp = spaceBelow < 320 && r.top > 320;
      setPos(openUp
        ? { bottom: window.innerHeight - r.top + 4, left: Math.max(4, r.left - 100) }
        : { top: r.bottom + 4, left: Math.max(4, r.left - 100) });
    }
    setOpen(o => !o);
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!btnRef.current?.contains(e.target as Node) && !dropRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const setKeys = (keys: string[], include: boolean) => {
    const next = new Set(effectiveSelected);
    for (const k of keys) { if (include) next.add(k); else next.delete(k); }
    onChange(next.size === distinctValues.length ? undefined : next);
  };

  const toggleOne = (key: string) => setKeys([key], !effectiveSelected.has(key));
  const selectAll = () => onChange(undefined);
  const clearAll = () => onChange(new Set());

  const filteredValues = useMemo(() => {
    if (!search) return distinctValues;
    const term = search.toLowerCase();
    return distinctValues.filter(v => filterKeyLabel(v).toLowerCase().includes(term));
  }, [distinctValues, search]);

  const dateTree = useMemo<DateTreeYear[] | null>(
    () => (column.type === 'date' ? buildDateTree(filteredValues) : null),
    [column.type, filteredValues]
  );

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={toggle}
        className={`ml-1 shrink-0 text-[10px] leading-none px-1 py-0.5 rounded ${active ? 'text-blue-600 bg-blue-50' : 'text-gray-300 hover:text-gray-500 hover:bg-gray-100'}`}
        title="Фільтр"
        onPointerDown={e => e.stopPropagation()}
      >
        ▾
      </button>
      {open && createPortal(
        <div
          ref={dropRef}
          className="bg-white border border-gray-200 rounded-lg shadow-xl w-64 max-h-96 flex flex-col"
          style={{ position: 'fixed', ...pos, zIndex: 9999 }}
          onPointerDown={e => e.stopPropagation()}
        >
          <div className="p-2 border-b border-gray-100">
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Пошук значення…"
              className="w-full text-xs border border-gray-300 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-400"
            />
          </div>
          <div className="flex items-center gap-2 px-2 py-1.5 border-b border-gray-100 text-[11px]">
            <button type="button" onClick={selectAll} className="text-blue-600 hover:underline">Усі</button>
            <span className="text-gray-300">·</span>
            <button type="button" onClick={clearAll} className="text-blue-600 hover:underline">Жодного</button>
          </div>
          <div className="overflow-y-auto flex-1 py-1">
            {dateTree ? (
              dateTree.map(y => (
                <DateYearRow key={y.year} year={y} effectiveSelected={effectiveSelected} setKeys={setKeys} />
              ))
            ) : (
              filteredValues.map(v => (
                <label key={v} className="flex items-center gap-2 px-3 py-1 text-xs text-gray-700 hover:bg-gray-50 cursor-pointer">
                  <input type="checkbox" checked={effectiveSelected.has(v)} onChange={() => toggleOne(v)} className="rounded shrink-0" />
                  <span className="truncate">{filterKeyLabel(v)}</span>
                </label>
              ))
            )}
            {filteredValues.length === 0 && (
              <p className="px-3 py-2 text-xs text-gray-300 italic">Нічого не знайдено</p>
            )}
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

// ─── hierarchical date tree rows ───────────────────────────────────────────────

function useIndeterminate(checked: boolean, indeterminate: boolean) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = !checked && indeterminate; }, [checked, indeterminate]);
  return ref;
}

function DateYearRow({ year, effectiveSelected, setKeys }: {
  year: DateTreeYear; effectiveSelected: Set<string>; setKeys: (keys: string[], include: boolean) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const allKeys = year.months.flatMap(m => m.days.map(d => d.key));
  const checkedCount = allKeys.filter(k => effectiveSelected.has(k)).length;
  const checked = checkedCount === allKeys.length;
  const indeterminate = checkedCount > 0 && checkedCount < allKeys.length;
  const ref = useIndeterminate(checked, indeterminate);

  return (
    <div>
      <div className="flex items-center gap-1.5 px-2 py-1 hover:bg-gray-50">
        <button type="button" onClick={() => setExpanded(e => !e)} className="text-gray-400 w-3 shrink-0">
          {expanded ? '▾' : '▸'}
        </button>
        <label className="flex items-center gap-2 text-xs font-medium text-gray-700 cursor-pointer flex-1">
          <input ref={ref} type="checkbox" checked={checked} onChange={() => setKeys(allKeys, !checked)} className="rounded shrink-0" />
          {year.year}
        </label>
      </div>
      {expanded && year.months.map(m => (
        <DateMonthRow key={m.month} year={year.year} month={m} effectiveSelected={effectiveSelected} setKeys={setKeys} />
      ))}
    </div>
  );
}

function DateMonthRow({ month, effectiveSelected, setKeys }: {
  year: string; month: DateTreeYear['months'][number]; effectiveSelected: Set<string>; setKeys: (keys: string[], include: boolean) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const keys = month.days.map(d => d.key);
  const checkedCount = keys.filter(k => effectiveSelected.has(k)).length;
  const checked = checkedCount === keys.length;
  const indeterminate = checkedCount > 0 && checkedCount < keys.length;
  const ref = useIndeterminate(checked, indeterminate);

  return (
    <div>
      <div className="flex items-center gap-1.5 pl-6 pr-2 py-1 hover:bg-gray-50">
        <button type="button" onClick={() => setExpanded(e => !e)} className="text-gray-400 w-3 shrink-0">
          {expanded ? '▾' : '▸'}
        </button>
        <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer flex-1">
          <input ref={ref} type="checkbox" checked={checked} onChange={() => setKeys(keys, !checked)} className="rounded shrink-0" />
          {month.label}
        </label>
      </div>
      {expanded && month.days.map(d => (
        <label key={d.key} className="flex items-center gap-2 pl-10 pr-2 py-1 text-xs text-gray-600 hover:bg-gray-50 cursor-pointer">
          <input
            type="checkbox"
            checked={effectiveSelected.has(d.key)}
            onChange={() => setKeys([d.key], !effectiveSelected.has(d.key))}
            className="rounded shrink-0"
          />
          {d.day}
        </label>
      ))}
    </div>
  );
}
