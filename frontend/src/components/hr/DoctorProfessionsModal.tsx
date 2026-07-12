import { useState, useEffect, useCallback, type FormEvent } from 'react';
import { ConfirmModal } from '../dialogs';
import { apiErr } from '../../utils/apiError';
import { isValidPeriod } from '../../utils/period';
import {
  hrApi,
  RATES,
  BEGINNING,
  type ProfessionDto,
  type DoctorProfessionPeriodDto,
} from '../../api/hr';

const fmtFrom = (validFrom: string) => (validFrom === BEGINNING ? 'від початку' : validFrom);
const fmtTo = (validTo: string | null) => (validTo === null ? '∞' : validTo);

// ── Спільні поля періоду (з чекбоксами «від початку» / «безстроково») ──────────

interface PeriodFieldsProps {
  fromBeginning: boolean;
  setFromBeginning: (v: boolean) => void;
  validFrom: string;
  setValidFrom: (v: string) => void;
  openEnded: boolean;
  setOpenEnded: (v: boolean) => void;
  validTo: string;
  setValidTo: (v: string) => void;
}

function PeriodFields(p: PeriodFieldsProps) {
  return (
    <>
      <div>
        <label className="block text-xs text-gray-500 mb-1">Дійсно з *</label>
        <label className="flex items-center gap-1.5 text-xs text-gray-600 mb-1 cursor-pointer select-none">
          <input type="checkbox" checked={p.fromBeginning} onChange={(e) => p.setFromBeginning(e.target.checked)} className="rounded" />
          від початку
        </label>
        {!p.fromBeginning && (
          <input
            type="text"
            value={p.validFrom}
            onChange={(e) => p.setValidFrom(e.target.value)}
            placeholder="2025-01"
            pattern="\d{4}-\d{2}"
            className="border border-gray-300 rounded px-2 py-1 text-sm w-28 focus:outline-none focus:ring-2 focus:ring-blue-400"
          />
        )}
      </div>
      <div>
        <label className="block text-xs text-gray-500 mb-1">Дійсно по</label>
        <label className="flex items-center gap-1.5 text-xs text-gray-600 mb-1 cursor-pointer select-none">
          <input type="checkbox" checked={p.openEnded} onChange={(e) => p.setOpenEnded(e.target.checked)} className="rounded" />
          безстроково (∞)
        </label>
        {!p.openEnded && (
          <input
            type="text"
            value={p.validTo}
            onChange={(e) => p.setValidTo(e.target.value)}
            placeholder="2025-12"
            pattern="\d{4}-\d{2}"
            className="border border-gray-300 rounded px-2 py-1 text-sm w-28 focus:outline-none focus:ring-2 focus:ring-blue-400"
          />
        )}
      </div>
    </>
  );
}

/** Перевірка та зведення полів періоду до пари (from, to|null). Кидає рядок-помилку. */
function resolvePeriod(fromBeginning: boolean, validFrom: string, openEnded: boolean, validTo: string):
  { from: string; to: string | null } {
  const from = fromBeginning ? BEGINNING : validFrom.trim();
  const to = openEnded ? null : validTo.trim();
  if (!fromBeginning && !isValidPeriod(from)) throw new Error('Невірний формат «Дійсно з» (РРРР-ММ)');
  if (!openEnded) {
    if (!isValidPeriod(to as string)) throw new Error('Невірний формат «Дійсно по» (РРРР-ММ)');
    if ((to as string) < from) throw new Error('«Дійсно по» раніше за «Дійсно з»');
  }
  return { from, to };
}

// ── Модалка ────────────────────────────────────────────────────────────────────

interface DoctorProfessionsModalProps {
  doctorId: string;
  doctorName: string;
  month: string;
  onClose: (changed: boolean) => void;
}

