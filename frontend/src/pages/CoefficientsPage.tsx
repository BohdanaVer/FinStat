import { useState, useEffect, useRef, Fragment, type FormEvent } from 'react';
import {
  coefficientsApi,
  type CoefficientDefinitionDto,
  type ScalarPeriodDto,
  type TextPeriodDto,
  type MapEntryDto,
  type MapPeriodDto,
  type MapPasteDiffResponse,
} from '../api/coefficients';
import { getPackages, createPackage, deletePackage, type PackageDto } from '../api/packages';

const PACKAGE_DISPLAY = (p: PackageDto) => p.name ?? p.code;
import NavBar from '../components/NavBar';
import { ConfirmModal } from '../components/dialogs';
import { apiErr } from '../utils/apiError';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const TYPE_LABELS: Record<'SCALAR' | 'MAP' | 'LIST' | 'TEXT', string> = {
  SCALAR: 'Числовий',
  MAP: 'Табличний',
  LIST: 'Список',
  TEXT: 'Текстовий',
};

function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function isActiveAt(validFrom: string, validTo: string | null, month: string): boolean {
  return validFrom <= month && (validTo === null || validTo >= month);
}

/** Початковий період (0000-01) показуємо як «від початку», а не сирим кодом. */
const BEGINNING = '0000-01';
function displayFrom(validFrom: string): string {
  return validFrom === BEGINNING ? 'від початку' : validFrom;
}

function typeBadge(t: 'SCALAR' | 'MAP' | 'LIST' | 'TEXT') {
  const cls =
    t === 'SCALAR'
      ? 'bg-blue-100 text-blue-700'
      : t === 'MAP'
      ? 'bg-purple-100 text-purple-700'
      : t === 'LIST'
      ? 'bg-green-100 text-green-700'
      : 'bg-amber-100 text-amber-700';
  return (
    <span className={`ml-1 text-xs font-medium px-1.5 py-0.5 rounded ${cls}`}>{TYPE_LABELS[t]}</span>
  );
}

// ─── Create Modal ─────────────────────────────────────────────────────────────

interface CreateModalProps {
  packageCode: string;
  onClose: () => void;
  onCreated: (def: CoefficientDefinitionDto) => void;
}

