import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import DataGrid from '../datagrid/DataGrid';
import type { DataGridColumn } from '../datagrid/types';
import {
  getMedicalCases,
  getDictionary,
  getCasesStats,
  deleteCasesForMonth,
  deleteCasesWithNoDate,
  deleteCaseById,
  updateCase,
  type MedicalCaseDto,
  type DictionaryVariableDto,
  type UpdateMedicalCaseRequest,
} from '../../api/import';
import { getCached, setCached } from '../../utils/tableCache';
import ImportStats from './ImportStats';
import ZvitStats from './ZvitStats';

const MONTHS = [
  'Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень',
  'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень',
];
const UA_MONTHS_GEN = [
  'січня','лютого','березня','квітня','травня','червня',
  'липня','серпня','вересня','жовтня','листопада','грудня',
];

const CURRENT_YEAR = new Date().getFullYear();
const YEAR_OPTIONS = Array.from({ length: 6 }, (_, i) => CURRENT_YEAR - i);
const LARGE_RANGE_MONTHS = 6;

interface RangeGate { yearFrom: number; monthFrom: number; yearTo: number; monthTo: number; }

const GATE_CACHE_KEY = 'medical-cases:gate';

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

function dataCacheKey(noDateMode: boolean, gate: RangeGate): string {
  return noDateMode ? 'medical-cases:data:no-date' : `medical-cases:data:${gate.yearFrom}-${gate.monthFrom}_${gate.yearTo}-${gate.monthTo}`;
}

function toDateInput(s: string | null): string {
  return s ? s.substring(0, 10) : '';
}

function fmtDate(s: string | null): string {
  return s ? new Date(s).toLocaleDateString('uk-UA') : '';
}

function caseToForm(c: MedicalCaseDto): UpdateMedicalCaseRequest {
  return {
    idEmz: c.idEmz,
    reportYear: c.reportYear,
    reportMonth: c.reportMonth,
    packageCode: c.packageCode,
    serviceCode: c.serviceCode,
    treatmentDuration: c.treatmentDuration,
    mainDiagnosis: c.mainDiagnosis,
    doctorName: c.doctorName,
    startDate: toDateInput(c.startDate),
    endDate: toDateInput(c.endDate),
    esoDate: toDateInput(c.esoDate),
    statInclusion: c.statInclusion,
    reportInclusion: c.reportInclusion,
    reportPayableAmount: c.reportPayableAmount,
  };
}

interface CtxMenu { x: number; y: number; row: MedicalCaseDto; }

