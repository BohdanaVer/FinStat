import { useEffect, useState } from 'react';
import {
  triageExcel,
  getDictionary,
  createDictionaryVariable,
  saveMapping,
  type TriageResponse,
  type DictionaryVariableDto,
  type FuzzyMatch,
  PERERAKHUNOK_CODE,
} from '../../api/import';

interface Props {
  file: File;
  headerRowIndex: number;
  tableTypeId: number;
  tableTypeCode: string;
  onDone: () => void;
}

const ADJUSTMENT_REQUIRED_KEY = 'amount';

export default function ImportMappingStep({ file, headerRowIndex, tableTypeId, tableTypeCode, onDone }: Props) {
  const [triage, setTriage] = useState<TriageResponse | null>(null);
  const [dictionary, setDictionary] = useState<DictionaryVariableDto[]>([]);
  const [mappings, setMappings] = useState<Record<string, string>>({});
  const [confirmedFuzzy, setConfirmedFuzzy] = useState<Set<string>>(new Set());
  const [newVarForms, setNewVarForms] = useState<Record<string, { shortName: string; dataType: string }>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exactOpen, setExactOpen] = useState(false);

  const isPererakhunok = tableTypeCode === PERERAKHUNOK_CODE;

  useEffect(() => {
    Promise.all([
      triageExcel(file, tableTypeId, headerRowIndex),
      getDictionary(),
    ]).then(([triageRes, dictRes]) => {
      setTriage(triageRes.data);
      setDictionary(dictRes.data);

      const initial: Record<string, string> = {};
      triageRes.data.exactMatches.forEach((m) => { initial[m.rawHeader] = m.systemKey; });
      triageRes.data.fuzzyMatches.forEach((m) => { initial[m.rawHeader] = m.suggestedSystemKey; });
      setMappings(initial);
    }).catch(() => setError('Помилка при завантаженні тріажу'))
      .finally(() => setLoading(false));
  }, [file, headerRowIndex, tableTypeId]);

  const setMapping = (rawHeader: string, systemKey: string) =>
    setMappings((prev) => ({ ...prev, [rawHeader]: systemKey }));

  const hasDuplicates = () => {
    const vals = Object.values(mappings).filter((v) => v && v !== 'IGNORE');
    return vals.length !== new Set(vals).size;
  };

  const missingAmountKey = isPererakhunok &&
    !Object.values(mappings).includes(ADJUSTMENT_REQUIRED_KEY);

  const allUnmappedHandled = triage
    ? triage.unmapped.every((h) => !!mappings[h])
    : false;

  const canSave = allUnmappedHandled && !hasDuplicates() && !missingAmountKey;

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      await saveMapping(file, { tableTypeId, headerRowIndex, mappings });
      onDone();
    } catch {
      setError('Помилка при збереженні мапінгу');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateVar = async (rawHeader: string) => {
    const form = newVarForms[rawHeader];
    if (!form?.shortName) return;
    try {
      const { data } = await createDictionaryVariable(form.shortName, form.dataType || 'STRING');
      setDictionary((prev) => [...prev, data]);
      setMapping(rawHeader, data.systemKey);
      setNewVarForms((prev) => { const c = { ...prev }; delete c[rawHeader]; return c; });
    } catch {
      setError('Помилка при створенні показника');
    }
  };

  if (loading) return <p className="text-sm text-gray-400">Завантаження...</p>;
  if (!triage) return null;

  return (
    <div className="flex flex-col gap-6">
      {error && <p className="text-sm text-red-500">{error}</p>}

      {/* Validation banner for Перерахунок */}
      {isPererakhunok && missingAmountKey && (
        <div className="border border-amber-300 bg-amber-50 rounded-xl px-4 py-3 text-sm text-amber-800">
          Для типу <strong>Перерахунок</strong> необхідно призначити колонку з сумою на ключ{' '}
          <code className="bg-amber-100 px-1 rounded">amount</code>. Зробіть це в червоній або жовтій секції.
        </div>
      )}

      {/* GREEN — Exact */}
      {triage.exactMatches.length > 0 && (
        <section className="border border-green-200 rounded-xl overflow-hidden">
          <button
            onClick={() => setExactOpen(!exactOpen)}
            className="w-full flex items-center gap-2 px-4 py-3 bg-green-50 text-green-800 text-sm font-medium hover:bg-green-100"
          >
            <span className="w-2 h-2 rounded-full bg-green-500" />
            Автоматично розпізнано ({triage.exactMatches.length})
            <span className="ml-auto text-green-400">{exactOpen ? '▲' : '▼'}</span>
          </button>
          {exactOpen && (
            <div className="divide-y divide-green-100">
              {triage.exactMatches.map((m) => (
                <div key={m.rawHeader} className="flex items-center gap-3 px-4 py-2 bg-white text-sm">
                  <span className="text-gray-600 flex-1">{m.rawHeader}</span>
                  <span className="text-green-700 font-medium">{m.shortName}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* YELLOW — Fuzzy */}
      {triage.fuzzyMatches.length > 0 && (
        <section className="border border-yellow-200 rounded-xl overflow-hidden">
          <div className="flex items-center gap-2 px-4 py-3 bg-yellow-50 text-yellow-800 text-sm font-medium">
            <span className="w-2 h-2 rounded-full bg-yellow-400" />
            Схожі (потребують підтвердження) ({triage.fuzzyMatches.length})
          </div>
          <div className="divide-y divide-yellow-100">
            {triage.fuzzyMatches.map((m: FuzzyMatch) => (
              <div key={m.rawHeader} className="px-4 py-3 bg-white flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-700">{m.rawHeader}</span>
                  <span className="text-xs text-gray-400">{m.similarity}% схожість</span>
                </div>
                {confirmedFuzzy.has(m.rawHeader) ? (
                  <div className="flex items-center gap-2 text-sm text-green-700">
                    <span className="w-2 h-2 rounded-full bg-green-400" />
                    {dictionary.find(d => d.systemKey === mappings[m.rawHeader])?.shortName ?? mappings[m.rawHeader]}
                    <button
                      onClick={() => setConfirmedFuzzy((prev) => { const s = new Set(prev); s.delete(m.rawHeader); return s; })}
                      className="ml-auto text-xs text-gray-400 hover:text-gray-600"
                    >
                      Змінити
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-yellow-700 font-medium flex-1">→ {m.suggestedShortName}</span>
                    <button
                      onClick={() => { setMapping(m.rawHeader, m.suggestedSystemKey); setConfirmedFuzzy((prev) => new Set(prev).add(m.rawHeader)); }}
                      className="text-xs px-3 py-1 bg-green-100 text-green-700 rounded hover:bg-green-200"
                    >
                      Підтвердити
                    </button>
                    <select
                      value={mappings[m.rawHeader] || ''}
                      onChange={(e) => { setMapping(m.rawHeader, e.target.value); setConfirmedFuzzy((prev) => new Set(prev).add(m.rawHeader)); }}
                      className="text-xs border border-gray-200 rounded px-2 py-1"
                    >
                      <option value="">Змінити...</option>
                      {dictionary.map((v) => (
                        <option key={v.systemKey} value={v.systemKey}>{v.shortName}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* RED — Unmapped */}
      {triage.unmapped.length > 0 && (
        <section className="border border-red-200 rounded-xl overflow-hidden">
          <div className="flex items-center gap-2 px-4 py-3 bg-red-50 text-red-800 text-sm font-medium">
            <span className="w-2 h-2 rounded-full bg-red-500" />
            Не розпізнано ({triage.unmapped.length})
          </div>
          <div className="divide-y divide-red-100">
            {triage.unmapped.map((rawHeader) => (
              <div key={rawHeader} className="px-4 py-3 bg-white flex flex-col gap-2">
                <span className="text-sm text-gray-700 font-medium">{rawHeader}</span>

                {newVarForms[rawHeader] ? (
                  <div className="flex items-center gap-2">
                    <input
                      placeholder="Назва показника"
                      value={newVarForms[rawHeader].shortName}
                      onChange={(e) => setNewVarForms((prev) => ({ ...prev, [rawHeader]: { ...prev[rawHeader], shortName: e.target.value } }))}
                      className="text-xs border border-gray-300 rounded px-2 py-1 flex-1"
                    />
                    <select
                      value={newVarForms[rawHeader].dataType}
                      onChange={(e) => setNewVarForms((prev) => ({ ...prev, [rawHeader]: { ...prev[rawHeader], dataType: e.target.value } }))}
                      className="text-xs border border-gray-200 rounded px-2 py-1"
                    >
                      <option value="STRING">STRING</option>
                      <option value="NUMBER">NUMBER</option>
                      <option value="BOOLEAN">BOOLEAN</option>
                    </select>
                    <button onClick={() => handleCreateVar(rawHeader)} className="text-xs px-3 py-1 bg-blue-600 text-white rounded hover:bg-blue-700">
                      Зберегти
                    </button>
                    <button onClick={() => setNewVarForms((prev) => { const c = { ...prev }; delete c[rawHeader]; return c; })} className="text-xs text-gray-400 hover:text-gray-600">
                      Скасувати
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 flex-wrap">
                    <select
                      value={mappings[rawHeader] || ''}
                      onChange={(e) => setMapping(rawHeader, e.target.value)}
                      className="text-xs border border-gray-300 rounded px-2 py-1 flex-1 min-w-40"
                    >
                      <option value="">Обрати показник...</option>
                      {dictionary.map((v) => (
                        <option key={v.systemKey} value={v.systemKey}>{v.shortName}</option>
                      ))}
                    </select>
                    <button
                      onClick={() => setNewVarForms((prev) => ({ ...prev, [rawHeader]: { shortName: '', dataType: 'STRING' } }))}
                      className="text-xs px-3 py-1 bg-gray-100 text-gray-700 rounded hover:bg-gray-200"
                    >
                      + Новий показник
                    </button>
                    <button
                      onClick={() => setMapping(rawHeader, 'IGNORE')}
                      className="text-xs px-3 py-1 text-gray-400 hover:text-red-500"
                    >
                      Ігнорувати
                    </button>
                  </div>
                )}

                {mappings[rawHeader] === 'IGNORE' && (
                  <span className="text-xs text-gray-400 italic">Буде проігноровано</span>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {hasDuplicates() && (
        <p className="text-xs text-red-500">Один показник не може бути призначений двом різним колонкам.</p>
      )}

      <button
        onClick={handleSave}
        disabled={!canSave || saving}
        className="self-end px-6 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
      >
        {saving ? 'Збереження...' : 'Зберегти і завантажити'}
      </button>
    </div>
  );
}
