import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  type MedicalCaseDto,
  type DictionaryVariableDto,
  type MedicalCasePage,
} from '../../api/import';
import ImportStats from './ImportStats';

const MONTHS = [
  'Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень',
  'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень',
];

const SORTABLE_COLS = new Set([
  'reportYear', 'reportMonth', 'doctorName', 'packageCode', 'reportPayableAmount', 'esoDate',
]);

const CURRENT_YEAR = new Date().getFullYear();
const YEAR_OPTIONS = Array.from({ length: 6 }, (_, i) => CURRENT_YEAR - i);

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

  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({
    id: false,
    idEmz: false,
    packageCode: false,
    serviceCode: false,
    interventionsCodes: false,
    startDate: false,
    endDate: false,
  });

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    getDictionary()
      .then(({ data }) => setDictionary(data))
      .catch(() => console.error('Не вдалося завантажити словник показників'));
  }, []);

  const fetchData = useCallback((
    year: number, month: number,
    f: typeof filters, pg: number, sort: SortingState
  ) => {
    setLoading(true);
    const sortCol = sort[0] ?? { id: 'reportYear', desc: true };
    getMedicalCases({
      year, month,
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
    }).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!loaded) return;
    fetchData(gateYear, gateMonth, filters, page, sorting);
  }, [loaded, gateYear, gateMonth, page, sorting]);

  const handleFilterChange = (key: keyof typeof filters, value: string) => {
    const next = { ...filters, [key]: value };
    setFilters(next);
    setPage(0);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      if (loaded) fetchData(gateYear, gateMonth, next, 0, sorting);
    }, 300);
  };

  const handleLoad = () => {
    setPage(0);
    setLoaded(true);
    fetchData(gateYear, gateMonth, filters, 0, sorting);
    onTableStateChange?.({
      year: gateYear, month: gateMonth,
      doctorName: filters.doctorName,
      packageCode: filters.packageCode,
      mainDiagnosis: filters.mainDiagnosis,
      page: 0,
      sortBy: sorting[0]?.id ?? 'reportYear',
      sortDir: sorting[0]?.desc ? 'desc' : 'asc',
    });
  };

  const handleDeleteMonth = () => {
    const ua = ['січня','лютого','березня','квітня','травня','червня','липня','серпня','вересня','жовтня','листопада','грудня'];
    if (!window.confirm(`Видалити всі епізоди за ${ua[gateMonth-1]} ${gateYear}? Перерахунки пов'язані з ними залишаться, але втратять прив'язку до епізоду.`)) return;
    setDeleting(true);
    setDeleteError(null);
    deleteCasesForMonth(gateYear, gateMonth)
      .then(() => { setCases([]); setPageMeta(null); setLoaded(false); })
      .catch(() => setDeleteError('Не вдалося видалити'))
      .finally(() => setDeleting(false));
  };

  const handleSortToggle = (colId: string) => {
    if (!SORTABLE_COLS.has(colId)) return;
    setSorting((prev) => {
      const cur = prev[0];
      const next: SortingState = cur?.id === colId
        ? [{ id: colId, desc: !cur.desc }]
        : [{ id: colId, desc: true }];
      setPage(0);
      if (loaded) fetchData(gateYear, gateMonth, filters, 0, next);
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
    const coreColumns: ColumnDef<MedicalCaseDto>[] = [
      { id: 'id', accessorKey: 'id', header: 'ID' },
      { id: 'idEmz', accessorKey: 'idEmz', header: 'ID ЕМЗ' },
      { id: 'reportYear', accessorKey: 'reportYear', header: 'Рік' },
      { id: 'reportMonth', accessorKey: 'reportMonth', header: 'Місяць' },
      { id: 'packageCode', accessorKey: 'packageCode', header: 'Пакет (код)' },
      { id: 'serviceCode', accessorKey: 'serviceCode', header: 'Послуга (код)' },
      { id: 'treatmentDuration', accessorKey: 'treatmentDuration', header: 'Тривалість лікування' },
      { id: 'interventionsCodes', accessorFn: (r) => r.interventionsCodes?.join(', ') ?? '', header: 'Втручання' },
      { id: 'mainDiagnosis', accessorKey: 'mainDiagnosis', header: 'Діагноз' },
      {
        id: 'statInclusion',
        accessorFn: (r) => r.statInclusion === null ? '' : r.statInclusion ? 'Так' : 'Ні',
        header: 'У статистиці',
      },
      {
        id: 'reportInclusion',
        accessorFn: (r) => r.reportInclusion === null ? '' : r.reportInclusion ? 'Так' : 'Ні',
        header: 'У звіті',
      },
      { id: 'doctorName', accessorKey: 'doctorName', header: 'Лікар' },
      { id: 'reportPayableAmount', accessorKey: 'reportPayableAmount', header: 'Сума до сплати' },
      {
        id: 'startDate',
        accessorFn: (r) => r.startDate ? new Date(r.startDate).toLocaleDateString('uk-UA') : '',
        header: 'Дата початку',
      },
      {
        id: 'endDate',
        accessorFn: (r) => r.endDate ? new Date(r.endDate).toLocaleDateString('uk-UA') : '',
        header: 'Дата закінчення',
      },
      {
        id: 'esoDate',
        accessorFn: (r) => r.esoDate ? new Date(r.esoDate).toLocaleDateString('uk-UA') : '',
        header: 'Внесено до ЕСОЗ',
      },
      {
        id: 'adjustmentAmounts',
        accessorFn: (r) => r.adjustmentAmounts.length > 0
          ? r.adjustmentAmounts.map((a) => a.toFixed(2)).join('; ')
          : '',
        header: 'Перерахунки',
      },
    ];

    const dynamicColumns: ColumnDef<MedicalCaseDto>[] = dynamicKeys.map((key) => ({
      id: key,
      accessorFn: (row) => {
        const val = row.dynamicData[key];
        return val !== undefined && val !== null ? String(val) : '';
      },
      header: keyToShortName[key] ?? key,
    }));

    return [...coreColumns, ...dynamicColumns];
  }, [dynamicKeys, keyToShortName]);

  const table = useReactTable({
    data: cases,
    columns,
    state: { columnVisibility },
    onColumnVisibilityChange: setColumnVisibility,
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    manualSorting: true,
    rowCount: pageMeta?.totalElements ?? 0,
  });

  const exportToExcel = () => {
    const visibleHeaders = table.getVisibleLeafColumns().map((col) =>
      typeof col.columnDef.header === 'string' ? col.columnDef.header : col.id
    );
    const visibleRows = table.getRowModel().rows.map((row) =>
      table.getVisibleLeafColumns().map((col) => {
        const cell = row.getAllCells().find((c) => c.column.id === col.id);
        return cell ? cell.getValue() : '';
      })
    );
    const ws = XLSX.utils.aoa_to_sheet([visibleHeaders, ...visibleRows]);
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
      <ImportStats loader={getCasesStats} />
      {/* Gate: рік / місяць */}
      <div className="flex items-end gap-3 flex-wrap">
        <div className="flex flex-col gap-1">
          <label className="text-xs text-gray-500">Рік</label>
          <select
            value={gateYear}
            onChange={(e) => setGateYear(Number(e.target.value))}
            className="text-xs border border-gray-300 rounded-lg px-2 py-1.5"
          >
            {YEAR_OPTIONS.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-gray-500">Місяць</label>
          <select
            value={gateMonth}
            onChange={(e) => setGateMonth(Number(e.target.value))}
            className="text-xs border border-gray-300 rounded-lg px-2 py-1.5"
          >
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
            {deleting ? 'Видалення…' : 'Видалити місяць'}
          </button>
        )}
      </div>
      {deleteError && (
        <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{deleteError}</div>
      )}

      {!loaded && (
        <p className="text-sm text-gray-400 text-center py-10">
          Оберіть рік і місяць та натисніть «Завантажити»
        </p>
      )}

      {loaded && (
        <>
          {/* Filters */}
          <div className="flex items-center gap-2 flex-wrap">
            <input
              placeholder="Лікар"
              value={filters.doctorName}
              onChange={(e) => handleFilterChange('doctorName', e.target.value)}
              className="text-xs border border-gray-300 rounded-lg px-2 py-1.5 w-44"
            />
            <input
              placeholder="Код пакету"
              value={filters.packageCode}
              onChange={(e) => handleFilterChange('packageCode', e.target.value)}
              className="text-xs border border-gray-300 rounded-lg px-2 py-1.5 w-36"
            />
            <input
              placeholder="Діагноз"
              value={filters.mainDiagnosis}
              onChange={(e) => handleFilterChange('mainDiagnosis', e.target.value)}
              className="text-xs border border-gray-300 rounded-lg px-2 py-1.5 w-36"
            />
            <div className="ml-auto flex gap-2">
              <button
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className="text-xs px-3 py-1.5 border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50"
              >
                Налаштування колонок
              </button>
              <button
                onClick={exportToExcel}
                className="text-xs px-3 py-1.5 bg-green-600 text-white rounded-lg hover:bg-green-700"
              >
                Завантажити в Excel
              </button>
            </div>
          </div>

          <div className="flex gap-4">
            {sidebarOpen && (
              <aside className="w-56 border border-gray-200 rounded-xl p-3 flex flex-col gap-1 bg-white shrink-0 self-start">
                <p className="text-xs font-semibold text-gray-500 mb-1">Видимість колонок</p>
                {table.getAllLeafColumns().map((col) => (
                  <label key={col.id} className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={col.getIsVisible()}
                      onChange={col.getToggleVisibilityHandler()}
                      className="rounded"
                    />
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
                            className={`px-3 py-2 text-left font-medium text-gray-600 border-b border-gray-200 whitespace-nowrap ${
                              SORTABLE_COLS.has(header.id) ? 'cursor-pointer hover:bg-gray-100 select-none' : ''
                            }`}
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
                      <tr key={row.id} className="hover:bg-gray-50 border-b border-gray-100">
                        {row.getVisibleCells().map((cell) => (
                          <td key={cell.id} className="px-3 py-1.5 text-gray-700 whitespace-nowrap max-w-50 truncate">
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!loading && cases.length === 0 && (
                  <p className="text-center text-sm text-gray-400 py-10">Дані відсутні</p>
                )}
              </div>

              {/* Pagination */}
              {pageMeta && pageMeta.totalPages > 1 && (
                <div className="flex items-center justify-between text-xs text-gray-600">
                  <button
                    onClick={() => setPage((p) => { const next = p - 1; fetchData(gateYear, gateMonth, filters, next, sorting); return next; })}
                    disabled={page === 0}
                    className="px-3 py-1.5 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    ← Попередня
                  </button>
                  <span>Сторінка {page + 1} з {pageMeta.totalPages}</span>
                  <button
                    onClick={() => setPage((p) => { const next = p + 1; fetchData(gateYear, gateMonth, filters, next, sorting); return next; })}
                    disabled={page >= pageMeta.totalPages - 1}
                    className="px-3 py-1.5 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Наступна →
                  </button>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
