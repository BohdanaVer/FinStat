import { useMemo, useState, useEffect } from 'react';
import DataGrid from '../datagrid/DataGrid';
import type { DataGridColumn } from '../datagrid/types';
import { getAdjustments, getAdjustmentsStats, deleteAdjustmentsForMonth, type CaseAdjustmentDto } from '../../api/import';
import { getCached, setCached } from '../../utils/tableCache';
import ImportStats from './ImportStats';

const UA_MONTHS_GEN = [
  'січня','лютого','березня','квітня','травня','червня',
  'липня','серпня','вересня','жовтня','листопада','грудня',
];

const MONTHS = [
  'Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень',
  'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень',
];

const CURRENT_YEAR = new Date().getFullYear();
const YEAR_OPTIONS = Array.from({ length: 6 }, (_, i) => CURRENT_YEAR - i);
const LARGE_RANGE_MONTHS = 6;

interface RangeGate { yearFrom: number; monthFrom: number; yearTo: number; monthTo: number; }

const GATE_CACHE_KEY = 'adjustments:gate';

function monthSpan(g: RangeGate): number {
  return (g.yearTo - g.yearFrom) * 12 + (g.monthTo - g.monthFrom) + 1;
}

function monthsInRange(g: RangeGate): { year: number; month: number }[] {
  const result: { year: number; month: number }[] = [];
  let y = g.yearFrom, m = g.monthFrom;
  while (y < g.yearTo || (y === g.yearTo && m <= g.monthTo)) {
    result.push({ year: y, month: m });
    m++;
    if (m > 12) { m = 1; y++; }
  }
  return result;
}

function dataCacheKey(g: RangeGate): string {
  return `adjustments:data:${g.yearFrom}-${g.monthFrom}_${g.yearTo}-${g.monthTo}`;
}

