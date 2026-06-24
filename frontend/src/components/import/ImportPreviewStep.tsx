import { useEffect, useRef, useState } from 'react';
import { previewExcel, getTableTypes, type PreviewResponse, type TableTypeDto } from '../../api/import';

interface Props {
  onConfirm: (file: File, headerRowIndex: number, tableTypeId: number, tableTypeCode: string) => void;
}

export default function ImportPreviewStep({ onConfirm }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [selectedRow, setSelectedRow] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [tableTypes, setTableTypes] = useState<TableTypeDto[]>([]);
  const [selectedTypeId, setSelectedTypeId] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    getTableTypes().then(({ data }) => {
      setTableTypes(data);
      if (data.length > 0) setSelectedTypeId(data[0].id);
    });
  }, []);

  const handleFile = async (f: File) => {
    setFile(f);
    setError(null);
    setLoading(true);
    try {
      const { data } = await previewExcel(f);
      setPreview(data);
      setSelectedRow(data.suggestedHeaderRowIndex);
    } catch {
      setError('Не вдалося прочитати файл. Перевірте формат (.xlsx / .xls).');
    } finally {
      setLoading(false);
    }
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) handleFile(f);
  };

  const handleConfirm = () => {
    const type = tableTypes.find((t) => t.id === selectedTypeId);
    if (!file || !type) return;
    onConfirm(file, selectedRow, type.id, type.code);
  };

  const maxCols = preview ? Math.max(...preview.rows.map((r) => r.length)) : 0;

  return (
    <div className="flex flex-col gap-6">
      {/* Тип звіту */}
      <div className="bg-white border border-gray-200 rounded-xl p-4 flex flex-col gap-2">
        <label className="text-xs font-semibold text-gray-600">Тип звіту</label>
        <div className="flex gap-3 flex-wrap">
          {tableTypes.map((t) => (
            <button
              key={t.id}
              onClick={() => setSelectedTypeId(t.id)}
              className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${
                selectedTypeId === t.id
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white text-gray-600 border-gray-300 hover:border-gray-400'
              }`}
            >
              {t.name}
            </button>
          ))}
        </div>
        {selectedTypeId && tableTypes.find(t => t.id === selectedTypeId)?.code === 'PERERAKHUNOK' && (
          <p className="text-xs text-amber-600 mt-1">
            Для Перерахунку обов'язкова колонка <strong>amount</strong> (сума перерахунку).
          </p>
        )}
      </div>

      {/* Drag & drop */}
      <div
        className={`border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-colors ${
          dragging ? 'border-blue-400 bg-blue-50' : 'border-gray-300 bg-white hover:border-gray-400'
        }`}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        onClick={() => inputRef.current?.click()}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,.xls"
          className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
        />
        {file ? (
          <p className="text-sm text-gray-700 font-medium">{file.name}</p>
        ) : (
          <p className="text-sm text-gray-400">Перетягніть Excel-файл або натисніть для вибору</p>
        )}
      </div>

      {error && <p className="text-sm text-red-500">{error}</p>}
      {loading && <p className="text-sm text-gray-400">Завантаження...</p>}

      {preview && (
        <>
          <p className="text-xs text-gray-500">
            Клікніть на рядок, щоб обрати його як шапку таблиці. Підсвічений — поточний вибір.
          </p>
          <div className="overflow-x-auto border border-gray-200 rounded-lg">
            <table className="text-xs w-full border-collapse">
              <tbody>
                {preview.rows.map((row, rowIdx) => (
                  <tr
                    key={rowIdx}
                    onClick={() => setSelectedRow(rowIdx)}
                    className={`cursor-pointer ${
                      rowIdx === selectedRow ? 'bg-blue-100 font-semibold' : 'hover:bg-gray-50'
                    }`}
                  >
                    <td className="px-2 py-1 text-gray-400 border-r border-gray-200 select-none w-8 text-center">
                      {rowIdx}
                    </td>
                    {Array.from({ length: maxCols }).map((_, colIdx) => (
                      <td key={colIdx} className="px-2 py-1 border-r border-gray-100 whitespace-nowrap max-w-50 truncate">
                        {row[colIdx] ?? ''}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <button
            onClick={handleConfirm}
            disabled={!selectedTypeId}
            className="self-end px-6 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-40 transition-colors"
          >
            Підтвердити шапку (рядок {selectedRow})
          </button>
        </>
      )}
    </div>
  );
}