function CreateModal({ packageCode, onClose, onCreated }: CreateModalProps) {
  const [displayName, setDisplayName] = useState('');
  const [coeffType, setCoeffType] = useState<'SCALAR' | 'MAP' | 'LIST' | 'TEXT'>('SCALAR');
  const [mapKeyLabel, setMapKeyLabel] = useState('');
  const [mapValueLabels, setMapValueLabels] = useState('');
  const [initialValue, setInitialValue] = useState('');
  const [initialTextValue, setInitialTextValue] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const created = await coefficientsApi.create({
        packageCode,
        displayName,
        coeffType,
        ...(coeffType === 'MAP' && {
          mapKeyLabel: mapKeyLabel || undefined,
          mapValueLabels: mapValueLabels
            ? mapValueLabels.split(',').map((s) => s.trim()).filter(Boolean)
            : undefined,
        }),
        ...(coeffType === 'SCALAR' && initialValue !== ''
          ? { initialValue: parseFloat(initialValue) }
          : {}),
        ...(coeffType === 'TEXT' && initialTextValue !== ''
          ? { initialTextValue }
          : {}),
      });
      onCreated(created);
    } catch (err) {
      setError(apiErr(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl shadow-xl p-6 w-full max-w-md">
        <h2 className="text-lg font-semibold mb-4">Новий коефіцієнт</h2>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Назва <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Тип</label>
            <div className="flex gap-4">
              {(['SCALAR', 'MAP', 'LIST', 'TEXT'] as const).map((t) => (
                <label key={t} className="flex items-center gap-1.5 text-sm cursor-pointer">
                  <input
                    type="radio"
                    name="coeffType"
                    value={t}
                    checked={coeffType === t}
                    onChange={() => setCoeffType(t)}
                  />
                  {TYPE_LABELS[t]}
                </label>
              ))}
            </div>
          </div>
          {coeffType === 'MAP' && (
            <>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Назва ключа
                </label>
                <input
                  type="text"
                  value={mapKeyLabel}
                  onChange={(e) => setMapKeyLabel(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Назви стовпців (через кому)
                </label>
                <input
                  type="text"
                  value={mapValueLabels}
                  onChange={(e) => setMapValueLabels(e.target.value)}
                  placeholder="значення1, значення2"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </>
          )}
          {coeffType === 'SCALAR' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Початкове значення
              </label>
              <input
                type="number"
                step="any"
                value={initialValue}
                onChange={(e) => setInitialValue(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <p className="text-xs text-gray-400 mt-1">Діє від початку. Якщо не вказати — 0; змінити можна пізніше.</p>
            </div>
          )}
          {coeffType === 'TEXT' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Початкове значення
              </label>
              <input
                type="text"
                value={initialTextValue}
                onChange={(e) => setInitialTextValue(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <p className="text-xs text-gray-400 mt-1">Діє від початку; змінити можна пізніше.</p>
            </div>
          )}
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800 border border-gray-300 rounded-lg"
            >
              Скасувати
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 text-sm bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg"
            >
              {loading ? 'Створення...' : 'Створити'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Scalar Detail Panel ──────────────────────────────────────────────────────

interface ScalarPanelProps {
  coeff: CoefficientDefinitionDto;
}

function ScalarPanel({ coeff }: ScalarPanelProps) {
  const [periods, setPeriods] = useState<ScalarPeriodDto[]>([]);
  const [loadingPeriods, setLoadingPeriods] = useState(false);
  const [periodsError, setPeriodsError] = useState('');

  // Add change form
  const [showAddForm, setShowAddForm] = useState(false);
  const [addValidFrom, setAddValidFrom] = useState('');
  const [addValidTo, setAddValidTo] = useState('');
  const [addValue, setAddValue] = useState('');
  const [addLoading, setAddLoading] = useState(false);
  const [addError, setAddError] = useState('');

  // Inline editing state: { periodId → { type: 'boundary'|'value', inputVal, loading, error } }
  const [editState, setEditState] = useState<
    Record<string, { type: 'boundary' | 'value'; inputVal: string; loading: boolean; error: string }>
  >({});

  const [showCurrentOnly, setShowCurrentOnly] = useState(false);
  const [currentDate, setCurrentDate] = useState(currentMonth);

  const loadPeriods = async () => {
    setLoadingPeriods(true);
    setPeriodsError('');
    try {
      const data = await coefficientsApi.getScalarPeriods(coeff.id);
      setPeriods(data);
    } catch (err) {
      setPeriodsError(apiErr(err));
    } finally {
      setLoadingPeriods(false);
    }
  };

  useEffect(() => {
    loadPeriods();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coeff.id]);

  const handleAddChange = async (e: FormEvent) => {
    e.preventDefault();
    setAddError('');
    setAddLoading(true);
    try {
      await coefficientsApi.changeScalarValue(coeff.id, {
        validFrom: addValidFrom,
        ...(addValidTo ? { validTo: addValidTo } : {}),
        value: parseFloat(addValue),
      });
      setShowAddForm(false);
      setAddValidFrom('');
      setAddValidTo('');
      setAddValue('');
      await loadPeriods();
    } catch (err) {
      setAddError(apiErr(err));
    } finally {
      setAddLoading(false);
    }
  };

  const startEdit = (
    periodId: string,
    type: 'boundary' | 'value',
    currentVal: string
  ) => {
    setEditState((prev) => ({
      ...prev,
      [periodId]: { type, inputVal: currentVal, loading: false, error: '' },
    }));
  };

  const cancelEdit = (periodId: string) => {
    setEditState((prev) => {
      const next = { ...prev };
      delete next[periodId];
      return next;
    });
  };

  const commitEdit = async (periodId: string) => {
    const es = editState[periodId];
    if (!es) return;
    setEditState((prev) => ({ ...prev, [periodId]: { ...prev[periodId], loading: true, error: '' } }));
    try {
      if (es.type === 'boundary') {
        await coefficientsApi.editPeriodBoundary(coeff.id, periodId, { newValidFrom: es.inputVal });
      } else {
        await coefficientsApi.editPeriodValue(coeff.id, periodId, { newValue: parseFloat(es.inputVal) });
      }
      cancelEdit(periodId);
      await loadPeriods();
    } catch (err) {
      setEditState((prev) => ({
        ...prev,
        [periodId]: { ...prev[periodId], loading: false, error: apiErr(err) },
      }));
    }
  };

  const displayedPeriods = showCurrentOnly
    ? periods.filter((p) => isActiveAt(p.validFrom, p.validTo, currentDate))
    : periods;

  return (
    <div className="border border-gray-200 rounded-lg overflow-hidden mt-2">
      <div className="px-3 py-2 bg-gray-50 border-b border-gray-200">
        <span className="text-sm font-medium text-gray-700">Часові значення</span>
      </div>
      <div className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <label className="flex items-center gap-1.5 text-xs text-gray-500 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showCurrentOnly}
              onChange={(e) => setShowCurrentOnly(e.target.checked)}
              className="rounded"
            />
            Лише актуальні на
            <input
              type="text"
              value={currentDate}
              onChange={(e) => setCurrentDate(e.target.value)}
              placeholder="2025-01"
              className="border border-gray-300 rounded px-1.5 py-0.5 text-xs w-20 focus:outline-none focus:ring-1 focus:ring-blue-400"
            />
          </label>
        </div>
      {loadingPeriods && <p className="text-sm text-gray-500">Завантаження...</p>}
      {periodsError && <p className="text-sm text-red-600">{periodsError}</p>}
      {!loadingPeriods && displayedPeriods.length === 0 && !periodsError && (
        <p className="text-sm text-gray-400 italic">
          {showCurrentOnly ? `Немає активних значень на ${currentDate}` : 'Немає значень'}
        </p>
      )}
      {displayedPeriods.length > 0 && (
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="bg-gray-50 text-gray-600">
              <th className="text-left px-2 py-1 border border-gray-200">Дійсно з</th>
              <th className="text-left px-2 py-1 border border-gray-200">Дійсно по</th>
              <th className="text-left px-2 py-1 border border-gray-200">Значення</th>
              <th className="text-left px-2 py-1 border border-gray-200">Дії</th>
            </tr>
          </thead>
          <tbody>
            {displayedPeriods.map((p, idx) => {
              const es = editState[p.id];
              const isFirst = idx === 0;
              return (
                <tr key={p.id} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="px-2 py-1.5 border border-gray-200 font-mono text-xs">
                    {es?.type === 'boundary' ? (
                      <span className="flex items-center gap-1">
                        <input
                          type="text"
                          value={es.inputVal}
                          autoFocus
                          onChange={(e) =>
                            setEditState((prev) => ({
                              ...prev,
                              [p.id]: { ...prev[p.id], inputVal: e.target.value },
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitEdit(p.id);
                            if (e.key === 'Escape') cancelEdit(p.id);
                          }}
                          onBlur={() => commitEdit(p.id)}
                          placeholder="YYYY-MM"
                          className="border border-gray-300 rounded px-1 py-0.5 w-24 text-xs focus:outline-none focus:ring-1 focus:ring-blue-400"
                        />
                        <button
                          onClick={() => commitEdit(p.id)}
                          disabled={es.loading}
                          className="text-green-600 hover:text-green-800 disabled:opacity-50 text-xs"
                        >
                          {es.loading ? '...' : '✓'}
                        </button>
                        <button
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => cancelEdit(p.id)}
                          className="text-gray-400 hover:text-gray-600 text-xs"
                        >
                          ✕
                        </button>
                        {es.error && <span className="text-red-600 text-xs ml-1">{es.error}</span>}
                      </span>
                    ) : (
                      displayFrom(p.validFrom)
                    )}
                  </td>
                  <td className="px-2 py-1.5 border border-gray-200 font-mono text-xs text-gray-500">
                    {p.validTo ?? '—'}
                  </td>
                  <td className="px-2 py-1.5 border border-gray-200 font-mono">
                    {es?.type === 'value' ? (
                      <span className="flex items-center gap-1">
                        <input
                          type="number"
                          step="any"
                          value={es.inputVal}
                          autoFocus
                          onChange={(e) =>
                            setEditState((prev) => ({
                              ...prev,
                              [p.id]: { ...prev[p.id], inputVal: e.target.value },
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitEdit(p.id);
                            if (e.key === 'Escape') cancelEdit(p.id);
                          }}
                          onBlur={() => commitEdit(p.id)}
                          className="border border-gray-300 rounded px-1 py-0.5 w-24 text-xs focus:outline-none focus:ring-1 focus:ring-blue-400"
                        />
                        <button
                          onClick={() => commitEdit(p.id)}
                          disabled={es.loading}
                          className="text-green-600 hover:text-green-800 disabled:opacity-50 text-xs"
                        >
                          {es.loading ? '...' : '✓'}
                        </button>
                        <button
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => cancelEdit(p.id)}
                          className="text-gray-400 hover:text-gray-600 text-xs"
                        >
                          ✕
                        </button>
                        {es.error && <span className="text-red-600 text-xs ml-1">{es.error}</span>}
                      </span>
                    ) : (
                      p.value.toFixed(2)
                    )}
                  </td>
                  <td className="px-2 py-1.5 border border-gray-200">
                    <div className="flex gap-1 flex-wrap">
                      {!isFirst && !es && (
                        <button
                          onClick={() => startEdit(p.id, 'boundary', p.validFrom)}
                          className="text-xs text-blue-600 hover:text-blue-800 underline"
                        >
                          ред. межу
                        </button>
                      )}
                      {!es && (
                        <button
                          onClick={() => startEdit(p.id, 'value', String(p.value))}
                          className="text-xs text-blue-600 hover:text-blue-800 underline"
                        >
                          ред. знач.
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      {/* Add change form */}
      {showAddForm ? (
        <form onSubmit={handleAddChange} className="mt-3 p-3 border border-gray-200 rounded-lg bg-gray-50 space-y-2">
          <p className="text-xs font-semibold text-gray-600 mb-1">Додати зміну</p>
          <div className="flex flex-wrap gap-2">
            <div className="flex flex-col gap-0.5">
              <label className="text-xs text-gray-600">Дійсно з (YYYY-MM) *</label>
              <input
                type="text"
                value={addValidFrom}
                onChange={(e) => setAddValidFrom(e.target.value)}
                placeholder="2026-01"
                required
                pattern="\d{4}-\d{2}"
                className="border border-gray-300 rounded px-2 py-1 text-sm w-28 focus:outline-none focus:ring-2 focus:ring-blue-400"
              />
            </div>
            <div className="flex flex-col gap-0.5">
              <label className="text-xs text-gray-600">Дійсно по (YYYY-MM)</label>
              <input
                type="text"
                value={addValidTo}
                onChange={(e) => setAddValidTo(e.target.value)}
                placeholder="2027-12"
                pattern="\d{4}-\d{2}"
                className="border border-gray-300 rounded px-2 py-1 text-sm w-28 focus:outline-none focus:ring-2 focus:ring-blue-400"
              />
            </div>
            <div className="flex flex-col gap-0.5">
              <label className="text-xs text-gray-600">Значення *</label>
              <input
                type="number"
                step="any"
                value={addValue}
                onChange={(e) => setAddValue(e.target.value)}
                required
                className="border border-gray-300 rounded px-2 py-1 text-sm w-28 focus:outline-none focus:ring-2 focus:ring-blue-400"
              />
            </div>
          </div>
          {addError && <p className="text-xs text-red-600">{addError}</p>}
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={addLoading}
              className="text-sm px-3 py-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg"
            >
              {addLoading ? 'Збереження...' : 'Зберегти'}
            </button>
            <button
              type="button"
              onClick={() => { setShowAddForm(false); setAddError(''); }}
              className="text-sm px-3 py-1 border border-gray-300 rounded-lg text-gray-600 hover:text-gray-800"
            >
              Скасувати
            </button>
          </div>
        </form>
      ) : (
        <button
          onClick={() => setShowAddForm(true)}
          className="mt-3 text-sm text-blue-600 hover:text-blue-800 underline"
        >
          + Додати зміну
        </button>
      )}
      </div>
    </div>
  );
}

// ─── Text Detail Panel ────────────────────────────────────────────────────────

interface TextPanelProps {
  coeff: CoefficientDefinitionDto;
}

function TextPanel({ coeff }: TextPanelProps) {
  const [periods, setPeriods] = useState<TextPeriodDto[]>([]);
  const [loadingPeriods, setLoadingPeriods] = useState(false);
  const [periodsError, setPeriodsError] = useState('');

  const [showAddForm, setShowAddForm] = useState(false);
  const [addValidFrom, setAddValidFrom] = useState('');
  const [addValidTo, setAddValidTo] = useState('');
  const [addValue, setAddValue] = useState('');
  const [addLoading, setAddLoading] = useState(false);
  const [addError, setAddError] = useState('');

  const [editState, setEditState] = useState<
    Record<string, { type: 'boundary' | 'value'; inputVal: string; loading: boolean; error: string }>
  >({});

  const [showCurrentOnly, setShowCurrentOnly] = useState(false);
  const [currentDate, setCurrentDate] = useState(currentMonth);

  const loadPeriods = async () => {
    setLoadingPeriods(true);
    setPeriodsError('');
    try {
      const data = await coefficientsApi.getTextPeriods(coeff.id);
      setPeriods(data);
    } catch (err) {
      setPeriodsError(apiErr(err));
    } finally {
      setLoadingPeriods(false);
    }
  };

  useEffect(() => {
    loadPeriods();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coeff.id]);

  const handleAddChange = async (e: FormEvent) => {
    e.preventDefault();
    setAddError('');
    setAddLoading(true);
    try {
      await coefficientsApi.changeTextValue(coeff.id, {
        validFrom: addValidFrom,
        ...(addValidTo ? { validTo: addValidTo } : {}),
        value: addValue,
      });
      setShowAddForm(false);
      setAddValidFrom('');
      setAddValidTo('');
      setAddValue('');
      await loadPeriods();
    } catch (err) {
      setAddError(apiErr(err));
    } finally {
      setAddLoading(false);
    }
  };

  const startEdit = (periodId: string, type: 'boundary' | 'value', currentVal: string) => {
    setEditState((prev) => ({ ...prev, [periodId]: { type, inputVal: currentVal, loading: false, error: '' } }));
  };

  const cancelEdit = (periodId: string) => {
    setEditState((prev) => { const next = { ...prev }; delete next[periodId]; return next; });
  };

  const commitEdit = async (periodId: string) => {
    const es = editState[periodId];
    if (!es) return;
    setEditState((prev) => ({ ...prev, [periodId]: { ...prev[periodId], loading: true, error: '' } }));
    try {
      if (es.type === 'boundary') {
        await coefficientsApi.editTextPeriodBoundary(coeff.id, periodId, { newValidFrom: es.inputVal });
      } else {
        await coefficientsApi.editTextPeriodValue(coeff.id, periodId, { newValue: es.inputVal });
      }
      cancelEdit(periodId);
      await loadPeriods();
    } catch (err) {
      setEditState((prev) => ({ ...prev, [periodId]: { ...prev[periodId], loading: false, error: apiErr(err) } }));
    }
  };

  const displayedPeriods = showCurrentOnly
    ? periods.filter((p) => isActiveAt(p.validFrom, p.validTo, currentDate))
    : periods;

  return (
    <div className="border border-gray-200 rounded-lg overflow-hidden mt-2">
      <div className="px-3 py-2 bg-gray-50 border-b border-gray-200">
        <span className="text-sm font-medium text-gray-700">Текстові значення</span>
      </div>
      <div className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <label className="flex items-center gap-1.5 text-xs text-gray-500 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showCurrentOnly}
              onChange={(e) => setShowCurrentOnly(e.target.checked)}
              className="rounded"
            />
            Лише актуальні на
            <input
              type="text"
              value={currentDate}
              onChange={(e) => setCurrentDate(e.target.value)}
              placeholder="2025-01"
              className="border border-gray-300 rounded px-1.5 py-0.5 text-xs w-20 focus:outline-none focus:ring-1 focus:ring-blue-400"
            />
          </label>
        </div>
        {loadingPeriods && <p className="text-sm text-gray-500">Завантаження...</p>}
        {periodsError && <p className="text-sm text-red-600">{periodsError}</p>}
        {!loadingPeriods && displayedPeriods.length === 0 && !periodsError && (
          <p className="text-sm text-gray-400 italic">
            {showCurrentOnly ? `Немає активних значень на ${currentDate}` : 'Немає значень'}
          </p>
        )}
        {displayedPeriods.length > 0 && (
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-gray-50 text-gray-600">
                <th className="text-left px-2 py-1 border border-gray-200">Дійсно з</th>
                <th className="text-left px-2 py-1 border border-gray-200">Дійсно по</th>
                <th className="text-left px-2 py-1 border border-gray-200">Значення</th>
                <th className="text-left px-2 py-1 border border-gray-200">Дії</th>
              </tr>
            </thead>
            <tbody>
              {displayedPeriods.map((p, idx) => {
                const es = editState[p.id];
                const isFirst = idx === 0;
                return (
                  <tr key={p.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="px-2 py-1.5 border border-gray-200 font-mono text-xs">
                      {es?.type === 'boundary' ? (
                        <span className="flex items-center gap-1">
                          <input
                            type="text"
                            value={es.inputVal}
                            autoFocus
                            onChange={(e) => setEditState((prev) => ({ ...prev, [p.id]: { ...prev[p.id], inputVal: e.target.value } }))}
                            onKeyDown={(e) => { if (e.key === 'Enter') commitEdit(p.id); if (e.key === 'Escape') cancelEdit(p.id); }}
                            onBlur={() => commitEdit(p.id)}
                            placeholder="YYYY-MM"
                            className="border border-gray-300 rounded px-1 py-0.5 w-24 text-xs focus:outline-none focus:ring-1 focus:ring-blue-400"
                          />
                          <button onClick={() => commitEdit(p.id)} disabled={es.loading} className="text-green-600 hover:text-green-800 disabled:opacity-50 text-xs">{es.loading ? '...' : '✓'}</button>
                          <button onMouseDown={(e) => e.preventDefault()} onClick={() => cancelEdit(p.id)} className="text-gray-400 hover:text-gray-600 text-xs">✕</button>
                        </span>
                      ) : displayFrom(p.validFrom)}
                    </td>
                    <td className="px-2 py-1.5 border border-gray-200 font-mono text-xs text-gray-500">{p.validTo ?? '—'}</td>
                    <td className="px-2 py-1.5 border border-gray-200">
                      {es?.type === 'value' ? (
                        <span className="flex items-center gap-1">
                          <input
                            type="text"
                            value={es.inputVal}
                            autoFocus
                            onChange={(e) => setEditState((prev) => ({ ...prev, [p.id]: { ...prev[p.id], inputVal: e.target.value } }))}
                            onKeyDown={(e) => { if (e.key === 'Enter') commitEdit(p.id); if (e.key === 'Escape') cancelEdit(p.id); }}
                            onBlur={() => commitEdit(p.id)}
                            className="border border-gray-300 rounded px-1 py-0.5 w-40 text-xs focus:outline-none focus:ring-1 focus:ring-blue-400"
                          />
                          <button onClick={() => commitEdit(p.id)} disabled={es.loading} className="text-green-600 hover:text-green-800 disabled:opacity-50 text-xs">{es.loading ? '...' : '✓'}</button>
                          <button onMouseDown={(e) => e.preventDefault()} onClick={() => cancelEdit(p.id)} className="text-gray-400 hover:text-gray-600 text-xs">✕</button>
                        </span>
                      ) : <span className="font-mono text-xs">{p.value}</span>}
                    </td>
                    <td className="px-2 py-1.5 border border-gray-200">
                      {es ? (
                        <span className="flex items-center gap-1 flex-wrap text-xs">
                          {es.error && <span className="text-red-600">{es.error}</span>}
                        </span>
                      ) : (
                        <div className="flex gap-1 flex-wrap text-xs">
                          {!isFirst && (
                            <button onClick={() => startEdit(p.id, 'boundary', p.validFrom)} className="text-blue-600 hover:text-blue-800 underline">ред. межу</button>
                          )}
                          <button onClick={() => startEdit(p.id, 'value', p.value)} className="text-blue-600 hover:text-blue-800 underline">ред. знач.</button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {showAddForm ? (
          <form onSubmit={handleAddChange} className="mt-3 p-3 border border-gray-200 rounded-lg bg-gray-50 space-y-2">
            <p className="text-xs font-semibold text-gray-600 mb-1">Додати зміну</p>
            <div className="flex flex-wrap gap-2">
              <div className="flex flex-col gap-0.5">
                <label className="text-xs text-gray-600">Дійсно з (YYYY-MM) *</label>
                <input type="text" value={addValidFrom} onChange={(e) => setAddValidFrom(e.target.value)} placeholder="2026-01" required className="border border-gray-300 rounded px-2 py-1 text-xs w-28 focus:outline-none focus:ring-1 focus:ring-blue-400" />
              </div>
              <div className="flex flex-col gap-0.5">
                <label className="text-xs text-gray-600">Дійсно по (YYYY-MM)</label>
                <input type="text" value={addValidTo} onChange={(e) => setAddValidTo(e.target.value)} placeholder="необов'язково" className="border border-gray-300 rounded px-2 py-1 text-xs w-28 focus:outline-none focus:ring-1 focus:ring-blue-400" />
              </div>
              <div className="flex flex-col gap-0.5">
                <label className="text-xs text-gray-600">Значення *</label>
                <input type="text" value={addValue} onChange={(e) => setAddValue(e.target.value)} required className="border border-gray-300 rounded px-2 py-1 text-xs w-40 focus:outline-none focus:ring-1 focus:ring-blue-400" />
              </div>
            </div>
            {addError && <p className="text-xs text-red-600">{addError}</p>}
            <div className="flex gap-2">
              <button type="submit" disabled={addLoading} className="text-sm px-3 py-1 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
                {addLoading ? 'Збереження...' : 'Зберегти'}
              </button>
              <button type="button" onClick={() => { setShowAddForm(false); setAddError(''); }} className="text-sm px-3 py-1 border border-gray-300 rounded-lg text-gray-600 hover:text-gray-800">
                Скасувати
              </button>
            </div>
          </form>
        ) : (
          <button onClick={() => setShowAddForm(true)} className="mt-3 text-sm text-blue-600 hover:text-blue-800 underline">
            + Додати зміну
          </button>
        )}
      </div>
    </div>
  );
}

// ─── Map / List Detail Panel ──────────────────────────────────────────────────

type MapPeriodEditState =
  | { type: 'boundary'; inputVal: string; loading: boolean; error: string }
  | { type: 'values'; inputVals: Record<string, string>; loading: boolean; error: string };

// ─── Single Entry Form (MAP and LIST) ─────────────────────────────────────────

interface SingleEntryFormProps {
  coeff: CoefficientDefinitionDto;
  valueLabels: string[];
  onSaved: () => void;
}

function SingleEntryForm({ coeff, valueLabels, onSaved }: SingleEntryFormProps) {
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState('');
  const [values, setValues] = useState<Record<string, string>>({});
  const [active, setActive] = useState(true);
  const [appliedFrom, setAppliedFrom] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!key.trim() || !appliedFrom.trim()) {
      setError('Введіть значення та дату');
      return;
    }
    setError('');
    setLoading(true);
    try {
      let tsvData: string;
      if (coeff.coeffType === 'LIST') {
        tsvData = `Значення\t_active\n${key.trim()}\t${active ? 1 : 0}`;
      } else {
        const cols = valueLabels.length > 0 ? valueLabels : Object.keys(values);
        const header = [coeff.mapKeyLabel || 'Ключ', ...cols].join('\t');
        const row = [key.trim(), ...cols.map((lbl) => values[lbl] ?? '')].join('\t');
        tsvData = `${header}\n${row}`;
      }
      await coefficientsApi.applyPaste(coeff.id, { tsvData, appliedFrom, deactivateMissing: false });
      setKey('');
      setValues({});
      setActive(true);
      setAppliedFrom('');
      onSaved();
    } catch (err) {
      setError(apiErr(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="border border-gray-200 rounded-lg overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-3 py-2 bg-gray-50 hover:bg-gray-100 text-sm font-medium text-gray-700"
      >
        <span>Одиночний запис</span>
        <span>{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <form onSubmit={handleSubmit} className="p-4 space-y-3">
          <div className="flex items-center gap-3">
            <label className="text-sm text-gray-600 w-36 shrink-0 text-right">
              {coeff.coeffType === 'LIST' ? 'Значення' : (coeff.mapKeyLabel || 'Ключ')}
            </label>
            <input
              type="text"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              className="flex-1 border border-gray-300 rounded px-2 py-1.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-400"
            />
          </div>
          {coeff.coeffType === 'LIST' && (
            <div className="flex items-center gap-3">
              <label className="text-sm text-gray-600 w-36 shrink-0 text-right">Стан</label>
              <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="rounded"
                />
                В списку
              </label>
            </div>
          )}
          {coeff.coeffType === 'MAP' && valueLabels.map((lbl) => (
            <div key={lbl} className="flex items-center gap-3">
              <label className="text-sm text-gray-600 w-36 shrink-0 text-right">{lbl}</label>
              <input
                type="number"
                step="any"
                value={values[lbl] ?? ''}
                onChange={(e) => setValues((v) => ({ ...v, [lbl]: e.target.value }))}
                className="w-36 border border-gray-300 rounded px-2 py-1.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-400"
              />
            </div>
          ))}
          <div className="flex items-center gap-3">
            <label className="text-sm text-gray-600 w-36 shrink-0 text-right">Чинно з</label>
            <input
              type="text"
              value={appliedFrom}
              onChange={(e) => setAppliedFrom(e.target.value)}
              placeholder="2025-01"
              className="w-28 border border-gray-300 rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
            />
          </div>
          {error && <p className="text-sm text-red-600 pl-40">{error}</p>}
          <div className="pl-40">
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-1.5 text-sm bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg"
            >
              {loading ? 'Збереження...' : 'Додати / оновити'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

// ─── Map Panel ─────────────────────────────────────────────────────────────────

interface MapPanelProps {
  coeff: CoefficientDefinitionDto;
}

function MapPanel({ coeff }: MapPanelProps) {
  const [entries, setEntries] = useState<MapEntryDto[]>([]);
  const [loadingEntries, setLoadingEntries] = useState(false);
  const [entriesError, setEntriesError] = useState('');

  const [tsvData, setTsvData] = useState('');
  const [appliedFrom, setAppliedFrom] = useState('');
  const [deactivateMissing, setDeactivateMissing] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [applyLoading, setApplyLoading] = useState(false);
  const [pasteError, setPasteError] = useState('');
  const [diff, setDiff] = useState<MapPasteDiffResponse | null>(null);

  const [pasteOpen, setPasteOpen] = useState(true);
  const [entriesOpen, setEntriesOpen] = useState(false);

  // inline editing: periodId → edit state
  const [editState, setEditState] = useState<Record<string, MapPeriodEditState>>({});

  // confirm modal state
  const [confirmModal, setConfirmModal] = useState<{ message: string; onConfirm: () => void } | null>(null);

  const [showCurrentOnly, setShowCurrentOnly] = useState(false);
  const [currentDate, setCurrentDate] = useState(currentMonth);

  const loadEntries = async () => {
    setLoadingEntries(true);
    setEntriesError('');
    try {
      const data = await coefficientsApi.getMapEntries(coeff.id);
      setEntries(data);
    } catch (err) {
      setEntriesError(apiErr(err));
    } finally {
      setLoadingEntries(false);
    }
  };

  useEffect(() => {
    loadEntries();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coeff.id]);

  const effectiveTsv = coeff.coeffType === 'LIST'
    ? `Значення\t_active\n${tsvData.split('\n').filter(l => l.trim()).map(l => `${l.trim()}\t1`).join('\n')}`
    : tsvData;

  const handlePreview = async () => {
    if (!tsvData.trim() || !appliedFrom.trim()) {
      setPasteError('Вставте дані та вкажіть дату застосування');
      return;
    }
    setPasteError('');
    setDiff(null);
    setPreviewLoading(true);
    try {
      const result = await coefficientsApi.previewPaste(coeff.id, { tsvData: effectiveTsv, appliedFrom, deactivateMissing });
      setDiff(result);
    } catch (err) {
      setPasteError(apiErr(err));
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleApply = async () => {
    if (!tsvData.trim() || !appliedFrom.trim()) {
      setPasteError('Вставте дані та вкажіть дату застосування');
      return;
    }
    setPasteError('');
    setApplyLoading(true);
    try {
      await coefficientsApi.applyPaste(coeff.id, { tsvData: effectiveTsv, appliedFrom, deactivateMissing });
      setDiff(null);
      setTsvData('');
      setAppliedFrom('');
      await loadEntries();
    } catch (err) {
      setPasteError(apiErr(err));
    } finally {
      setApplyLoading(false);
    }
  };

  // ─── inline edit helpers ───────────────────────────────────────────────────

  const startEditBoundary = (period: MapPeriodDto) => {
    setEditState((prev) => ({
      ...prev,
      [period.id]: { type: 'boundary', inputVal: period.validFrom, loading: false, error: '' },
    }));
  };

  const startEditValues = (period: MapPeriodDto) => {
    const inputVals: Record<string, string> = {};
    for (const lbl of valueLabels) {
      inputVals[lbl] = String(period.values[lbl] ?? '');
    }
    setEditState((prev) => ({
      ...prev,
      [period.id]: { type: 'values', inputVals, loading: false, error: '' },
    }));
  };

  const cancelEdit = (periodId: string) => {
    setEditState((prev) => {
      const next = { ...prev };
      delete next[periodId];
      return next;
    });
  };

  const setEditLoading = (periodId: string, loading: boolean, error = '') => {
    setEditState((prev) => ({ ...prev, [periodId]: { ...prev[periodId], loading, error } as MapPeriodEditState }));
  };

  const commitEditBoundary = async (entryId: string, periodId: string) => {
    const es = editState[periodId];
    if (!es || es.type !== 'boundary') return;
    setEditLoading(periodId, true);
    try {
      await coefficientsApi.editMapPeriodBoundary(coeff.id, entryId, periodId, { newValidFrom: es.inputVal });
      cancelEdit(periodId);
      await loadEntries();
    } catch (err) {
      setEditLoading(periodId, false, apiErr(err));
    }
  };

  const commitEditValues = async (entryId: string, periodId: string) => {
    const es = editState[periodId];
    if (!es || es.type !== 'values') return;
    setEditLoading(periodId, true);
    try {
      const values: Record<string, number> = {};
      for (const [k, v] of Object.entries(es.inputVals)) {
        const n = parseFloat(v);
        if (!isNaN(n)) values[k] = n;
      }
      await coefficientsApi.editMapPeriodValues(coeff.id, entryId, periodId, { values });
      cancelEdit(periodId);
      await loadEntries();
    } catch (err) {
      setEditLoading(periodId, false, apiErr(err));
    }
  };

  const handleDeleteEntry = (entryId: string) => {
    setConfirmModal({
      message: 'Видалити запис і всю його часову історію?',
      onConfirm: async () => {
        setConfirmModal(null);
        try {
          await coefficientsApi.deleteMapEntry(coeff.id, entryId);
          await loadEntries();
        } catch (err) {
          setEntriesError(apiErr(err));
        }
      },
    });
  };

  const handleDeletePeriod = (entryId: string, periodId: string) => {
    setConfirmModal({
      message: 'Видалити цей часовий запис?',
      onConfirm: async () => {
        setConfirmModal(null);
        try {
          await coefficientsApi.deleteMapPeriod(coeff.id, entryId, periodId);
          await loadEntries();
        } catch (err) {
          setEntriesError(apiErr(err));
        }
      },
    });
  };

  const valueLabels = coeff.coeffType === 'LIST' ? [] : (coeff.mapValueLabels ?? []);
  const keyLabel = coeff.coeffType === 'LIST' ? 'Значення' : (coeff.mapKeyLabel || 'Ключ');
  const allColumns = [keyLabel, ...valueLabels];

  const displayedEntries = showCurrentOnly
    ? entries
        .filter((entry) => {
          if (entry.isDeleted && entry.deletedFrom && entry.deletedFrom <= currentDate) return false;
          return entry.periods.some((p) => isActiveAt(p.validFrom, p.validTo, currentDate));
        })
        .map((entry) => ({
          ...entry,
          periods: entry.periods.filter((p) => isActiveAt(p.validFrom, p.validTo, currentDate)),
        }))
    : entries;

  return (
    <div className="mt-2 space-y-4">
      {/* Paste area */}
      <div className="border border-gray-200 rounded-lg overflow-hidden">
        <button
          type="button"
          onClick={() => setPasteOpen((v) => !v)}
          className="w-full flex items-center justify-between px-3 py-2 bg-gray-50 hover:bg-gray-100 text-sm font-medium text-gray-700"
        >
          <span>{coeff.coeffType === 'LIST' ? 'Оновити список' : 'Завантаження з Excel'}</span>
          <span>{pasteOpen ? '▲' : '▼'}</span>
        </button>
        {pasteOpen && <div className="p-4">
        {coeff.coeffType !== 'LIST' && (
          <>
            <p className="text-xs text-gray-500 mb-3">
              Виділіть потрібні комірки в Excel (включно з рядком шапки) →{' '}
              <kbd className="px-1.5 py-0.5 bg-gray-100 border border-gray-300 rounded text-xs font-mono">Ctrl+C</kbd>{' '}
              → клікніть у поле нижче →{' '}
              <kbd className="px-1.5 py-0.5 bg-gray-100 border border-gray-300 rounded text-xs font-mono">Ctrl+V</kbd>
            </p>
            <div className="mb-3 overflow-x-auto">
              <p className="text-xs font-medium text-gray-500 mb-1.5">Очікувана структура (шапка таблиці в Excel):</p>
              <table className="text-xs border-collapse">
                <tbody>
                  <tr>
                    {allColumns.map((col, i) => (
                      <td key={i} className="px-3 py-1.5 border border-blue-200 bg-blue-50 text-blue-700 font-medium whitespace-nowrap">
                        {col}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    {allColumns.map((_, i) => (
                      <td key={i} className="px-3 py-1 border border-gray-200 text-gray-400 text-center italic text-xs">
                        ваші дані
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </>
        )}

        <textarea
          value={tsvData}
          onChange={(e) => { setTsvData(e.target.value); setDiff(null); }}
          rows={6}
          placeholder={
            coeff.coeffType === 'LIST'
              ? 'по одному значенню на рядок'
              : `${allColumns.join('\t')}\nзначення1\t${valueLabels.map(() => '1.00').join('\t')}`
          }
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500 resize-y"
        />

        <div className="flex items-center gap-3 mt-3 flex-wrap">
          <div className="flex items-center gap-2">
            <label className="text-sm text-gray-600 whitespace-nowrap">Чинно з:</label>
            <input
              type="text"
              value={appliedFrom}
              onChange={(e) => setAppliedFrom(e.target.value)}
              placeholder="2025-01"
              pattern="\d{4}-\d{2}"
              className="border border-gray-300 rounded px-2 py-1 text-sm w-28 focus:outline-none focus:ring-2 focus:ring-blue-400"
            />
          </div>
          {coeff.coeffType === 'LIST' && (
            <label className="flex items-center gap-1.5 text-sm text-gray-600 cursor-pointer">
              <input
                type="checkbox"
                checked={deactivateMissing}
                onChange={(e) => { setDeactivateMissing(e.target.checked); setDiff(null); }}
                className="rounded"
              />
              Деактивувати відсутні
            </label>
          )}
          <button
            onClick={handlePreview}
            disabled={previewLoading || !tsvData.trim()}
            className="text-sm px-3 py-1.5 bg-gray-600 hover:bg-gray-700 disabled:opacity-40 text-white rounded-lg"
          >
            {previewLoading ? 'Перевірка...' : 'Перевірити зміни'}
          </button>
          {diff && (diff.newCount > 0 || diff.changedCount > 0 || diff.deactivatedCount > 0) && (
            <button
              onClick={handleApply}
              disabled={applyLoading}
              className="text-sm px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg"
            >
              {applyLoading ? 'Збереження...' : `Зберегти (${diff.newCount + diff.changedCount + diff.deactivatedCount})`}
            </button>
          )}
          {diff && diff.newCount === 0 && diff.changedCount === 0 && diff.deactivatedCount === 0 && (
            <span className="text-sm text-gray-500 italic">Змін немає</span>
          )}
        </div>
        {pasteError && <p className="text-sm text-red-600 mt-2">{pasteError}</p>}

        {diff && (
          <div className="mt-3 space-y-2">
            <p className="text-sm font-medium text-gray-700">
              Результат:{' '}
              {[
                diff.newCount > 0 && `${diff.newCount} нових`,
                diff.changedCount > 0 && `${diff.changedCount} змінених`,
                diff.deactivatedCount > 0 && `${diff.deactivatedCount} деактивованих`,
              ].filter(Boolean).join(', ')}
            </p>
            {diff.newKeys.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-green-700 mb-1">Нові:</p>
                <div className="flex flex-wrap gap-1">
                  {diff.newKeys.map((k) => (
                    <span key={k} className="text-xs bg-green-100 text-green-800 px-2 py-0.5 rounded font-mono">{k}</span>
                  ))}
                </div>
              </div>
            )}
            {diff.changedEntries.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-yellow-700 mb-1">Змінені записи:</p>
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-yellow-50 text-gray-600">
                      <th className="text-left px-2 py-1 border border-yellow-200">Ключ</th>
                      <th className="text-left px-2 py-1 border border-yellow-200">Було</th>
                      <th className="text-left px-2 py-1 border border-yellow-200">Стане</th>
                    </tr>
                  </thead>
                  <tbody>
                    {diff.changedEntries.map((ce) => (
                      <tr key={ce.key} className="bg-yellow-50/50">
                        <td className="px-2 py-1 border border-yellow-200 font-mono">{ce.key}</td>
                        <td className="px-2 py-1 border border-yellow-200 font-mono">
                          {Object.entries(ce.oldValues).map(([k, v]) => `${k}:${v}`).join(', ')}
                        </td>
                        <td className="px-2 py-1 border border-yellow-200 font-mono">
                          {Object.entries(ce.newValues).map(([k, v]) => `${k}:${v}`).join(', ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
        </div>}
      </div>

      {confirmModal && (
        <ConfirmModal
          message={confirmModal.message}
          onConfirm={confirmModal.onConfirm}
          onCancel={() => setConfirmModal(null)}
          danger
        />
      )}

      {/* Single-entry edit form (MAP and LIST) */}
      {(coeff.coeffType === 'MAP' || coeff.coeffType === 'LIST') && (
        <SingleEntryForm coeff={coeff} valueLabels={valueLabels} onSaved={loadEntries} />
      )}

      {/* Entries table (collapsible) */}
      <div className="border border-gray-200 rounded-lg overflow-hidden">
        <button
          onClick={() => setEntriesOpen((v) => !v)}
          className="w-full flex items-center justify-between px-3 py-2 bg-gray-50 hover:bg-gray-100 text-sm font-medium text-gray-700"
        >
          <span>Поточні записи ({entries.length})</span>
          <span>{entriesOpen ? '▲' : '▼'}</span>
        </button>
        {entriesOpen && (
          <div className="p-2 overflow-x-auto">
            <div className="flex items-center gap-2 mb-2 px-1">
              <label className="flex items-center gap-1.5 text-xs text-gray-500 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showCurrentOnly}
                  onChange={(e) => setShowCurrentOnly(e.target.checked)}
                  className="rounded"
                />
                Лише актуальні на
                <input
                  type="text"
                  value={currentDate}
                  onChange={(e) => setCurrentDate(e.target.value)}
                  placeholder="2025-01"
                  className="border border-gray-300 rounded px-1.5 py-0.5 text-xs w-20 focus:outline-none focus:ring-1 focus:ring-blue-400"
                />
              </label>
            </div>
            {loadingEntries && <p className="text-sm text-gray-500 p-2">Завантаження...</p>}
            {entriesError && <p className="text-sm text-red-600 p-2">{entriesError}</p>}
            {!loadingEntries && displayedEntries.length === 0 && !entriesError && (
              <p className="text-sm text-gray-400 italic p-2">
                {showCurrentOnly ? `Немає активних записів на ${currentDate}` : 'Немає записів'}
              </p>
            )}
            {displayedEntries.length > 0 && (
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-gray-50 text-gray-600">
                    <th className="text-left px-2 py-1 border border-gray-200">
                      {coeff.coeffType === 'LIST' ? 'Значення' : (coeff.mapKeyLabel ?? 'Ключ')}
                    </th>
                    <th className="text-left px-2 py-1 border border-gray-200">Статус</th>
                    <th className="text-left px-2 py-1 border border-gray-200">Дійсно з</th>
                    <th className="text-left px-2 py-1 border border-gray-200">Дійсно по</th>
                    {coeff.coeffType === 'MAP' && valueLabels.length > 0
                      ? valueLabels.map((lbl) => (
                          <th key={lbl} className="text-left px-2 py-1 border border-gray-200">{lbl}</th>
                        ))
                      : coeff.coeffType === 'MAP' && (
                          <th className="text-left px-2 py-1 border border-gray-200">Значення</th>
                        )}
                    {coeff.coeffType === 'LIST' && (
                      <th className="text-center px-2 py-1 border border-gray-200">Наявність</th>
                    )}
                    <th className="text-left px-2 py-1 border border-gray-200">Дії</th>
                  </tr>
                </thead>
                <tbody>
                  {displayedEntries.map((entry) => {
                    if (entry.periods.length === 0) {
                      return (
                        <tr key={entry.id} className={`border-t-2 border-t-gray-300 ${entry.isDeleted ? 'opacity-50' : ''}`}>
                          <td className="px-2 py-1 border border-gray-200 font-mono">{entry.mapKey}</td>
                          <td className="px-2 py-1 border border-gray-200 text-gray-400">
                            {entry.isDeleted ? `деактивовано від ${entry.deletedFrom}` : 'активний'}
                          </td>
                          <td colSpan={coeff.coeffType === 'LIST' ? 3 : (valueLabels.length > 0 ? 2 + valueLabels.length : 3)} className="px-2 py-1 border border-gray-200 text-gray-400 italic">
                            немає часових записів
                          </td>
                          <td className="px-2 py-1 border border-gray-200">
                            <button
                              onClick={() => handleDeleteEntry(entry.id)}
                              className="text-xs text-red-500 hover:text-red-700 underline"
                            >
                              × видалити ключ
                            </button>
                          </td>
                        </tr>
                      );
                    }
                    return (
                      <Fragment key={entry.id}>
                      {entry.periods.map((period, pIdx) => {
                      const es = editState[period.id];
                      return (
                        <tr
                          key={`${entry.id}-${period.id}`}
                          className={`border-b border-gray-100 hover:bg-gray-50 ${entry.isDeleted ? 'opacity-60' : ''} ${pIdx === 0 ? 'border-t-2 border-t-gray-300' : 'border-t border-t-gray-100'}`}
                        >
                          {/* Key cell — spans all periods */}
                          {pIdx === 0 && (
                            <td className="px-2 py-1 border border-gray-200 font-mono align-top" rowSpan={entry.periods.length}>
                              {entry.mapKey}
                            </td>
                          )}
                          {/* Status + delete entry — spans all periods */}
                          {pIdx === 0 && (
                            <td className="px-2 py-1 border border-gray-200 align-top text-xs" rowSpan={entry.periods.length}>
                              <div className="flex flex-col gap-1">
                                {entry.isDeleted ? (
                                  <span className="text-red-500">деактивовано від {entry.deletedFrom}</span>
                                ) : (
                                  <span className="text-green-600">активний</span>
                                )}
                                <button
                                  onClick={() => handleDeleteEntry(entry.id)}
                                  className="text-red-400 hover:text-red-600 underline text-left"
                                >
                                  × видалити ключ
                                </button>
                              </div>
                            </td>
                          )}
                          {/* validFrom — inline edit for boundary */}
                          <td className="px-2 py-1 border border-gray-200 font-mono">
                            {es?.type === 'boundary' ? (
                              <input
                                type="text"
                                value={es.inputVal}
                                autoFocus
                                onChange={(e) =>
                                  setEditState((prev) => ({
                                    ...prev,
                                    [period.id]: { ...prev[period.id], inputVal: e.target.value } as MapPeriodEditState,
                                  }))
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') commitEditBoundary(entry.id, period.id);
                                  if (e.key === 'Escape') cancelEdit(period.id);
                                }}
                                onBlur={() => commitEditBoundary(entry.id, period.id)}
                                placeholder="YYYY-MM"
                                className="border border-gray-300 rounded px-1 py-0.5 w-24 text-xs focus:outline-none focus:ring-1 focus:ring-blue-400"
                              />
                            ) : (
                              displayFrom(period.validFrom)
                            )}
                          </td>
                          {/* validTo */}
                          <td className="px-2 py-1 border border-gray-200 font-mono text-gray-500">
                            {period.validTo ?? '—'}
                          </td>
                          {/* Value columns */}
                          {coeff.coeffType === 'MAP' &&
                            (valueLabels.length > 0
                              ? valueLabels.map((lbl) => (
                                  <td key={lbl} className="px-2 py-1 border border-gray-200 font-mono">
                                    {es?.type === 'values' ? (
                                      <input
                                        type="number"
                                        step="any"
                                        value={es.inputVals[lbl] ?? ''}
                                        onChange={(e) =>
                                          setEditState((prev) => {
                                            const cur = prev[period.id] as Extract<MapPeriodEditState, { type: 'values' }>;
                                            return {
                                              ...prev,
                                              [period.id]: { ...cur, inputVals: { ...cur.inputVals, [lbl]: e.target.value } },
                                            };
                                          })
                                        }
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter') commitEditValues(entry.id, period.id);
                                          if (e.key === 'Escape') cancelEdit(period.id);
                                        }}
                                        className="border border-gray-300 rounded px-1 py-0.5 w-20 text-xs focus:outline-none focus:ring-1 focus:ring-blue-400"
                                      />
                                    ) : (
                                      period.values[lbl] ?? '—'
                                    )}
                                  </td>
                                ))
                              : (
                                <td className="px-2 py-1 border border-gray-200 font-mono">
                                  {Object.entries(period.values).map(([k, v]) => `${k}:${v}`).join(', ')}
                                </td>
                              ))}
                          {/* LIST: Наявність column */}
                          {coeff.coeffType === 'LIST' && (
                            <td className="px-2 py-1 border border-gray-200 text-center text-sm">
                              {(period.values['_active'] ?? 1) > 0 ? '✓' : '✗'}
                            </td>
                          )}
                          {/* Period actions */}
                          <td className="px-2 py-1 border border-gray-200">
                            {es ? (
                              <span className="flex items-center gap-1 flex-wrap">
                                <button
                                  onClick={() =>
                                    es.type === 'boundary'
                                      ? commitEditBoundary(entry.id, period.id)
                                      : commitEditValues(entry.id, period.id)
                                  }
                                  disabled={es.loading}
                                  className="text-green-600 hover:text-green-800 disabled:opacity-50"
                                >
                                  {es.loading ? '...' : '✓'}
                                </button>
                                <button
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={() => cancelEdit(period.id)}
                                  className="text-gray-400 hover:text-gray-600"
                                >
                                  ✕
                                </button>
                                {es.error && <span className="text-red-600 text-xs">{es.error}</span>}
                              </span>
                            ) : (
                              <div className="flex gap-1 flex-wrap">
                                {pIdx > 0 && (
                                  <button
                                    onClick={() => startEditBoundary(period)}
                                    className="text-blue-600 hover:text-blue-800 underline"
                                  >
                                    ред. межу
                                  </button>
                                )}
                                {coeff.coeffType === 'MAP' && valueLabels.length > 0 && (
                                  <button
                                    onClick={() => startEditValues(period)}
                                    className="text-blue-600 hover:text-blue-800 underline"
                                  >
                                    ред. знач.
                                  </button>
                                )}
                                <button
                                  onClick={() => handleDeletePeriod(entry.id, period.id)}
                                  className="text-red-400 hover:text-red-600 underline"
                                >
                                  × видалити часовий проміжок
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                      })}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── "Ще" Dropdown per coefficient ───────────────────────────────────────────

type MoreAction = 'rename' | 'share' | 'deactivate' | null;

interface MoreDropdownProps {
  coeff: CoefficientDefinitionDto;
  packages: PackageDto[];
  onUpdated: (updated: CoefficientDefinitionDto) => void;
  onDeleted: () => void;
  onRestored: () => void;
}

function MoreDropdown({ coeff, packages, onUpdated, onDeleted, onRestored }: MoreDropdownProps) {
  const [open, setOpen] = useState(false);
  const [action, setAction] = useState<MoreAction>(null);

  // Rename state
  const [newDisplayName, setNewDisplayName] = useState(coeff.displayName);
  const [renameLoading, setRenameLoading] = useState(false);
  const [renameError, setRenameError] = useState('');

  // Share state
  const [targetPackage, setTargetPackage] = useState('');
  const [shareLoading, setShareLoading] = useState(false);
  const [shareError, setShareError] = useState('');

  // Deactivate state
  const [deletedFrom, setDeletedFrom] = useState('');
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  // Activate (restore) state
  const [restoreLoading, setRestoreLoading] = useState(false);
  const [restoreError, setRestoreError] = useState('');

  // Hard delete confirm
  const [showHardDeleteConfirm, setShowHardDeleteConfirm] = useState(false);

  const close = () => {
    setOpen(false);
    setAction(null);
    setRenameError('');
    setShareError('');
    setDeleteError('');
    setRestoreError('');
    setShowHardDeleteConfirm(false);
  };

  const handleRename = async (e: FormEvent) => {
    e.preventDefault();
    setRenameLoading(true);
    setRenameError('');
    try {
      const updated = await coefficientsApi.updateMeta(coeff.id, {
        displayName: newDisplayName,
        mapKeyLabel: coeff.mapKeyLabel ?? undefined,
        mapValueLabels: coeff.mapValueLabels ?? undefined,
      });
      onUpdated(updated);
      close();
    } catch (err) {
      setRenameError(apiErr(err));
    } finally {
      setRenameLoading(false);
    }
  };

  const handleShare = async (e: FormEvent) => {
    e.preventDefault();
    setShareLoading(true);
    setShareError('');
    try {
      await coefficientsApi.shareToPackage(coeff.id, targetPackage);
      setTargetPackage('');
      close();
    } catch (err) {
      setShareError(apiErr(err));
    } finally {
      setShareLoading(false);
    }
  };

  const handleDeactivate = async (e: FormEvent) => {
    e.preventDefault();
    setDeleteLoading(true);
    setDeleteError('');
    try {
      await coefficientsApi.deactivate(coeff.id, deletedFrom);
      onDeleted();
      close();
    } catch (err) {
      setDeleteError(apiErr(err));
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleActivate = async () => {
    setRestoreLoading(true);
    setRestoreError('');
    try {
      await coefficientsApi.activate(coeff.id);
      onRestored();
      close();
    } catch (err) {
      setRestoreError(apiErr(err));
    } finally {
      setRestoreLoading(false);
    }
  };

  const doHardDelete = async () => {
    try {
      await coefficientsApi.hardDelete(coeff.id);
      onDeleted();
      close();
    } catch (err) {
      setRestoreError(apiErr(err));
    }
  };

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="text-xs text-gray-500 hover:text-gray-700 border border-gray-300 rounded px-2 py-1 hover:bg-gray-50"
      >
        Ще ▾
      </button>
      {open && (
        <div className="absolute right-0 mt-1 w-40 bg-white border border-gray-200 rounded-lg shadow-lg z-20">
          {action === null && !showHardDeleteConfirm && (
            <ul className="py-1 text-sm">
              <li>
                <button
                  onClick={() => { setAction('rename'); setNewDisplayName(coeff.displayName); }}
                  className="w-full text-left px-3 py-1.5 hover:bg-gray-50"
                >
                  Перейменувати
                </button>
              </li>
              <li>
                <button
                  onClick={() => setAction('share')}
                  className="w-full text-left px-3 py-1.5 hover:bg-gray-50"
                >
                  Поділитися
                </button>
              </li>
              {!coeff.isDeleted && (
                <li>
                  <button
                    onClick={() => setAction('deactivate')}
                    className="w-full text-left px-3 py-1.5 hover:bg-gray-50 text-orange-600"
                  >
                    Деактивувати
                  </button>
                </li>
              )}
              {coeff.isDeleted && (
                <li>
                  <button
                    onClick={handleActivate}
                    disabled={restoreLoading}
                    className="w-full text-left px-3 py-1.5 hover:bg-gray-50 text-green-600 disabled:opacity-50"
                  >
                    {restoreLoading ? '...' : 'Активувати'}
                  </button>
                  {restoreError && <p className="text-xs text-red-600 px-3 pb-1">{restoreError}</p>}
                </li>
              )}
              <li className="border-t border-gray-100 mt-1 pt-1">
                <button
                  onClick={() => setShowHardDeleteConfirm(true)}
                  className="w-full text-left px-3 py-1.5 hover:bg-gray-50 text-red-600"
                >
                  Видалити
                </button>
              </li>
            </ul>
          )}

          {showHardDeleteConfirm && (
            <div className="p-3 space-y-2">
              <p className="text-xs text-gray-700">Видалити коефіцієнт і всі його дані назавжди?</p>
              <div className="flex gap-1 justify-end">
                <button
                  type="button"
                  onClick={() => setShowHardDeleteConfirm(false)}
                  className="text-xs text-gray-500 hover:text-gray-700"
                >
                  Скасувати
                </button>
                <button
                  onClick={doHardDelete}
                  className="text-xs bg-red-600 hover:bg-red-700 text-white px-2 py-1 rounded"
                >
                  Видалити
                </button>
              </div>
            </div>
          )}

          {action === 'rename' && (
            <form onSubmit={handleRename} className="p-3 space-y-2">
              <p className="text-xs font-semibold text-gray-700">Перейменувати</p>
              <input
                type="text"
                value={newDisplayName}
                onChange={(e) => setNewDisplayName(e.target.value)}
                required
                className="w-full border border-gray-300 rounded px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-blue-400"
              />
              {renameError && <p className="text-xs text-red-600">{renameError}</p>}
              <div className="flex gap-1 justify-end">
                <button type="button" onClick={close} className="text-xs text-gray-500 hover:text-gray-700">
                  Скасувати
                </button>
                <button
                  type="submit"
                  disabled={renameLoading}
                  className="text-xs bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-2 py-1 rounded"
                >
                  {renameLoading ? '...' : 'Зберегти'}
                </button>
              </div>
            </form>
          )}

          {action === 'share' && (
            <form onSubmit={handleShare} className="p-3 space-y-2">
              <p className="text-xs font-semibold text-gray-700">Поділитися з пакетом</p>
              <select
                value={targetPackage}
                onChange={(e) => setTargetPackage(e.target.value)}
                required
                className="w-full border border-gray-300 rounded px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-blue-400"
              >
                <option value="">— оберіть пакет —</option>
                {packages.filter(p => p.code !== coeff.packageCode).map(p => (
                  <option key={p.id} value={p.code}>{PACKAGE_DISPLAY(p)}</option>
                ))}
              </select>
              {shareError && <p className="text-xs text-red-600">{shareError}</p>}
              <div className="flex gap-1 justify-end">
                <button type="button" onClick={close} className="text-xs text-gray-500 hover:text-gray-700">
                  Скасувати
                </button>
                <button
                  type="submit"
                  disabled={shareLoading}
                  className="text-xs bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-2 py-1 rounded"
                >
                  {shareLoading ? '...' : 'Поділитися'}
                </button>
              </div>
            </form>
          )}

          {action === 'deactivate' && (
            <form onSubmit={handleDeactivate} className="p-3 space-y-2">
              <p className="text-xs font-semibold text-orange-700">Деактивувати від</p>
              <input
                type="month"
                value={deletedFrom}
                onChange={(e) => setDeletedFrom(e.target.value)}
                required
                className="w-full border border-gray-300 rounded px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-orange-400"
              />
              {deleteError && <p className="text-xs text-red-600">{deleteError}</p>}
              <div className="flex gap-1 justify-end">
                <button type="button" onClick={close} className="text-xs text-gray-500 hover:text-gray-700">
                  Скасувати
                </button>
                <button
                  type="submit"
                  disabled={deleteLoading}
                  className="text-xs bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white px-2 py-1 rounded"
                >
                  {deleteLoading ? '...' : 'Деактивувати'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Coefficient Detail Panel ─────────────────────────────────────────────────

interface DetailPanelProps {
  coeff: CoefficientDefinitionDto;
  packages: PackageDto[];
  onUpdated: (updated: CoefficientDefinitionDto) => void;
  onDeleted: () => void;
  onRestored: () => void;
}

function DetailPanel({ coeff, packages, onUpdated, onDeleted, onRestored }: DetailPanelProps) {
  return (
    <div className="h-full overflow-y-auto p-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-2 mb-1">
        <div>
          <h2 className="text-base font-semibold text-gray-800 leading-tight">
            {coeff.displayName}
            {typeBadge(coeff.coeffType)}
          </h2>
          {coeff.isDeleted && (
            <p className="text-xs text-red-500 mt-0.5">деактивовано від {coeff.deletedFrom}</p>
          )}
          {coeff.sharedWithPackages.length > 0 && (
            <p className="text-xs text-gray-400 mt-0.5">
              спільний з: {coeff.sharedWithPackages.join(', ')}
            </p>
          )}
        </div>
        <MoreDropdown
          coeff={coeff}
          packages={packages}
          onUpdated={onUpdated}
          onDeleted={onDeleted}
          onRestored={onRestored}
        />
      </div>

      <hr className="border-gray-200 my-3" />

      {coeff.coeffType === 'SCALAR' && <ScalarPanel coeff={coeff} />}
      {coeff.coeffType === 'TEXT' && <TextPanel coeff={coeff} />}
      {(coeff.coeffType === 'MAP' || coeff.coeffType === 'LIST') && <MapPanel coeff={coeff} />}
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function CoefficientsPage() {
  const [packages, setPackages] = useState<PackageDto[]>([]);
  const [packageCode, setPackageCode] = useState(() => localStorage.getItem('coef_package') ?? '');
  const [coefficients, setCoefficients] = useState<CoefficientDefinitionDto[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState('');
  const [selected, setSelected] = useState<CoefficientDefinitionDto | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(() => localStorage.getItem('coef_sidebar') !== 'closed');
  const toggleSidebar = () => {
    const next = !sidebarOpen;
    setSidebarOpen(next);
    localStorage.setItem('coef_sidebar', next ? 'open' : 'closed');
  };

  // "+" add / "×" delete package inline state
  const [addingPackage, setAddingPackage] = useState(false);
  const [showDeletePackageConfirm, setShowDeletePackageConfirm] = useState(false);
  const [newPackageCode, setNewPackageCode] = useState('');
  const [addPackageError, setAddPackageError] = useState('');
  const addPackageInputRef = useRef<HTMLInputElement>(null);

  const loadPackages = async () => {
    try {
      const { data } = await getPackages();
      setPackages(data);
      if (data.length > 0) {
        setPackageCode(prev => {
          const saved = prev || localStorage.getItem('coef_package') || '';
          const valid = data.find(p => p.code === saved);
          const code = valid ? saved : data[0].code;
          localStorage.setItem('coef_package', code);
          return code;
        });
      }
    } catch {
      // packages load is best-effort; fallback to empty
    }
  };

  useEffect(() => {
    loadPackages();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadList = async (pkg: string) => {
    if (!pkg) return;
    setLoadingList(true);
    setListError('');
    setSelected(null);
    try {
      const data = await coefficientsApi.getByPackage(pkg);
      setCoefficients(data);
    } catch (err) {
      setListError(apiErr(err));
      setCoefficients([]);
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    loadList(packageCode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [packageCode]);

  const handleCreated = (def: CoefficientDefinitionDto) => {
    setCoefficients((prev) => [...prev, def]);
    setSelected(def);
    setShowCreateModal(false);
  };

  const handleUpdated = (updated: CoefficientDefinitionDto) => {
    setCoefficients((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    setSelected(updated);
  };

  const handleDeleted = () => {
    loadList(packageCode);
    setSelected(null);
  };

  const handleRestored = () => {
    loadList(packageCode);
    setSelected(null);
  };

  const handleAddPackage = async () => {
    const code = newPackageCode.trim();
    if (!code) return;
    setAddPackageError('');
    try {
      const { data } = await createPackage(code);
      setPackages((prev) => [...prev, data]);
      setPackageCode(data.code);
      setAddingPackage(false);
      setNewPackageCode('');
    } catch (err) {
      setAddPackageError(apiErr(err));
    }
  };

  useEffect(() => {
    if (addingPackage) {
      addPackageInputRef.current?.focus();
    }
  }, [addingPackage]);

  const doDeletePackage = async () => {
    const pkg = packages.find((p) => p.code === packageCode);
    if (!pkg) return;
    setShowDeletePackageConfirm(false);
    try {
      await deletePackage(pkg.id);
      const remaining = packages.filter((p) => p.id !== pkg.id);
      setPackages(remaining);
      setPackageCode(remaining[0]?.code ?? '');
    } catch (err) {
      // show error inline — reuse listError since it's visible
      setListError(apiErr(err));
    }
  };

  return (
    <div className="h-screen flex flex-col bg-gray-100">
      <NavBar />
      {/* Top bar */}
      <div className="bg-white border-b border-gray-200 px-5 py-4 flex items-center gap-4 shrink-0">
        <h1 className="text-lg font-semibold text-gray-800 flex-1">Довідники коефіцієнтів</h1>
        <div className="flex items-center gap-2">
          <label className="text-sm text-gray-600 font-medium">Пакет:</label>
          <select
            value={packageCode}
            onChange={(e) => { setPackageCode(e.target.value); localStorage.setItem('coef_package', e.target.value); }}
            className="border border-gray-300 rounded-lg px-3 h-7 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {packages.map((p) => (
              <option key={p.id} value={p.code}>{PACKAGE_DISPLAY(p)}</option>
            ))}
          </select>
          {addingPackage ? (
            <span className="flex items-center gap-1">
              <input
                ref={addPackageInputRef}
                type="text"
                value={newPackageCode}
                onChange={(e) => { setNewPackageCode(e.target.value); setAddPackageError(''); }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddPackage();
                  if (e.key === 'Escape') { setAddingPackage(false); setNewPackageCode(''); setAddPackageError(''); }
                }}
                placeholder="Назва пакету"
                className="border border-gray-300 rounded px-2 h-7 text-sm w-32 focus:outline-none focus:ring-2 focus:ring-blue-400"
              />
              <button onClick={handleAddPackage} className="text-sm text-green-600 hover:text-green-800 font-medium">✓</button>
              <button
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => { setAddingPackage(false); setNewPackageCode(''); setAddPackageError(''); }}
                className="text-sm text-gray-400 hover:text-gray-600"
              >✕</button>
              {addPackageError && <span className="text-xs text-red-600">{addPackageError}</span>}
            </span>
          ) : (
            <>
              <button onClick={() => setAddingPackage(true)} title="Додати пакет" className="text-sm w-7 h-7 flex items-center justify-center border border-gray-300 rounded hover:bg-gray-50 text-gray-600 hover:text-gray-800">+</button>
              {packages.length > 1 && (
                <button onClick={() => setShowDeletePackageConfirm(true)} title="Видалити поточний пакет" className="text-sm w-7 h-7 flex items-center justify-center border border-red-200 rounded hover:bg-red-50 text-red-400 hover:text-red-600">×</button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Main layout */}
      <div className="flex flex-1 min-h-0">
        {/* Sidebar (collapsible) */}
        {sidebarOpen ? (
          <aside className="w-56 shrink-0 bg-white border-r border-gray-200 flex flex-col">
            <div className="flex items-center justify-between px-3 py-2 border-b border-gray-100 shrink-0">
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Коефіцієнти</span>
              <button onClick={toggleSidebar} className="text-gray-400 hover:text-gray-600 text-sm px-1" title="Згорнути">‹</button>
            </div>
            <div className="px-3 pt-3 pb-2 shrink-0">
              <button
                onClick={() => setShowCreateModal(true)}
                className="w-full text-sm bg-blue-600 hover:bg-blue-700 text-white font-medium py-1.5 rounded-lg transition-colors"
              >
                + Новий коефіцієнт
              </button>
            </div>
            <hr className="border-gray-200" />
            <div className="flex-1 overflow-y-auto">
              {loadingList && <p className="text-sm text-gray-500 p-3">Завантаження...</p>}
              {listError && <p className="text-sm text-red-600 p-3">{listError}</p>}
              {!loadingList && coefficients.length === 0 && !listError && (
                <p className="text-sm text-gray-400 italic p-3">Немає коефіцієнтів</p>
              )}
              <ul>
                {coefficients.map((c) => (
                  <li key={c.id}>
                    <button
                      onClick={() => setSelected(c)}
                      className={`w-full text-left px-3 py-2 text-sm border-b border-gray-100 hover:bg-blue-50 transition-colors ${
                        selected?.id === c.id ? 'bg-blue-100 border-l-2 border-l-blue-500' : ''
                      } ${c.isDeleted ? 'opacity-60' : ''}`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className={`truncate font-medium ${c.isDeleted ? 'text-gray-400 line-through' : 'text-gray-800'}`}>
                          {c.displayName}
                        </span>
                        {typeBadge(c.coeffType)}
                      </div>
                      <div className="text-xs text-gray-400 font-mono mt-0.5 truncate">{c.internalKey}</div>
                      {c.isDeleted && (
                        <div className="text-xs text-red-400 mt-0.5">(деактивовано від {c.deletedFrom})</div>
                      )}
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

        {/* Right panel */}
        <div className="flex-1 overflow-hidden bg-white">
          {selected ? (
            <DetailPanel
              key={selected.id}
              coeff={selected}
              packages={packages}
              onUpdated={handleUpdated}
              onDeleted={handleDeleted}
              onRestored={handleRestored}
            />
          ) : (
            <div className="h-full flex items-center justify-center text-gray-400 text-sm">
              Оберіть коефіцієнт зі списку
            </div>
          )}
        </div>
      </div>

      {/* Create modal */}
      {showCreateModal && (
        <CreateModal
          packageCode={packageCode}
          onClose={() => setShowCreateModal(false)}
          onCreated={handleCreated}
        />
      )}

      {showDeletePackageConfirm && (
        <ConfirmModal
          message={`Видалити пакет ${packageCode}?`}
          onConfirm={doDeletePackage}
          onCancel={() => setShowDeletePackageConfirm(false)}
          danger
        />
      )}
    </div>
  );
}