export default function AdjustmentsTable() {
  const [gate, setGate] = useState<RangeGate>(() => {
    const cached = getCached<RangeGate>(GATE_CACHE_KEY);
    const now = new Date();
    return cached ?? { yearFrom: now.getFullYear(), monthFrom: now.getMonth() + 1, yearTo: now.getFullYear(), monthTo: now.getMonth() + 1 };
  });
  const [loaded, setLoaded]         = useState(false);
  const [loading, setLoading]       = useState(false);
  const [deleting, setDeleting]     = useState(false);
  const [error, setError]           = useState<string | null>(null);
  const [statsKey, setStatsKey]     = useState(0);
  const [adjustments, setAdjustments] = useState<CaseAdjustmentDto[]>([]);

  // Show cached data instantly on mount — leaving and returning to this tab doesn't refetch.
  useEffect(() => {
    const cached = getCached<CaseAdjustmentDto[]>(dataCacheKey(gate));
    if (cached) { setAdjustments(cached); setLoaded(true); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const dynamicKeys = useMemo(() => {
    const keys = new Set<string>();
    adjustments.forEach((a) => Object.keys(a.dynamicData ?? {}).forEach((k) => keys.add(k)));
    return Array.from(keys).sort();
  }, [adjustments]);

  const columns = useMemo<DataGridColumn<CaseAdjustmentDto>[]>(() => [
    { id: 'idEmz', header: 'ID ЕМЗ', accessor: (a) => a.idEmz, width: 110 },
    { id: 'reportYear', header: 'Рік', accessor: (a) => a.reportYear, type: 'number', width: 80 },
    { id: 'reportMonth', header: 'Місяць', accessor: (a) => a.reportMonth, type: 'number', width: 80 },
    { id: 'amount', header: 'Сума', accessor: (a) => a.amount, type: 'number', render: (a) => a.amount.toFixed(2) },
    { id: 'packageCode', header: 'Пакет (код)', accessor: (a) => a.packageCode, width: 100 },
    { id: 'serviceCode', header: 'Послуга (код)', accessor: (a) => a.serviceCode, width: 110 },
    { id: 'reason', header: 'Причина', accessor: (a) => a.reason, width: 220 },
    ...dynamicKeys.map((k): DataGridColumn<CaseAdjustmentDto> => ({
      id: k,
      header: k,
      accessor: (a) => { const v = a.dynamicData?.[k]; return v == null ? '' : String(v); },
    })),
  ], [dynamicKeys]);

  const handleLoad = () => {
    setLoading(true);
    setError(null);
    setCached(GATE_CACHE_KEY, gate);
    getAdjustments(gate.yearFrom, gate.monthFrom, gate.yearTo, gate.monthTo)
      .then(({ data }) => { setAdjustments(data); setCached(dataCacheKey(gate), data); setLoaded(true); })
      .catch(() => setError('Не вдалося завантажити перерахунки'))
      .finally(() => setLoading(false));
  };

  const handleDeleteMonth = () => {
    if (!window.confirm(`Видалити всі перерахунки за ${UA_MONTHS_GEN[gate.monthFrom - 1]} ${gate.yearFrom}${monthSpan(gate) > 1 ? ` — ${UA_MONTHS_GEN[gate.monthTo - 1]} ${gate.yearTo}` : ''}?`)) return;
    setDeleting(true);
    setError(null);
    Promise.all(monthsInRange(gate).map(({ year, month }) => deleteAdjustmentsForMonth(year, month)))
      .then(() => { setAdjustments([]); setLoaded(false); setStatsKey((k) => k + 1); })
      .catch(() => setError('Не вдалося видалити'))
      .finally(() => setDeleting(false));
  };

  const span = monthSpan(gate);

  return (
    <div className="flex flex-col gap-4">
      <ImportStats loader={getAdjustmentsStats} refreshKey={statsKey} />

      <div className="flex items-end gap-3 flex-wrap">
        <div className="flex flex-col gap-1">
          <label className="text-xs text-gray-500">Від (рік)</label>
          <select value={gate.yearFrom} onChange={(e) => setGate((g) => ({ ...g, yearFrom: Number(e.target.value) }))} className="text-xs border border-gray-300 rounded-lg px-2 py-1.5">
            {YEAR_OPTIONS.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-gray-500">Від (місяць)</label>
          <select value={gate.monthFrom} onChange={(e) => setGate((g) => ({ ...g, monthFrom: Number(e.target.value) }))} className="text-xs border border-gray-300 rounded-lg px-2 py-1.5">
            {MONTHS.map((m, i) => <option key={i + 1} value={i + 1}>{m}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-gray-500">До (рік)</label>
          <select value={gate.yearTo} onChange={(e) => setGate((g) => ({ ...g, yearTo: Number(e.target.value) }))} className="text-xs border border-gray-300 rounded-lg px-2 py-1.5">
            {YEAR_OPTIONS.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-gray-500">До (місяць)</label>
          <select value={gate.monthTo} onChange={(e) => setGate((g) => ({ ...g, monthTo: Number(e.target.value) }))} className="text-xs border border-gray-300 rounded-lg px-2 py-1.5">
            {MONTHS.map((m, i) => <option key={i + 1} value={i + 1}>{m}</option>)}
          </select>
        </div>
        <button
          onClick={handleLoad}
          className="text-xs px-4 py-1.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
        >
          Завантажити
        </button>
        {loaded && (
          <button
            onClick={handleDeleteMonth}
            disabled={deleting}
            className="text-xs px-4 py-1.5 border border-red-300 text-red-600 rounded-lg hover:bg-red-50 disabled:opacity-50 transition-colors"
          >
            {deleting ? 'Видалення…' : 'Видалити період'}
          </button>
        )}
        {span > LARGE_RANGE_MONTHS && (
          <span className="text-xs text-amber-600">⚠ Великий діапазон ({span} міс.) — завантаження може зайняти час</span>
        )}
      </div>

      {error && <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}

      {!loaded && !loading && !error && (
        <p className="text-sm text-gray-400 text-center py-10">
          Оберіть період та натисніть «Завантажити»
        </p>
      )}

      {loading && <p className="text-sm text-blue-500 text-center py-10">Завантаження...</p>}

      {loaded && !loading && (
        <DataGrid
          rows={adjustments}
          columns={columns}
          getRowId={(a) => a.id}
          cacheKey={`adjustments:${gate.yearFrom}-${gate.monthFrom}_${gate.yearTo}-${gate.monthTo}`}
          exportFileName={`перерахунки_${gate.yearFrom}_${String(gate.monthFrom).padStart(2, '0')}.xlsx`}
          emptyMessage="Дані відсутні"
        />
      )}
    </div>
  );
}