export default function MedicalCasesTable() {
  const [gate, setGate] = useState<RangeGate>(() => {
    const cached = getCached<RangeGate>(GATE_CACHE_KEY);
    const now = new Date();
    return cached ?? { yearFrom: now.getFullYear(), monthFrom: now.getMonth() + 1, yearTo: now.getFullYear(), monthTo: now.getMonth() + 1 };
  });
  const [noDateMode, setNoDateMode] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const [cases, setCases] = useState<MedicalCaseDto[]>([]);
  const [dictionary, setDictionary] = useState<DictionaryVariableDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [hiddenCols, setHiddenCols] = useState<Set<string>>(
    () => new Set(['id', 'idEmz', 'packageCode', 'serviceCode', 'interventionsCodes', 'startDate', 'endDate'])
  );

  const [statsKey, setStatsKey] = useState(0);
  const bumpStats = () => setStatsKey((k) => k + 1);

  const [ctxMenu, setCtxMenu] = useState<CtxMenu | null>(null);

  const [editRow, setEditRow] = useState<MedicalCaseDto | null>(null);
  const [editForm, setEditForm] = useState<UpdateMedicalCaseRequest | null>(null);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  useEffect(() => {
    getDictionary()
      .then(({ data }) => setDictionary(data))
      .catch(() => console.error('Не вдалося завантажити словник показників'));
  }, []);

  // Show cached data instantly on mount (survives leaving/returning to the page); an explicit
  // "Завантажити" click is still required after a real page reload or when nothing is cached yet.
  useEffect(() => {
    const cached = getCached<MedicalCaseDto[]>(dataCacheKey(noDateMode, gate));
    if (cached) { setCases(cached); setLoaded(true); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!ctxMenu) return;
    const close = () => setCtxMenu(null);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [ctxMenu]);

  const fetchData = useCallback((g: RangeGate, noDate: boolean) => {
    setLoading(true);
    getMedicalCases(noDate
      ? { noDate: true }
      : { yearFrom: g.yearFrom, monthFrom: g.monthFrom, yearTo: g.yearTo, monthTo: g.monthTo }
    ).then(({ data }) => {
      setCases(data);
      setCached(dataCacheKey(noDate, g), data);
      setLoaded(true);
    }).catch(() => setDeleteError('Не вдалося завантажити дані'))
      .finally(() => setLoading(false));
  }, []);

  const handleLoad = () => {
    setCached(GATE_CACHE_KEY, gate);
    fetchData(gate, noDateMode);
  };

  const handleDeleteMonth = () => {
    if (!window.confirm(`Видалити всі епізоди за ${UA_MONTHS_GEN[gate.monthFrom - 1]} ${gate.yearFrom}${monthSpan(gate) > 1 ? ` — ${UA_MONTHS_GEN[gate.monthTo - 1]} ${gate.yearTo}` : ''}? Перерахунки залишаться, але втратять прив'язку.`)) return;
    setDeleting(true);
    setDeleteError(null);
    // Delete-by-month endpoint is still per-month for safety; loop across the selected range.
    Promise.all(monthsInRange(gate).map(({ year, month }) => deleteCasesForMonth(year, month)))
      .then(() => { setCases([]); setLoaded(false); bumpStats(); })
      .catch(() => setDeleteError('Не вдалося видалити'))
      .finally(() => setDeleting(false));
  };

  const handleDeleteNoDate = () => {
    if (!window.confirm('Видалити всі записи без дати? Перерахунки залишаться, але втратять прив\'язку.')) return;
    setDeleting(true);
    setDeleteError(null);
    deleteCasesWithNoDate()
      .then(() => { setCases([]); setLoaded(false); bumpStats(); })
      .catch(() => setDeleteError('Не вдалося видалити'))
      .finally(() => setDeleting(false));
  };

  const handleDeleteRow = (row: MedicalCaseDto) => {
    setCtxMenu(null);
    if (!window.confirm(`Видалити епізод ${row.idEmz}?`)) return;
    const prev = cases;
    const next = cases.filter((c) => c.id !== row.id);
    setCases(next);
    deleteCaseById(row.id)
      .then(() => { setCached(dataCacheKey(noDateMode, gate), next); bumpStats(); })
      .catch(() => { setCases(prev); setDeleteError('Не вдалося видалити рядок'); });
  };

  const handleEditOpen = (row: MedicalCaseDto) => {
    setCtxMenu(null);
    setEditRow(row);
    setEditForm(caseToForm(row));
    setEditError(null);
  };

  const handleEditSave = () => {
    if (!editRow || !editForm) return;
    setEditSaving(true);
    setEditError(null);
    updateCase(editRow.id, editForm)
      .then(({ data }) => {
        const next = cases.map((c) => c.id === data.id ? data : c);
        setCases(next);
        setCached(dataCacheKey(noDateMode, gate), next);
        setEditRow(null);
        setEditForm(null);
      })
      .catch(() => setEditError('Не вдалося зберегти зміни'))
      .finally(() => setEditSaving(false));
  };

  const keyToShortName = useMemo(() => {
    const map: Record<string, string> = {};
    dictionary.forEach((v) => { map[v.systemKey] = v.shortName; });
    return map;
  }, [dictionary]);

  const dynamicKeys = useMemo(() => {
    const keys = new Set<string>();
    cases.forEach((c) => Object.keys(c.dynamicData).forEach((k) => keys.add(k)));
    return Array.from(keys);
  }, [cases]);

  const allColumns = useMemo<DataGridColumn<MedicalCaseDto>[]>(() => {
    const core: DataGridColumn<MedicalCaseDto>[] = [
      { id: 'idEmz', header: 'ID ЕМЗ', accessor: (r) => r.idEmz, width: 110 },
      { id: 'reportYear', header: 'Рік', accessor: (r) => r.reportYear, type: 'number', width: 80 },
      { id: 'reportMonth', header: 'Місяць', accessor: (r) => r.reportMonth, type: 'number', width: 80 },
      { id: 'packageCode', header: 'Пакет (код)', accessor: (r) => r.packageCode, width: 100 },
      { id: 'serviceCode', header: 'Послуга (код)', accessor: (r) => r.serviceCode, width: 110 },
      { id: 'treatmentDuration', header: 'Тривалість лікування', accessor: (r) => r.treatmentDuration, type: 'number' },
      { id: 'interventionsCodes', header: 'Втручання', accessor: (r) => r.interventionsCodes?.join(', ') ?? '' },
      { id: 'mainDiagnosis', header: 'Діагноз', accessor: (r) => r.mainDiagnosis },
      { id: 'statInclusion', header: 'У статистиці', type: 'boolean', accessor: (r) => r.statInclusion },
      { id: 'reportInclusion', header: 'У звіті', type: 'boolean', accessor: (r) => r.reportInclusion },
      { id: 'doctorName', header: 'Лікар', accessor: (r) => r.doctorDisplayName ?? r.doctorName, width: 160 },
      { id: 'reportPayableAmount', header: 'Сума до сплати', type: 'number', accessor: (r) => r.reportPayableAmount },
      {
        id: 'startDate', header: 'Дата початку', type: 'date',
        accessor: (r) => r.startDate, exportAccessor: (r) => fmtDate(r.startDate), render: (r) => fmtDate(r.startDate),
      },
      {
        id: 'endDate', header: 'Дата закінчення', type: 'date',
        accessor: (r) => r.endDate, exportAccessor: (r) => fmtDate(r.endDate), render: (r) => fmtDate(r.endDate),
      },
      {
        id: 'esoDate', header: 'Внесено до ЕСОЗ', type: 'date',
        accessor: (r) => r.esoDate, exportAccessor: (r) => fmtDate(r.esoDate), render: (r) => fmtDate(r.esoDate),
      },
      {
        id: 'adjustmentAmounts', header: 'Перерахунки', filterable: false,
        accessor: (r) => r.adjustmentAmounts.length > 0 ? r.adjustmentAmounts.map((a) => a.toFixed(2)).join('; ') : '',
      },
    ];
    const dynamic: DataGridColumn<MedicalCaseDto>[] = dynamicKeys.map((key) => ({
      id: key,
      header: keyToShortName[key] ?? key,
      accessor: (row) => { const v = row.dynamicData[key]; return v != null ? String(v) : ''; },
    }));
    return [...core, ...dynamic];
  }, [dynamicKeys, keyToShortName]);

  const visibleColumns = useMemo(
    () => allColumns.filter((c) => !hiddenCols.has(c.id)),
    [allColumns, hiddenCols]
  );

  const toggleColumn = (id: string) =>
    setHiddenCols((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const span = monthSpan(gate);

  return (
    <div className="flex flex-col gap-4">
      <ImportStats loader={getCasesStats} refreshKey={statsKey} />
      <ZvitStats refreshKey={statsKey} />

      {/* Gate */}
      <div className="flex items-end gap-3 flex-wrap">
        <label className="flex items-center gap-2 text-xs text-gray-600 cursor-pointer self-end pb-1.5">
          <input
            type="checkbox"
            checked={noDateMode}
            onChange={(e) => { setNoDateMode(e.target.checked); setLoaded(false); setCases([]); }}
            className="rounded"
          />
          Без дати
        </label>
        <div className="flex flex-col gap-1">
          <label className={`text-xs ${noDateMode ? 'text-gray-300' : 'text-gray-500'}`}>Від (рік)</label>
          <select value={gate.yearFrom} disabled={noDateMode}
            onChange={(e) => setGate((g) => ({ ...g, yearFrom: Number(e.target.value) }))}
            className="text-xs border border-gray-300 rounded-lg px-2 py-1.5 disabled:text-gray-300 disabled:border-gray-200">
            {YEAR_OPTIONS.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className={`text-xs ${noDateMode ? 'text-gray-300' : 'text-gray-500'}`}>Від (місяць)</label>
          <select value={gate.monthFrom} disabled={noDateMode}
            onChange={(e) => setGate((g) => ({ ...g, monthFrom: Number(e.target.value) }))}
            className="text-xs border border-gray-300 rounded-lg px-2 py-1.5 disabled:text-gray-300 disabled:border-gray-200">
            {MONTHS.map((m, i) => <option key={i + 1} value={i + 1}>{m}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className={`text-xs ${noDateMode ? 'text-gray-300' : 'text-gray-500'}`}>До (рік)</label>
          <select value={gate.yearTo} disabled={noDateMode}
            onChange={(e) => setGate((g) => ({ ...g, yearTo: Number(e.target.value) }))}
            className="text-xs border border-gray-300 rounded-lg px-2 py-1.5 disabled:text-gray-300 disabled:border-gray-200">
            {YEAR_OPTIONS.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className={`text-xs ${noDateMode ? 'text-gray-300' : 'text-gray-500'}`}>До (місяць)</label>
          <select value={gate.monthTo} disabled={noDateMode}
            onChange={(e) => setGate((g) => ({ ...g, monthTo: Number(e.target.value) }))}
            className="text-xs border border-gray-300 rounded-lg px-2 py-1.5 disabled:text-gray-300 disabled:border-gray-200">
            {MONTHS.map((m, i) => <option key={i + 1} value={i + 1}>{m}</option>)}
          </select>
        </div>
        <button onClick={handleLoad} className="text-xs px-4 py-1.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors">
          Завантажити
        </button>
        {loaded && (
          <button
            onClick={noDateMode ? handleDeleteNoDate : handleDeleteMonth}
            disabled={deleting}
            className="text-xs px-4 py-1.5 border border-red-300 text-red-600 rounded-lg hover:bg-red-50 disabled:opacity-50 transition-colors"
          >
            {deleting ? 'Видалення…' : noDateMode ? 'Видалити всі без дати' : 'Видалити період'}
          </button>
        )}
        {!noDateMode && span > LARGE_RANGE_MONTHS && (
          <span className="text-xs text-amber-600">⚠ Великий діапазон ({span} міс.) — завантаження може зайняти час</span>
        )}
      </div>

      {deleteError && <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{deleteError}</div>}

      {!loaded && !loading && (
        <p className="text-sm text-gray-400 text-center py-10">
          {noDateMode ? 'Натисніть «Завантажити» щоб переглянути записи без дати' : 'Оберіть період та натисніть «Завантажити»'}
        </p>
      )}

      {loading && (
        <p className="text-sm text-blue-500 text-center py-10">Завантаження…</p>
      )}

      {loaded && !loading && (
        <>
          <div className="flex items-center gap-2 flex-wrap">
            <button onClick={() => setSidebarOpen(!sidebarOpen)} className="text-xs px-3 py-1.5 border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50">
              Налаштування колонок
            </button>
          </div>

          <div className="flex gap-4">
            {sidebarOpen && (
              <aside className="w-56 border border-gray-200 rounded-xl p-3 flex flex-col gap-1 bg-white shrink-0 self-start">
                <p className="text-xs font-semibold text-gray-500 mb-1">Видимість колонок</p>
                {allColumns.map((col) => (
                  <label key={col.id} className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                    <input type="checkbox" checked={!hiddenCols.has(col.id)} onChange={() => toggleColumn(col.id)} className="rounded" />
                    {col.header}
                  </label>
                ))}
              </aside>
            )}

            <div className="flex-1 min-w-0">
              <DataGrid
                rows={cases}
                columns={visibleColumns}
                getRowId={(r) => r.id}
                cacheKey={`medical-cases:${noDateMode ? 'no-date' : `${gate.yearFrom}-${gate.monthFrom}_${gate.yearTo}-${gate.monthTo}`}`}
                exportFileName="medical_cases.xlsx"
                onRowContextMenu={(row, e) => setCtxMenu({ x: e.clientX, y: e.clientY, row })}
                emptyMessage="Дані відсутні"
              />
            </div>
          </div>
        </>
      )}

      {/* Context menu */}
      {ctxMenu && createPortal(
        <div
          style={{ position: 'fixed', top: ctxMenu.y, left: ctxMenu.x, zIndex: 9999 }}
          className="bg-white border border-gray-200 rounded-lg shadow-lg py-1 min-w-36"
        >
          <button onClick={() => handleEditOpen(ctxMenu.row)} className="w-full text-left text-xs px-4 py-2 hover:bg-gray-50 text-gray-700">Редагувати</button>
          <button onClick={() => handleDeleteRow(ctxMenu.row)} className="w-full text-left text-xs px-4 py-2 hover:bg-red-50 text-red-600">Видалити</button>
        </div>,
        document.body
      )}

      {/* Edit modal */}
      {editRow && editForm && createPortal(
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200">
              <h2 className="text-sm font-semibold text-gray-800">Редагування епізоду</h2>
              <button onClick={() => { setEditRow(null); setEditForm(null); }} className="text-gray-400 hover:text-gray-600 text-lg leading-none">×</button>
            </div>
            <div className="overflow-y-auto px-5 py-4 flex flex-col gap-3">
              {editError && <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">{editError}</p>}

              {([
                ['ID ЕМЗ', 'idEmz', 'text'],
                ['Рік', 'reportYear', 'number'],
                ['Місяць (1-12)', 'reportMonth', 'number'],
                ['Код пакету', 'packageCode', 'text'],
                ['Код послуги', 'serviceCode', 'text'],
                ['Тривалість лікування', 'treatmentDuration', 'number'],
                ['Діагноз', 'mainDiagnosis', 'text'],
                ['Лікар', 'doctorName', 'text'],
                ['Дата початку', 'startDate', 'date'],
                ['Дата закінчення', 'endDate', 'date'],
                ['Дата ЕСОЗ', 'esoDate', 'date'],
                ['Сума до сплати', 'reportPayableAmount', 'number'],
              ] as [string, keyof UpdateMedicalCaseRequest, string][]).map(([label, field, type]) => (
                <div key={field} className="flex flex-col gap-0.5">
                  <label className="text-xs text-gray-500">{label}</label>
                  <input
                    type={type}
                    value={(editForm[field] as string | number | null) ?? ''}
                    onChange={(e) => {
                      const raw = e.target.value;
                      const val = raw === '' ? null : type === 'number' ? Number(raw) : raw;
                      setEditForm((f) => f ? { ...f, [field]: val } : f);
                    }}
                    className="text-xs border border-gray-300 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-blue-400"
                  />
                </div>
              ))}

              {(['statInclusion', 'reportInclusion'] as const).map((field) => (
                <div key={field} className="flex flex-col gap-0.5">
                  <label className="text-xs text-gray-500">{field === 'statInclusion' ? 'У статистиці' : 'У звіті'}</label>
                  <select
                    value={editForm[field] === null ? '' : editForm[field] ? 'true' : 'false'}
                    onChange={(e) => {
                      const val = e.target.value === '' ? null : e.target.value === 'true';
                      setEditForm((f) => f ? { ...f, [field]: val } : f);
                    }}
                    className="text-xs border border-gray-300 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-blue-400"
                  >
                    <option value="">не вказано</option>
                    <option value="true">Так</option>
                    <option value="false">Ні</option>
                  </select>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 px-5 py-4 border-t border-gray-200">
              <button onClick={() => { setEditRow(null); setEditForm(null); }} className="text-xs px-4 py-1.5 border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50">Скасувати</button>
              <button onClick={handleEditSave} disabled={editSaving} className="text-xs px-4 py-1.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
                {editSaving ? 'Збереження…' : 'Зберегти'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
