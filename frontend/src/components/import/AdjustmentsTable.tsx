import { useState } from 'react';
import { getAdjustments, getAdjustmentsStats, deleteAdjustmentsForMonth, type CaseAdjustmentDto } from '../../api/import';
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

export default function AdjustmentsTable() {
  const [gateYear, setGateYear] = useState<number>(CURRENT_YEAR);
  const [gateMonth, setGateMonth] = useState<number>(new Date().getMonth() + 1);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statsKey, setStatsKey] = useState(0);
  const [adjustments, setAdjustments] = useState<CaseAdjustmentDto[]>([]);

  const handleLoad = () => {
    setLoading(true);
    setError(null);
    getAdjustments(gateYear, gateMonth)
      .then(({ data }) => {
        setAdjustments(data);
        setLoaded(true);
      })
      .catch(() => setError('Не вдалося завантажити перерахунки'))
      .finally(() => setLoading(false));
  };

  const handleDeleteMonth = () => {
    if (!window.confirm(`Видалити всі перерахунки за ${UA_MONTHS_GEN[gateMonth - 1]} ${gateYear}?`)) return;
    setDeleting(true);
    setError(null);
    deleteAdjustmentsForMonth(gateYear, gateMonth)
      .then(() => { setAdjustments([]); setLoaded(false); setStatsKey((k) => k + 1); })
      .catch(() => setError('Не вдалося видалити'))
      .finally(() => setDeleting(false));
  };

  return (
    <div className="flex flex-col gap-4">
      <ImportStats loader={getAdjustmentsStats} refreshKey={statsKey} />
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

      {error && <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}

      {!loaded && !error && (
        <p className="text-sm text-gray-400 text-center py-10">
          Оберіть рік і місяць та натисніть «Завантажити»
        </p>
      )}

      {loaded && (
        <>
          <div className="text-xs text-gray-500">Всього: {adjustments.length}</div>
          {loading && <p className="text-xs text-blue-500">Завантаження...</p>}

          <div className="overflow-x-auto border border-gray-200 rounded-xl">
            <table className="text-xs w-full border-collapse">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-3 py-2 text-left font-medium text-gray-600 border-b border-gray-200 whitespace-nowrap">ID ЕМЗ</th>
                  <th className="px-3 py-2 text-left font-medium text-gray-600 border-b border-gray-200 whitespace-nowrap">Рік</th>
                  <th className="px-3 py-2 text-left font-medium text-gray-600 border-b border-gray-200 whitespace-nowrap">Місяць</th>
                  <th className="px-3 py-2 text-left font-medium text-gray-600 border-b border-gray-200 whitespace-nowrap">Сума</th>
                  <th className="px-3 py-2 text-left font-medium text-gray-600 border-b border-gray-200 whitespace-nowrap">Пакет (код)</th>
                  <th className="px-3 py-2 text-left font-medium text-gray-600 border-b border-gray-200 whitespace-nowrap">Послуга (код)</th>
                  <th className="px-3 py-2 text-left font-medium text-gray-600 border-b border-gray-200 whitespace-nowrap">Причина</th>
                </tr>
              </thead>
              <tbody>
                {adjustments.map((a) => (
                  <tr key={a.id} className="hover:bg-gray-50 border-b border-gray-100">
                    <td className="px-3 py-1.5 text-gray-700 whitespace-nowrap">{a.idEmz ?? '—'}</td>
                    <td className="px-3 py-1.5 text-gray-700 whitespace-nowrap">{a.reportYear}</td>
                    <td className="px-3 py-1.5 text-gray-700 whitespace-nowrap">{a.reportMonth}</td>
                    <td className="px-3 py-1.5 text-gray-700 whitespace-nowrap font-medium">{a.amount.toFixed(2)}</td>
                    <td className="px-3 py-1.5 text-gray-700 whitespace-nowrap">{a.packageCode ?? '—'}</td>
                    <td className="px-3 py-1.5 text-gray-700 whitespace-nowrap">{a.serviceCode ?? '—'}</td>
                    <td className="px-3 py-1.5 text-gray-700 max-w-xs truncate">{a.reason ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!loading && adjustments.length === 0 && (
              <p className="text-center text-sm text-gray-400 py-10">Дані відсутні</p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