export default function DoctorProfessionsModal({
  doctorId,
  doctorName,
  month,
  onClose,
}: DoctorProfessionsModalProps) {
  const [periods, setPeriods] = useState<DoctorProfessionPeriodDto[]>([]);
  const [professions, setProfessions] = useState<ProfessionDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);

  // add form
  const [adding, setAdding] = useState(false);
  const [professionId, setProfessionId] = useState('');
  const [rate, setRate] = useState<number>(1);
  const [aFromBeg, setAFromBeg] = useState(false);
  const [aFrom, setAFrom] = useState(month);
  const [aOpen, setAOpen] = useState(true);
  const [aTo, setATo] = useState('');

  // row date editing
  const [editId, setEditId] = useState<string | null>(null);
  const [eFromBeg, setEFromBeg] = useState(false);
  const [eFrom, setEFrom] = useState('');
  const [eOpen, setEOpen] = useState(true);
  const [eTo, setETo] = useState('');

  const [periodToDelete, setPeriodToDelete] = useState<DoctorProfessionPeriodDto | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setError('');
    Promise.all([hrApi.getDoctorProfessions(doctorId), hrApi.getProfessions()])
      .then(([p, profs]) => {
        setPeriods(p);
        setProfessions(profs);
        if (profs.length > 0) setProfessionId((cur) => cur || profs[0].id);
      })
      .catch((err) => setError(apiErr(err)))
      .finally(() => setLoading(false));
  }, [doctorId]);

  useEffect(() => { load(); }, [load]);

  const submitAssign = async (e: FormEvent) => {
    e.preventDefault();
    let range: { from: string; to: string | null };
    try {
      range = resolvePeriod(aFromBeg, aFrom, aOpen, aTo);
    } catch (err) {
      setError((err as Error).message);
      return;
    }
    try {
      await hrApi.assignProfession(doctorId, { professionId, rate, validFrom: range.from, validTo: range.to });
      setAdding(false);
      setDirty(true);
      load();
    } catch (err) {
      setError(apiErr(err));
    }
  };

  const startEdit = (p: DoctorProfessionPeriodDto) => {
    setEditId(p.id);
    setEFromBeg(p.validFrom === BEGINNING);
    setEFrom(p.validFrom === BEGINNING ? '' : p.validFrom);
    setEOpen(p.validTo === null);
    setETo(p.validTo ?? '');
    setError('');
  };

  const submitEdit = async (periodId: string) => {
    let range: { from: string; to: string | null };
    try {
      range = resolvePeriod(eFromBeg, eFrom, eOpen, eTo);
    } catch (err) {
      setError((err as Error).message);
      return;
    }
    try {
      await hrApi.updateProfessionPeriodDates(periodId, range.from, range.to);
      setEditId(null);
      setDirty(true);
      load();
    } catch (err) {
      setError(apiErr(err));
    }
  };

  const handleRateChange = async (periodId: string, newRate: number) => {
    try {
      await hrApi.editProfessionPeriodRate(periodId, newRate);
      setDirty(true);
      load();
    } catch (err) {
      setError(apiErr(err));
    }
  };

  const handleDelete = async () => {
    if (!periodToDelete) return;
    const target = periodToDelete;
    setPeriodToDelete(null);
    try {
      await hrApi.deleteProfessionPeriod(target.id);
      setDirty(true);
      load();
    } catch (err) {
      setError(apiErr(err));
    }
  };

  const noProfessions = !loading && professions.length === 0;

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl shadow-xl p-6 w-full max-w-3xl max-h-[85vh] overflow-y-auto">
        <div className="flex items-center gap-3 mb-1">
          <h2 className="text-base font-semibold text-gray-800 flex-1">
            Професії та ставки — {doctorName}
          </h2>
          <button onClick={() => onClose(dirty)} className="text-sm text-gray-400 hover:text-gray-600">✕</button>
        </div>
        <p className="text-xs text-gray-400 mb-4">
          Кожне призначення має свій період. Щоб «закрити» професію — задайте «Дійсно по».
          Лікар може мати кілька професій одночасно.
        </p>

        {error && (
          <div className="mb-3 flex items-start gap-2 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            <p className="text-sm text-red-700 flex-1">{error}</p>
            <button onClick={() => setError('')} className="text-sm text-red-400 hover:text-red-600">✕</button>
          </div>
        )}

        {loading && <p className="text-sm text-gray-500">Завантаження...</p>}

        {noProfessions && (
          <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            Спершу створіть професії у розділі «Професії».
          </p>
        )}

        {!loading && !noProfessions && (
          <>
            {periods.length === 0 ? (
              <p className="text-sm text-gray-400 italic">Немає призначень.</p>
            ) : (
              <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr className="text-left text-xs text-gray-500 uppercase tracking-wider">
                      <th className="px-3 py-2 font-semibold">Професія</th>
                      <th className="px-3 py-2 font-semibold">Ставка</th>
                      <th className="px-3 py-2 font-semibold">Період</th>
                      <th className="px-3 py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {periods.map((p) => (
                      <tr key={p.id} className="border-b border-gray-100 last:border-b-0 align-top">
                        <td className="px-3 py-2 text-gray-800">{p.professionName}</td>
                        <td className="px-3 py-2">
                          <select
                            value={Number(p.rate)}
                            onChange={(e) => handleRateChange(p.id, Number(e.target.value))}
                            className="border border-gray-300 rounded px-2 h-7 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                          >
                            {RATES.map((r) => (
                              <option key={r} value={r}>{r}</option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2">
                          {editId === p.id ? (
                            <div className="flex flex-wrap items-end gap-3">
                              <PeriodFields
                                fromBeginning={eFromBeg} setFromBeginning={setEFromBeg}
                                validFrom={eFrom} setValidFrom={setEFrom}
                                openEnded={eOpen} setOpenEnded={setEOpen}
                                validTo={eTo} setValidTo={setETo}
                              />
                              <div className="flex gap-1">
                                <button onClick={() => submitEdit(p.id)} className="text-sm text-green-600 hover:text-green-800 font-medium">✓</button>
                                <button onClick={() => setEditId(null)} className="text-sm text-gray-400 hover:text-gray-600">✕</button>
                              </div>
                            </div>
                          ) : (
                            <span className="text-gray-700">
                              {fmtFrom(p.validFrom)} <span className="text-gray-400">—</span> {fmtTo(p.validTo)}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap">
                          {editId !== p.id && (
                            <button
                              onClick={() => startEdit(p)}
                              className="text-xs text-blue-600 hover:text-blue-800 underline mr-3"
                            >
                              ред. період
                            </button>
                          )}
                          <button
                            onClick={() => setPeriodToDelete(p)}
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
            )}

            {adding ? (
              <form onSubmit={submitAssign} className="mt-3 border border-gray-200 rounded-xl p-4 space-y-3">
                <div className="flex gap-3 flex-wrap items-end">
                  <div className="flex-1 min-w-56">
                    <label className="block text-xs text-gray-500 mb-1">Професія *</label>
                    <select
                      value={professionId}
                      onChange={(e) => setProfessionId(e.target.value)}
                      className="w-full border border-gray-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                    >
                      {professions.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">Ставка *</label>
                    <select
                      value={rate}
                      onChange={(e) => setRate(Number(e.target.value))}
                      className="border border-gray-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                    >
                      {RATES.map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </div>
                  <PeriodFields
                    fromBeginning={aFromBeg} setFromBeginning={setAFromBeg}
                    validFrom={aFrom} setValidFrom={setAFrom}
                    openEnded={aOpen} setOpenEnded={setAOpen}
                    validTo={aTo} setValidTo={setATo}
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={!professionId}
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
              <button
                onClick={() => { setAFromBeg(false); setAFrom(month); setAOpen(true); setATo(''); setAdding(true); }}
                className="mt-3 text-sm text-blue-600 hover:text-blue-800 underline"
              >
                + Додати призначення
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

      {periodToDelete && (
        <ConfirmModal
          danger
          message={`Видалити призначення «${periodToDelete.professionName}» (${fmtFrom(periodToDelete.validFrom)} — ${fmtTo(periodToDelete.validTo)})?`}
          onConfirm={handleDelete}
          onCancel={() => setPeriodToDelete(null)}
        />
      )}
    </div>
  );
}
