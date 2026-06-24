import { useEffect, useMemo, useState } from 'react';
import {
  useReactTable,
  getCoreRowModel,
  flexRender,
  type ColumnDef,
  type VisibilityState,
} from '@tanstack/react-table';
import * as XLSX from 'xlsx';
import { getMedicalCases, getDictionary, type MedicalCaseDto, type DictionaryVariableDto } from '../../api/import';

const TECHNICAL_KEYS = new Set(['packageCode', 'serviceCode', 'interventionsCodes', 'id', 'idEmz']);

export default function MedicalCasesTable() {
  const [cases, setCases] = useState<MedicalCaseDto[]>([]);
  const [dictionary, setDictionary] = useState<DictionaryVariableDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({
    packageCode: false,
    serviceCode: false,
    interventionsCodes: false,
    id: false,
    idEmz: false,
  });

  useEffect(() => {
    Promise.all([getMedicalCases(), getDictionary()])
      .then(([casesRes, dictRes]) => {
        setCases(casesRes.data);
        setDictionary(dictRes.data);
      })
      .finally(() => setLoading(false));
  }, []);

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
      { id: 'interventionsCodes', accessorFn: (r) => r.interventionsCodes?.join(', ') ?? '', header: 'Втручання' },
      { id: 'mainDiagnosis', accessorKey: 'mainDiagnosis', header: 'Діагноз' },
      { id: 'doctorName', accessorKey: 'doctorName', header: 'Лікар' },
      { id: 'reportPayableAmount', accessorKey: 'reportPayableAmount', header: 'Сума до сплати' },
      {
        id: 'esoDate',
        accessorFn: (r) => r.esoDate ? new Date(r.esoDate).toLocaleDateString('uk-UA') : '',
        header: 'Внесено до ЕСОЗ',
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

  if (loading) return <p className="text-sm text-gray-400">Завантаження...</p>;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-gray-700">Медичні епізоди ({cases.length})</h2>
        <div className="flex gap-2">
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

        <div className="overflow-x-auto flex-1 border border-gray-200 rounded-xl">
          <table className="text-xs w-full border-collapse">
            <thead className="bg-gray-50 sticky top-0">
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id}>
                  {hg.headers.map((header) => (
                    <th key={header.id} className="px-3 py-2 text-left font-medium text-gray-600 border-b border-gray-200 whitespace-nowrap">
                      {flexRender(header.column.columnDef.header, header.getContext())}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody>
              {table.getRowModel().rows.map((row) => (
                <tr key={row.id} className="hover:bg-gray-50 border-b border-gray-100">
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="px-3 py-1.5 text-gray-700 whitespace-nowrap max-w-[200px] truncate">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {cases.length === 0 && (
            <p className="text-center text-sm text-gray-400 py-10">Дані відсутні</p>
          )}
        </div>
      </div>
    </div>
  );
}
