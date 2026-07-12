import { useState, useEffect, useCallback, type FormEvent } from 'react';
import { ConfirmModal } from '../dialogs';
import { apiErr } from '../../utils/apiError';
import {
  hrApi,
  ABSENCE_TYPE_LABELS,
  type AbsenceDto,
  type AbsenceType,
} from '../../api/hr';

const TYPE_ORDER: AbsenceType[] = ['VACATION', 'SICK', 'BUSINESS_TRIP'];

const typeBadge = (t: AbsenceType) => {
  const cls =
    t === 'VACATION'
      ? 'bg-green-100 text-green-700'
      : t === 'SICK'
      ? 'bg-red-100 text-red-700'
      : 'bg-purple-100 text-purple-700';
  return <span className={`text-xs font-medium px-1.5 py-0.5 rounded ${cls}`}>{ABSENCE_TYPE_LABELS[t]}</span>;
};

interface DoctorAbsencesModalProps {
  doctorId: string;
  doctorName: string;
  onClose: (changed: boolean) => void;
}

export default function DoctorAbsencesModal({ doctorId, doctorName, onClose }: DoctorAbsencesModalProps) {
  const [absences, setAbsences] = useState<AbsenceDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);

  const [adding, setAdding] = useState(false);
  const [type, setType] = useState<AbsenceType>('VACATION');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [toDelete, setToDelete] = useState<AbsenceDto | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setError('');
    hrApi
      .getAbsences(doctorId)
      .then(setAbsences)
      .catch((err) => setError(apiErr(err)))
      .finally(() => setLoading(false));
  }, [doctorId]);

  useEffect(() => { load(); }, [load]);

  const submitAdd = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await hrApi.addAbsence(doctorId, { type, startDate, endDate });
      setAdding(false);
      setStartDate('');
      setEndDate('');
      setDirty(true);
      load();
    } catch (err) {
      setError(apiErr(err));
    }
  };

  const handleDelete = async () => {
    if (!toDelete) return;
    const target = toDelete;
    setToDelete(null);
    try {
      await hrApi.deleteAbsence(target.id);
      setDirty(true);
      load();
    } catch (err) {
      setError(apiErr(err));
    }
  };

  const totals = TYPE_ORDER.map((t) => ({
    type: t,
    days: absences.filter((a) => a.type === t).reduce((s, a) => s + a.workingDays, 0),
  }));

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl shadow-xl p-6 w-full max-w-3xl max-h-[85vh] overflow-y-auto">
        <div className="flex items-center gap-3 mb-1">
          <h2 className="text-base font-semibold text-gray-800 flex-1">Пропуски — {doctorName}</h2>
          <button onClick={() => onClose(dirty)} className="text-sm text-gray-400 hover:text-gray-600">✕</button>
        </div>
        <p className="text-xs text-gray-400 mb-4">
          Усі типи пропусків однаково зменшують план пропорційно робочим дням місяця.
        </p>

        {error && (
          <div className="mb-3 flex items-start gap-2 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            <p className="text-sm text-red-700 flex-1">{error}</p>
            <button onClick={() => setError('')} className="text-sm text-red-400 hover:text-red-600">✕</button>
          </div>
        )}

        {loading && <p className="text-sm text-gray-500">Завантаження...</p>}

        {!loading && (
          <>
            {absences.length === 0 ? (
              <p className="text-sm text-gray-400 italic">Пропусків немає.</p>
            ) : (
              <>
                <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 border-b border-gray-200">
                      <tr className="text-left text-xs text-gray-500 uppercase tracking-wider">
                        <th className="px-3 py-2 font-semibold">Тип</th>
                        <th className="px-3 py-2 font-semibold">Початок</th>
                        <th className="px-3 py-2 font-semibold">Кінець</th>
                        <th className="px-3 py-2 font-semibold text-right">Робочих днів</th>
                        <th className="px-3 py-2" />
                      </tr>
                    </thead>
                    <tbody>
                      {absences.map((a) => (
                        <tr key={a.id} className="border-b border-gray-100 last:border-b-0">
                          <td className="px-3 py-2">{typeBadge(a.type)}</td>
                          <td className="px-3 py-2 text-gray-700">{a.startDate}</td>
                          <td className="px-3 py-2 text-gray-700">{a.endDate}</td>
                          <td className="px-3 py-2 text-right text-gray-800 font-medium">{a.workingDays}</td>
                          <td className="px-3 py-2 text-right">
                            <button
                              onClick={() => setToDelete(a)}
                              className="text-xs text-red-400 hover:text-red-600 underline"
                            >
                              × видалити
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex gap-4 mt-2 text-xs text-gray-500">
                  {totals.map((t) => (
                    <span key={t.type}>
                      {ABSENCE_TYPE_LABELS[t.type]}: <span className="font-medium text-gray-700">{t.days}</span> р.д.
                    </span>
                  ))}
                </div>
              </>
            )}

            {adding ? (
              <form onSubmit={submitAdd} className="mt-3 border border-gray-200 rounded-xl p-4 space-y-3">
                <div className="flex gap-3 flex-wrap items-end">
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">Тип *</label>
                    <select
                      value={type}
                      onChange={(e) => setType(e.target.value as AbsenceType)}
                      className="border border-gray-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                    >
                      {TYPE_ORDER.map((t) => (
                        <option key={t} value={t}>{ABSENCE_TYPE_LABELS[t]}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">Початок *</label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="border border-gray-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">Кінець *</label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="border border-gray-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                    />
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={!startDate || !endDate || startDate > endDate}
                    className="px-4 py-1.5 text-sm bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg"
                  >
                    Зберегти
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdding(false)}
                    className="px-4 py-1.5 text-sm text-gray-600 hover:text-gray-800 border border-gray-300 rounded-lg"
                  >
                    Скасувати
                  </button>
                </div>
              </form>
            ) : (
              <button onClick={() => setAdding(true)} className="mt-3 text-sm text-blue-600 hover:text-blue-800 underline">
                + Додати пропуск
              </button>
            )}
          </>
        )}

        <div className="flex justify-end mt-5">
          <button
            onClick={() => onClose(dirty)}
            className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800 border border-gray-300 rounded-lg"
          >
            Закрити
          </button>
        </div>
      </div>

      {toDelete && (
        <ConfirmModal
          danger
          message={`Видалити пропуск (${ABSENCE_TYPE_LABELS[toDelete.type]}, ${toDelete.startDate} — ${toDelete.endDate})?`}
          onConfirm={handleDelete}
          onCancel={() => setToDelete(null)}
        />
      )}
    </div>
  );
}
