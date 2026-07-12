import { useState, useEffect, useCallback, type FormEvent } from 'react';
import NavBar from '../components/NavBar';
import { ConfirmModal } from '../components/dialogs';
import { apiErr } from '../utils/apiError';
import { currentMonth, isValidPeriod } from '../utils/period';
import {
  hrApi,
  BEGINNING,
  type ProfessionDto,
  type NormPeriodDto,
} from '../api/hr';

const fmtFrom = (validFrom: string) => (validFrom === BEGINNING ? 'від початку' : validFrom);
const fmtTo = (validTo: string | null) => (validTo === null ? '∞' : validTo);
const fmtNum = (n: number) => String(Number(n));

const modeBadge = (multiplyByDays: boolean) => (
  <span
    className={`text-xs font-medium px-1.5 py-0.5 rounded ${
      multiplyByDays ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700'
    }`}
  >
    {multiplyByDays ? 'Поліклініка' : 'Стаціонар'}
  </span>
);

// ─── Create profession modal ──────────────────────────────────────────────────

interface CreateProfessionModalProps {
  onCreated: (p: ProfessionDto) => void;
  onCancel: () => void;
}

function CreateProfessionModal({ onCreated, onCancel }: CreateProfessionModalProps) {
  const [name, setName] = useState('');
  const [dailyNorm, setDailyNorm] = useState('');
  const [treatmentDuration, setTreatmentDuration] = useState('');
  const [multiplyByDays, setMultiplyByDays] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const created = await hrApi.createProfession({
        name: name.trim(),
        dailyNorm: Number(dailyNorm),
        treatmentDuration: multiplyByDays ? 1 : Number(treatmentDuration),
        multiplyByDays,
      });
      onCreated(created);
    } catch (err) {
      setError(apiErr(err));
      setSaving(false);
    }
  };

  const valid =
    name.trim() !== '' &&
    dailyNorm !== '' &&
    Number(dailyNorm) >= 0 &&
    (multiplyByDays || (treatmentDuration !== '' && Number(treatmentDuration) > 0));

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl shadow-xl p-6 w-full max-w-md">
        <h2 className="text-base font-semibold text-gray-800 mb-4">Нова професія</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm text-gray-600 mb-1">Назва *</label>
            <input
              autoFocus
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm text-gray-600 mb-1">Режим обрахунку *</label>
            <select
              value={multiplyByDays ? 'poly' : 'stat'}
              onChange={(e) => setMultiplyByDays(e.target.value === 'poly')}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="stat">Стаціонар — норма × робочі дні ÷ тривалість лікування</option>
              <option value="poly">Поліклініка — норма × робочі дні</option>
            </select>
          </div>

          <div className="flex gap-3">
            <div className="flex-1">
              <label className="block text-sm text-gray-600 mb-1">Норма на день *</label>
              <input
                type="number"
                step="any"
                min="0"
                value={dailyNorm}
                onChange={(e) => setDailyNorm(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            {!multiplyByDays && (
              <div className="flex-1">
                <label className="block text-sm text-gray-600 mb-1">Тривалість лікування *</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={treatmentDuration}
                  onChange={(e) => setTreatmentDuration(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            )}
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800 border border-gray-300 rounded-lg"
            >
              Скасувати
            </button>
            <button
              type="submit"
              disabled={!valid || saving}
              className="px-4 py-2 text-sm bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg"
            >
              Створити
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Norms panel (періоди) ────────────────────────────────────────────────────

interface NormsPanelProps {
  profession: ProfessionDto;
  onRenamed: () => void;
  onDeleted: () => void;
}

function NormsPanel({ profession, onRenamed, onDeleted }: NormsPanelProps) {
  const [periods, setPeriods] = useState<NormPeriodDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [adding, setAdding] = useState(false);
  const [validFrom, setValidFrom] = useState(currentMonth());
  const [validTo, setValidTo] = useState('');
  const [dailyNorm, setDailyNorm] = useState('');
  const [treatmentDuration, setTreatmentDuration] = useState('');
  const [multiplyByDays, setMultiplyByDays] = useState(false);

  const [renaming, setRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState(profession.name);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [periodToDelete, setPeriodToDelete] = useState<NormPeriodDto | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setError('');
    hrApi
      .getNormPeriods(profession.id)
      .then(setPeriods)
      .catch((err) => setError(apiErr(err)))
      .finally(() => setLoading(false));
  }, [profession.id]);

  // NormsPanel монтується заново на кожну професію (key={profession.id}),
  // тому окремо скидати локальний стан не потрібно.
  useEffect(() => { load(); }, [load]);

  const startAdd = () => {
    const last = periods[periods.length - 1];
    setDailyNorm(last ? String(Number(last.dailyNorm)) : '');
    setTreatmentDuration(last ? String(Number(last.treatmentDuration)) : '');
    setMultiplyByDays(last ? last.multiplyByDays : false);
    setValidFrom(currentMonth());
    setValidTo('');
    setAdding(true);
  };

  const submitChange = async (e: FormEvent) => {
    e.preventDefault();
    if (!isValidPeriod(validFrom) || (validTo !== '' && !isValidPeriod(validTo))) {
      setError('Невірний формат періоду (очікується РРРР-ММ)');
      return;
    }
    try {
      await hrApi.changeNorm(profession.id, {
        validFrom,
        validTo: validTo === '' ? null : validTo,
        dailyNorm: Number(dailyNorm),
        treatmentDuration: multiplyByDays ? 1 : Number(treatmentDuration),
        multiplyByDays,
      });
      setAdding(false);
      load();
    } catch (err) {
      setError(apiErr(err));
    }
  };

  const commitRename = async () => {
    const trimmed = nameDraft.trim();
    setRenaming(false);
    if (!trimmed || trimmed === profession.name) return;
    try {
      await hrApi.renameProfession(profession.id, trimmed);
      onRenamed();
    } catch (err) {
      setError(apiErr(err));
      setNameDraft(profession.name);
    }
  };

  const handleDeleteProfession = async () => {
    setConfirmDelete(false);
    try {
      await hrApi.deleteProfession(profession.id);
      onDeleted();
    } catch (err) {
      setError(apiErr(err));
    }
  };

  const handleDeletePeriod = async () => {
    if (!periodToDelete) return;
    const target = periodToDelete;
    setPeriodToDelete(null);
    try {
      await hrApi.deleteNormPeriod(target.id);
      load();
    } catch (err) {
      setError(apiErr(err));
    }
  };

  const addValid =
    isValidPeriod(validFrom) &&
    dailyNorm !== '' &&
    Number(dailyNorm) >= 0 &&
    (multiplyByDays || (treatmentDuration !== '' && Number(treatmentDuration) > 0));

  return (
    <div>
      <div className="flex items-center gap-2 mb-4">
        {renaming ? (
          <span className="flex items-center gap-1 flex-1">
            <input
              autoFocus
              type="text"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitRename();
                if (e.key === 'Escape') { setNameDraft(profession.name); setRenaming(false); }
              }}
              className="border border-gray-300 rounded px-2 h-7 text-sm flex-1 focus:outline-none focus:ring-2 focus:ring-blue-400"
            />
            <button onClick={commitRename} className="text-sm text-green-600 hover:text-green-800 font-medium">✓</button>
            <button
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => { setNameDraft(profession.name); setRenaming(false); }}
              className="text-sm text-gray-400 hover:text-gray-600"
            >✕</button>
          </span>
        ) : (
          <>
            <h2 className="text-base font-semibold text-gray-800 flex-1">{profession.name}</h2>
            <button
              onClick={() => { setNameDraft(profession.name); setRenaming(true); }}
              title="Перейменувати"
              className="text-xs w-7 h-7 flex items-center justify-center border border-gray-300 rounded hover:bg-gray-50 text-gray-500 hover:text-gray-800"
            >✎</button>
            <button
              onClick={() => setConfirmDelete(true)}
              title="Видалити професію"
              className="text-xs w-7 h-7 flex items-center justify-center border border-red-200 rounded hover:bg-red-50 text-red-400 hover:text-red-600"
            >×</button>
          </>
        )}
      </div>

      {error && (
        <div className="mb-3 flex items-start gap-2 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          <p className="text-sm text-red-700 flex-1">{error}</p>
          <button onClick={() => setError('')} className="text-sm text-red-400 hover:text-red-600">✕</button>
        </div>
      )}

      {loading && <p className="text-sm text-gray-500">Завантаження...</p>}

      {!loading && (
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr className="text-left text-xs text-gray-500 uppercase tracking-wider">
                <th className="px-3 py-2 font-semibold">Дійсно з</th>
                <th className="px-3 py-2 font-semibold">Дійсно по</th>
                <th className="px-3 py-2 font-semibold">Режим</th>
                <th className="px-3 py-2 font-semibold text-right">Норма/день</th>
                <th className="px-3 py-2 font-semibold text-right">Тривалість</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {periods.map((p, i) => (
                <tr key={p.id} className="border-b border-gray-100 last:border-b-0">
                  <td className="px-3 py-2 text-gray-700">{fmtFrom(p.validFrom)}</td>
                  <td className="px-3 py-2 text-gray-700">{fmtTo(p.validTo)}</td>
                  <td className="px-3 py-2">{modeBadge(p.multiplyByDays)}</td>
                  <td className="px-3 py-2 text-right text-gray-800 font-medium">{fmtNum(p.dailyNorm)}</td>
                  <td className="px-3 py-2 text-right text-gray-500">
                    {p.multiplyByDays ? '—' : fmtNum(p.treatmentDuration)}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {periods.length > 1 && (
                      <button
                        onClick={() => setPeriodToDelete(p)}
                        className="text-xs text-red-400 hover:text-red-600 underline"
                      >
                        {i === 0 ? '× видалити' : '× видалити'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {adding ? (
        <form onSubmit={submitChange} className="mt-3 bg-white border border-gray-200 rounded-xl p-4 space-y-3">
          <div className="flex gap-3">
            <div>
              <label className="block text-xs text-gray-500 mb-1">Дійсно з (РРРР-ММ) *</label>
              <input
                type="text"
                value={validFrom}
                onChange={(e) => setValidFrom(e.target.value)}
                placeholder="2025-01"
                pattern="\d{4}-\d{2}"
                className="border border-gray-300 rounded px-2 py-1 text-sm w-28 focus:outline-none focus:ring-2 focus:ring-blue-400"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">Дійсно по (порожньо = ∞)</label>
              <input
                type="text"
                value={validTo}
                onChange={(e) => setValidTo(e.target.value)}
                placeholder="2025-12"
                pattern="\d{4}-\d{2}"
                className="border border-gray-300 rounded px-2 py-1 text-sm w-28 focus:outline-none focus:ring-2 focus:ring-blue-400"
              />
            </div>
            <div className="flex-1">
              <label className="block text-xs text-gray-500 mb-1">Режим *</label>
              <select
                value={multiplyByDays ? 'poly' : 'stat'}
                onChange={(e) => setMultiplyByDays(e.target.value === 'poly')}
                className="w-full border border-gray-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
              >
                <option value="stat">Стаціонар</option>
                <option value="poly">Поліклініка</option>
              </select>
            </div>
          </div>
          <div className="flex gap-3">
            <div>
              <label className="block text-xs text-gray-500 mb-1">Норма на день *</label>
              <input
                type="number"
                step="any"
                min="0"
                value={dailyNorm}
                onChange={(e) => setDailyNorm(e.target.value)}
                className="border border-gray-300 rounded px-2 py-1 text-sm w-28 focus:outline-none focus:ring-2 focus:ring-blue-400"
              />
            </div>
            {!multiplyByDays && (
              <div>
                <label className="block text-xs text-gray-500 mb-1">Тривалість лікування *</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={treatmentDuration}
                  onChange={(e) => setTreatmentDuration(e.target.value)}
                  className="border border-gray-300 rounded px-2 py-1 text-sm w-28 focus:outline-none focus:ring-2 focus:ring-blue-400"
                />
              </div>
            )}
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={!addValid}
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
        <button onClick={startAdd} className="mt-3 text-sm text-blue-600 hover:text-blue-800 underline">
          + Додати зміну
        </button>
      )}

      {confirmDelete && (
        <ConfirmModal
          danger
          message={`Видалити професію «${profession.name}»?`}
          onConfirm={handleDeleteProfession}
          onCancel={() => setConfirmDelete(false)}
        />
      )}
      {periodToDelete && (
        <ConfirmModal
          danger
          message={`Видалити період норм ${fmtFrom(periodToDelete.validFrom)} — ${fmtTo(periodToDelete.validTo)}?`}
          onConfirm={handleDeletePeriod}
          onCancel={() => setPeriodToDelete(null)}
        />
      )}
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function HrProfessionsPage() {
  const [professions, setProfessions] = useState<ProfessionDto[]>([]);
  const [selected, setSelected] = useState<ProfessionDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(
    () => localStorage.getItem('hr_prof_sidebar') !== 'closed',
  );

  const toggleSidebar = () => {
    const next = !sidebarOpen;
    setSidebarOpen(next);
    localStorage.setItem('hr_prof_sidebar', next ? 'open' : 'closed');
  };

  const load = useCallback((selectId?: string) => {
    setLoading(true);
    setError('');
    hrApi
      .getProfessions()
      .then((list) => {
        setProfessions(list);
        setSelected((cur) => {
          if (selectId) return list.find((p) => p.id === selectId) ?? null;
          if (cur) return list.find((p) => p.id === cur.id) ?? null;
          return null;
        });
      })
      .catch((err) => setError(apiErr(err)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="h-screen flex flex-col bg-gray-50">
      <NavBar />

      <div className="bg-white border-b border-gray-200 px-5 py-4 flex items-center gap-4 shrink-0">
        <h1 className="text-lg font-semibold text-gray-800">Професії</h1>
      </div>

      <div className="flex flex-1 min-h-0">
        {sidebarOpen ? (
          <aside className="w-56 shrink-0 bg-white border-r border-gray-200 flex flex-col">
            <div className="flex items-center justify-between px-3 py-2 border-b border-gray-100 shrink-0">
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Довідник</span>
              <button onClick={toggleSidebar} className="text-gray-400 hover:text-gray-600 text-sm px-1" title="Згорнути">‹</button>
            </div>
            <div className="px-3 pt-3 pb-2 shrink-0">
              <button
                onClick={() => setShowCreate(true)}
                className="w-full text-sm bg-blue-600 hover:bg-blue-700 text-white font-medium py-1.5 rounded-lg transition-colors"
              >
                + Нова професія
              </button>
            </div>
            <hr className="border-gray-200" />
            <div className="flex-1 overflow-y-auto">
              {loading && <p className="text-sm text-gray-500 p-3">Завантаження...</p>}
              {!loading && professions.length === 0 && (
                <p className="text-sm text-gray-400 italic p-3">Немає професій</p>
              )}
              <ul>
                {professions.map((p) => (
                  <li key={p.id}>
                    <button
                      onClick={() => setSelected(p)}
                      className={`w-full text-left px-3 py-2 text-sm border-b border-gray-100 hover:bg-blue-50 transition-colors ${
                        selected?.id === p.id ? 'bg-blue-100 border-l-2 border-l-blue-500' : ''
                      }`}
                    >
                      <span className="truncate block font-medium text-gray-800">{p.name}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        ) : (
          <div className="w-9 shrink-0 bg-white border-r border-gray-200 flex flex-col items-center pt-3">
            <button onClick={toggleSidebar} className="text-gray-400 hover:text-gray-600 text-sm px-1" title="Розгорнути">›</button>
          </div>
        )}

        <main className="flex-1 overflow-y-auto px-6 py-6">
          {error && (
            <div className="mb-4 flex items-start gap-2 bg-red-50 border border-red-200 rounded-lg px-4 py-2">
              <p className="text-sm text-red-700 flex-1">{error}</p>
              <button onClick={() => setError('')} className="text-sm text-red-400 hover:text-red-600">✕</button>
            </div>
          )}

          {!selected ? (
            <p className="text-sm text-gray-400 italic">
              Оберіть професію ліворуч, щоб переглянути та змінити її норми по періодах.
            </p>
          ) : (
            <NormsPanel
              key={selected.id}
              profession={selected}
              onRenamed={() => load(selected.id)}
              onDeleted={() => { setSelected(null); load(); }}
            />
          )}
        </main>
      </div>

      {showCreate && (
        <CreateProfessionModal
          onCancel={() => setShowCreate(false)}
          onCreated={(p) => { setShowCreate(false); load(p.id); }}
        />
      )}
    </div>
  );
}
