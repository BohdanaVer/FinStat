import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  useReactTable,
  getCoreRowModel,
  flexRender,
  type ColumnDef,
  type VisibilityState,
  type SortingState,
} from '@tanstack/react-table';
import * as XLSX from 'xlsx';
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
  type MedicalCasePage,
  type UpdateMedicalCaseRequest,
} from '../../api/import';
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

const SORTABLE_COLS = new Set([
  'reportYear', 'reportMonth', 'doctorName', 'packageCode', 'reportPayableAmount', 'esoDate',
]);

const CURRENT_YEAR = new Date().getFullYear();
const YEAR_OPTIONS = Array.from({ length: 6 }, (_, i) => CURRENT_YEAR - i);

function toDateInput(s: string | null): string {
  return s ? s.substring(0, 10) : '';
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

export interface TableState {
  year: number;
  month: number;
  doctorName: string;
  packageCode: string;
  mainDiagnosis: string;
  page: number;
  sortBy: string;
  sortDir: 'asc' | 'desc';
}

interface Props {
  tableState?: TableState;
  onTableStateChange?: (s: TableState) => void;
}

export default function MedicalCasesTable({ tableState, onTableStateChange }: Props) {
  const [gateYear, setGateYear] = useState<number>(tableState?.year ?? CURRENT_YEAR);
  const [gateMonth, setGateMonth] = useState<number>(tableState?.month ?? new Date().getMonth() + 1);
  const [noDateMode, setNoDateMode] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const [pageMeta, setPageMeta] = useState<Omit<MedicalCasePage, 'content'> | null>(null);
  const [cases, setCases] = useState<MedicalCaseDto[]>([]);
  const [dictionary, setDictionary] = useState<DictionaryVariableDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [filters, setFilters] = useState({
    doctorName: tableState?.doctorName ?? '',
    packageCode: tableState?.packageCode ?? '',
    mainDiagnosis: tableState?.mainDiagnosis ?? '',
  });
  const [page, setPage] = useState(tableState?.page ?? 0);
  const [sorting, setSorting] = useState<SortingState>(
    tableState ? [{ id: tableState.sortBy, desc: tableState.sortDir === 'desc' }] : [{ id: 'reportYear', desc: true }]
  );
  const [statsKey, setStatsKey] = useState(0);
  const bumpStats = () => setStatsKey((k) => k + 1);

  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({
    id: false, idEmz: false, packageCode: false, serviceCode: false,
    interventionsCodes: false, startDate: false, endDate: false,
  });

  // Context menu
  const [ctxMenu, setCtxMenu] = useState<CtxMenu | null>(null);
  const ctxRef = useRef<HTMLDivElement | null>(null);

  // Edit modal
  const [editRow, setEditRow] = useState<MedicalCaseDto | null>(null);
  const [editForm, setEditForm] = useState<UpdateMedicalCaseRequest | null>(null);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    getDictionary()
      .then(({ data }) => setDictionary(data))
      .catch(() => console.error('Не вдалося завантажити словник показників'));
  }, []);

  useEffect(() => {
    if (!ctxMenu) return;
    const close = (e: MouseEvent) => {
      if (ctxRef.current && !ctxRef.current.contains(e.target as Node)) setCtxMenu(null);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [ctxMenu]);

  const fetchData = useCallback((
    year: number, month: number, noDate: boolean,
    f: typeof filters, pg: number, sort: SortingState
  ) => {
    setLoading(true);
    const sortCol = sort[0] ?? { id: 'reportYear', desc: true };
    getMedicalCases({
      ...(noDate ? { noDate: true } : { year, month }),
      doctorName: f.doctorName || undefined,
      packageCode: f.packageCode || undefined,
      mainDiagnosis: f.mainDiagnosis || undefined,
      page: pg,
      size: 50,
      sortBy: sortCol.id,
      sortDir: sortCol.desc ? 'desc' : 'asc',
    }).then(({ data }) => {
      setCases(data.content);
      setPageMeta({ totalElements: data.totalElements, totalPages: data.totalPages, page: data.page, size: data.size });
    }).catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!loaded) return;
    fetchData(gateYear, gateMonth, noDateMode, filters, page, sorting);
  }, [loaded, gateYear, gateMonth, noDateMode, page, sorting]);

  const handleFilterChange = (key: keyof typeof filters, value: string) => {
    const next = { ...filters, [key]: value };
    setFilters(next);
    setPage(0);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      if (loaded) fetchData(gateYear, gateMonth, noDateMode, next, 0, sorting);
    }, 300);
  };

  const handleLoad = () => {
    setPage(0);
    setLoaded(true);
    fetchData(gateYear, gateMonth, noDateMode, filters, 0, sorting);
    onTableStateChange?.({
      year: gateYear, month: gateMonth,
      doctorName: filters.doctorName, packageCode: filters.packageCode, mainDiagnosis: filters.mainDiagnosis,
      page: 0,
      sortBy: sorting[0]?.id ?? 'reportYear',
      sortDir: sorting[0]?.desc ? 'desc' : 'asc',
    });
  };

  const handleDeleteMonth = () => {
    if (!window.confirm(`Видалити всі епізоди за ${UA_MONTHS_GEN[gateMonth - 1]} ${gateYear}? Перерахунки залишаться, але втратять прив'язку.`)) return;
    setDeleting(true);
    setDeleteError(null);
    deleteCasesForMonth(gateYear, gateMonth)
      .then(() => { setCases([]); setPageMeta(null); setLoaded(false); bumpStats(); })
      .catch(() => setDeleteError('Не вдалося видалити'))
      .finally(() => setDeleting(false));
  };

  const handleDeleteNoDate = () => {
    if (!window.confirm('Видалити всі записи без дати? Перерахунки залишаться, але втратять прив\'язку.')) return;
    setDeleting(true);
    setDeleteError(null);
    deleteCasesWithNoDate()
      .then(() => { setCases([]); setPageMeta(null); setLoaded(false); bumpStats(); })
      .catch(() => setDeleteError('Не вдалося видалити'))
      .finally(() => setDeleting(false));
  };

  const handleDeleteRow = (row: MedicalCaseDto) => {
    setCtxMenu(null);
    if (!window.confirm(`Видалити епізод ${row.idEmz}?`)) return;
    const prev = cases;
    setCases((cs) => cs.filter((c) => c.id !== row.id));
    deleteCaseById(row.id)
      .then(() => {
        if (pageMeta) setPageMeta({ ...pageMeta, totalElements: pageMeta.totalElements - 1 });
        bumpStats();
      })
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
        setCases((cs) => cs.map((c) => c.id === data.id ? data : c));
        setEditRow(null);
        setEditForm(null);
      })
      .catch(() => setEditError('Не вдалося зберегти зміни'))
      .finally(() => setEditSaving(false));
  };

  const handleSortToggle = (colId: string) => {
    if (!SORTABLE_COLS.has(colId)) return;
    setSorting((prev) => {
      const cur = prev[0];
      const next: SortingState = cur?.id === colId ? [{ id: colId, desc: !cur.desc }] : [{ id: colId, desc: true }];
      setPage(0);
      if (loaded) fetchData(gateYear, gateMonth, noDateMode, filters, 0, next);
      return next;
    });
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

  const columns = useMemo<ColumnDef<MedicalCaseDto>[]>(() => {
    const core: ColumnDef<MedicalCaseDto>[] = [
      { id: 'id', accessorKey: 'id', header: 'ID' },
      { id: 'idEmz', accessorKey: 'idEmz', header: 'ID ЕМЗ' },
      { id: 'reportYear', accessorKey: 'reportYear', header: 'Рік' },
      { id: 'reportMonth', accessorKey: 'reportMonth', header: 'Місяць' },
      { id: 'packageCode', accessorKey: 'packageCode', header: 'Пакет (код)' },
      { id: 'serviceCode', accessorKey: 'serviceCode', header: 'Послуга (код)' },
      { id: 'treatmentDuration', accessorKey: 'treatmentDuration', header: 'Тривалість лікування' },
      { id: 'interventionsCodes', accessorFn: (r) => r.interventionsCodes?.join(', ') ?? '', header: 'Втручання' },
      { id: 'mainDiagnosis', accessorKey: 'mainDiagnosis', header: 'Діагноз' },
      { id: 'statInclusion', accessorFn: (r) => r.statInclusion === null ? '' : r.statInclusion ? 'Так' : 'Ні', header: 'У статистиці' },
      { id: 'reportInclusion', accessorFn: (r) => r.reportInclusion === null ? '' : r.reportInclusion ? 'Так' : 'Ні', header: 'У звіті' },
      { id: 'doctorName', accessorKey: 'doctorName', header: 'Лікар' },
      { id: 'reportPayableAmount', accessorKey: 'reportPayableAmount', header: 'Сума до сплати' },
      { id: 'startDate', accessorFn: (r) => r.startDate ? new Date(r.startDate).toLocaleDateString('uk-UA') : '', header: 'Дата початку' },
      { id: 'endDate', accessorFn: (r) => r.endDate ? new Date(r.endDate).toLocaleDateString('uk-UA') : '', header: 'Дата закінчення' },
      { id: 'esoDate', accessorFn: (r) => r.esoDate ? new Date(r.esoDate).toLocaleDateString('uk-UA') : '', header: 'Внесено до ЕСОЗ' },
      { id: 'adjustmentAmounts', accessorFn: (r) => r.adjustmentAmounts.length > 0 ? r.adjustmentAmounts.map((a) => a.toFixed(2)).join('; ') : '', header: 'Перерахунки' },
    ];
    const dynamic: ColumnDef<MedicalCaseDto>[] = dynamicKeys.map((key) => ({
      id: key,
      accessorFn: (row) => { const v = row.dynamicData[key]; return v != null ? String(v) : ''; },
      header: keyToShortName[key] ?? key,
    }));
    return [...core, ...dynamic];
  }, [dynamicKeys, keyToShortName]);

  const table = useReactTable({
    data: cases, columns,
    state: { columnVisibility },
    onColumnVisibilityChange: setColumnVisibility,
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true, manualSorting: true,
    rowCount: pageMeta?.totalElements ?? 0,
  });

  const exportToExcel = () => {
    const headers = table.getVisibleLeafColumns().map((col) => typeof col.columnDef.header === 'string' ? col.columnDef.header : col.id);
    const rows = table.getRowModel().rows.map((row) =>
      table.getVisibleLeafColumns().map((col) => { const cell = row.getAllCells().find((c) => c.column.id === col.id); return cell ? cell.getValue() : ''; })
    );
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Звіт');
    XLSX.writeFile(wb, 'medical_cases.xlsx');
  };

  const sortIndicator = (colId: string) => {
    if (!SORTABLE_COLS.has(colId)) return null;
    const cur = sorting[0];
    if (cur?.id !== colId) return <span className="ml-1 text-gray-300">↕</span>;
    return <span className="ml-1">{cur.desc ? '↓' : '↑'}</span>;
  };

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
            onChange={(e) => { setNoDateMode(e.target.checked); setLoaded(false); setCases([]); setPageMeta(null); }}
            className="rounded"
          />
          Без дати
        </label>
        <div className="flex flex-col gap-1">
          <label className={`text-xs ${noDateMode ? 'text-gray-300' : 'text-gray-500'}`}>Рік</label>
          <select
            value={gateYear}
            onChange={(e) => setGateYear(Number(e.target.value))}
            disabled={noDateMode}
            className="text-xs border border-gray-300 rounded-lg px-2 py-1.5 disabled:text-gray-300 disabled:border-gray-200 disabled:cursor-not-allowed"
          >
            {YEAR_OPTIONS.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className={`text-xs ${noDateMode ? 'text-gray-300' : 'text-gray-500'}`}>Місяць</label>
          <select
            value={gateMonth}
            onChange={(e) => setGateMonth(Number(e.target.value))}
            disabled={noDateMode}
            className="text-xs border border-gray-300 rounded-lg px-2 py-1.5 disabled:text-gray-300 disabled:border-gray-200 disabled:cursor-not-allowed"
          >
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
            {deleting ? 'Видалення…' : noDateMode ? 'Видалити всі без дати' : 'Видалити місяць'}
          </button>
        )}
      </div>

      {deleteError && <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{deleteError}</div>}

      {!loaded && (
        <p className="text-sm text-gray-400 text-center py-10">
          {noDateMode ? 'Натисніть «Завантажити» щоб переглянути записи без дати' : 'Оберіть рік і місяць та натисніть «Завантажити»'}
        </p>
      )}

      {loaded && (
        <>
          <div className="flex items-center gap-2 flex-wrap">
            <input placeholder="Лікар" value={filters.doctorName} onChange={(e) => handleFilterChange('doctorName', e.target.value)} className="text-xs border border-gray-300 rounded-lg px-2 py-1.5 w-44" />
            <input placeholder="Код пакету" value={filters.packageCode} onChange={(e) => handleFilterChange('packageCode', e.target.value)} className="text-xs border border-gray-300 rounded-lg px-2 py-1.5 w-36" />
            <input placeholder="Діагноз" value={filters.mainDiagnosis} onChange={(e) => handleFilterChange('mainDiagnosis', e.target.value)} className="text-xs border border-gray-300 rounded-lg px-2 py-1.5 w-36" />
            <div className="ml-auto flex gap-2">
              <button onClick={() => setSidebarOpen(!sidebarOpen)} className="text-xs px-3 py-1.5 border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50">Налаштування колонок</button>
              <button onClick={exportToExcel} className="text-xs px-3 py-1.5 bg-green-600 text-white rounded-lg hover:bg-green-700">Завантажити в Excel</button>
            </div>
          </div>

          <div className="flex gap-4">
            {sidebarOpen && (
              <aside className="w-56 border border-gray-200 rounded-xl p-3 flex flex-col gap-1 bg-white shrink-0 self-start">
                <p className="text-xs font-semibold text-gray-500 mb-1">Видимість колонок</p>
                {table.getAllLeafColumns().map((col) => (
                  <label key={col.id} className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                    <input type="checkbox" checked={col.getIsVisible()} onChange={col.getToggleVisibilityHandler()} className="rounded" />
                    {typeof col.columnDef.header === 'string' ? col.columnDef.header : col.id}
                  </label>
                ))}
              </aside>
            )}

            <div className="flex flex-col flex-1 gap-3 min-w-0">
              <div className="flex items-center justify-between text-xs text-gray-500">
                <span>Всього: {pageMeta?.totalElements ?? 0}</span>
                {loading && <span className="text-blue-500">Завантаження...</span>}
              </div>

              <div className="overflow-x-auto border border-gray-200 rounded-xl">
                <table className="text-xs w-full border-collapse">
                  <thead className="bg-gray-50 sticky top-0">
                    {table.getHeaderGroups().map((hg) => (
                      <tr key={hg.id}>
                        {hg.headers.map((header) => (
                          <th
                            key={header.id}
                            onClick={() => handleSortToggle(header.id)}
                            className={`px-3 py-2 text-left font-medium text-gray-600 border-b border-gray-200 whitespace-nowrap ${SORTABLE_COLS.has(header.id) ? 'cursor-pointer hover:bg-gray-100 select-none' : ''}`}
                          >
                            {flexRender(header.column.columnDef.header, header.getContext())}
                            {sortIndicator(header.id)}
                          </th>
                        ))}
                      </tr>
                    ))}
                  </thead>
                  <tbody>
                    {table.getRowModel().rows.map((row) => (
                      <tr
                        key={row.id}
                        className="hover:bg-gray-50 border-b border-gray-100"
                        onContextMenu={(e) => { e.preventDefault(); setCtxMenu({ x: e.clientX, y: e.clientY, row: row.original }); }}
                      >
                        {row.getVisibleCells().map((cell) => (
                          <td key={cell.id} className="px-3 py-1.5 text-gray-700 whitespace-nowrap max-w-50 truncate">
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!loading && cases.length === 0 && <p className="text-center text-sm text-gray-400 py-10">Дані відсутні</p>}
              </div>

              {pageMeta && pageMeta.totalPages > 1 && (
                <div className="flex items-center justify-between text-xs text-gray-600">
                  <button onClick={() => setPage((p) => { const n = p - 1; fetchData(gateYear, gateMonth, noDateMode, filters, n, sorting); return n; })} disabled={page === 0} className="px-3 py-1.5 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed">← Попередня</button>
                  <span>Сторінка {page + 1} з {pageMeta.totalPages}</span>
                  <button onClick={() => setPage((p) => { const n = p + 1; fetchData(gateYear, gateMonth, noDateMode, filters, n, sorting); return n; })} disabled={page >= pageMeta.totalPages - 1} className="px-3 py-1.5 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed">Наступна →</button>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Context menu */}
      {ctxMenu && createPortal(
        <div
          ref={ctxRef}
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
