import { useEffect, useState } from 'react';
import {
  triageExcel,
  getDictionary,
  createDictionaryVariable,
  saveMapping,
  type TriageResponse,
  type DictionaryVariableDto,
  type FuzzyMatch,
  REQUIRED_FIELDS_BY_TYPE,
} from '../../api/import';

interface Props {
  file: File;
  headerRowIndex: number;
  tableTypeId: number;
  tableTypeCode: string;
  onDone: () => void;
  onCancel: () => void;
}

const CORE_FIELD_LABELS: Record<string, string> = {
  id_emz: 'ID ЕМЗ',
  id_emz_ref: 'ID ЕМЗ (посилання)',
  report_year: 'Рік звіту',
  report_month: 'Місяць звіту',
  package_code: 'Пакет медичної допомоги',
  service_code: 'Код послуги',
  treatment_duration: 'Тривалість лікування (днів)',
  interventions_codes: 'Коди втручань',
  main_diagnosis: 'Основний діагноз',
  stat_inclusion: 'Включено до статистики',
  report_inclusion: 'Включено до звіту',
  doctor_name: 'Лікар',
  start_date: 'Дата початку лікування',
  end_date: 'Дата завершення лікування',
  report_payable_amount: 'Сума до сплати (НСЗУ)',
  eso_date: 'Внесено до ЕСОЗ',
  amount: 'Сума перерахунку',
  reason: 'Причина перерахунку',
};

export default function ImportMappingStep({ file, headerRowIndex, tableTypeId, tableTypeCode, onDone, onCancel }: Props) {
  const [triage, setTriage] = useState<TriageResponse | null>(null);
  const [dictionary, setDictionary] = useState<DictionaryVariableDto[]>([]);
  const [excelHeaders, setExcelHeaders] = useState<string[]>([]);

  const [coreFieldMappings, setCoreFieldMappings] = useState<Record<string, string>>({});
  const [mappings, setMappings] = useState<Record<string, string>>({});
  const [confirmedFuzzy, setConfirmedFuzzy] = useState<Set<string>>(new Set());
  const [editingExact, setEditingExact] = useState<Set<string>>(new Set());
  const [newVarForms, setNewVarForms] = useState<Record<string, { shortName: string; dataType: string }>>({});

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exactOpen, setExactOpen] = useState(false);

  const requiredKeys: string[] = REQUIRED_FIELDS_BY_TYPE[tableTypeCode] ?? [];

  useEffect(() => {
    Promise.all([
      triageExcel(file, tableTypeId, headerRowIndex),
      getDictionary(),
    ]).then(([triageRes, dictRes]) => {
      setTriage(triageRes.data);
      setDictionary(dictRes.data);

      const headers = [
        ...triageRes.data.exactMatches.map((m) => m.rawHeader),
        ...triageRes.data.fuzzyMatches.map((m) => m.rawHeader),
        ...triageRes.data.unmapped,
      ];
      setExcelHeaders(headers);

      const initial: Record<string, string> = {};
      const coreInitial: Record<string, string> = {};

      triageRes.data.exactMatches.forEach((m) => {
        if (requiredKeys.includes(m.systemKey)) {
          coreInitial[m.systemKey] = m.rawHeader;
        } else {
          initial[m.rawHeader] = m.systemKey;
        }
      });
      triageRes.data.fuzzyMatches.forEach((m) => { initial[m.rawHeader] = m.suggestedSystemKey; });

      setCoreFieldMappings(coreInitial);
      setMappings(initial);
    }).catch(() => setError('Помилка при завантаженні тріажу'))
      .finally(() => setLoading(false));
  }, [file, headerRowIndex, tableTypeId]);

  const coreAssignedHeaders = new Set(Object.values(coreFieldMappings));

  const triageExactFiltered = triage?.exactMatches.filter(
    (m) => !requiredKeys.includes(m.systemKey) && !coreAssignedHeaders.has(m.rawHeader)
  ) ?? [];
  const triageFuzzyFiltered = triage?.fuzzyMatches.filter(
    (m) => !coreAssignedHeaders.has(m.rawHeader)
  ) ?? [];
  const triageUnmappedFiltered = triage?.unmapped.filter(
    (h) => !coreAssignedHeaders.has(h)
  ) ?? [];

  const setMapping = (rawHeader: string, systemKey: string) =>
    setMappings((prev) => ({ ...prev, [rawHeader]: systemKey }));

  const setCoreField = (systemKey: string, rawHeader: string) =>
    setCoreFieldMappings((prev) => ({ ...prev, [systemKey]: rawHeader }));

  const hasDuplicates = () => {
    const allVals = [
      ...Object.values(coreFieldMappings),
      ...Object.values(mappings).filter((v) => v && v !== 'IGNORE'),
    ];
    return allVals.length !== new Set(allVals).size;
  };

  const isDuplicateShortName = (shortName: string) =>
    dictionary.some((v) => v.shortName.trim().toLowerCase() === shortName.trim().toLowerCase());

  const assignedCoreCount = Object.values(coreFieldMappings).filter(Boolean).length;
  const allUnmappedHandled = triageUnmappedFiltered.every((h) => !!mappings[h]);
  const allCoreAssigned = requiredKeys.every((k) => !!coreFieldMappings[k]);

  const canSave = allUnmappedHandled && allCoreAssigned && !hasDuplicates();

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      const coreMappingsInverted: Record<string, string> = {};
      Object.entries(coreFieldMappings).forEach(([sysKey, rawHeader]) => {
        if (rawHeader) coreMappingsInverted[rawHeader] = sysKey;
      });
      const merged = { ...coreMappingsInverted, ...mappings };
      await saveMapping(file, { tableTypeId, headerRowIndex, mappings: merged });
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
    if (isDuplicateShortName(form.shortName)) {
      setError(`Показник з назвою «${form.shortName}» вже існує`);
      return;
    }
    try {
      const { data } = await createDictionaryVariable(form.shortName, form.dataType || 'STRING');
      setDictionary((prev) => [...prev, data]);
      setMapping(rawHeader, data.systemKey);
      setNewVarForms((prev) => { const c = { ...prev }; delete c[rawHeader]; return c; });
      setError(null);
    } catch {
      setError('Помилка при створенні показника');
    }
  };

  if (loading) return <p className="text-sm text-gray-400">Завантаження...</p>;
  if (!triage) return null;

  const usedHeaders = new Set([
    ...coreAssignedHeaders,
    ...Object.keys(mappings),
  ]);
  const availableHeaders = excelHeaders.filter((h) => !usedHeaders.has(h) || coreAssignedHeaders.has(h));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <p className="text-xs text-gray-400 truncate max-w-md" title={file.name}>
          {file.name}
        </p>
        <button
          onClick={onCancel}
          className="text-xs text-gray-400 hover:text-red-500 transition-colors shrink-0"
        >
          ← Скасувати і вибрати інший файл
        </button>
      </div>

      {error && <p className="text-sm text-red-500">{error}</p>}

      {/* CORE FIELDS SECTION */}
      <section className="border border-blue-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 bg-blue-50 flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-blue-800">Основні поля</p>
            <p className="text-xs text-blue-600 mt-0.5">
              Призначте колонки Excel для кожного обов'язкового поля
            </p>
          </div>
          <span className={`text-xs font-medium px-2 py-1 rounded-full ${
            allCoreAssigned ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'
          }`}>
            {assignedCoreCount} з {requiredKeys.length} призначено
          </span>
        </div>
        <div className="divide-y divide-blue-100">
          {requiredKeys.map((systemKey) => {
            const assigned = coreFieldMappings[systemKey];
            return (
              <div key={systemKey} className="flex items-center gap-3 px-4 py-2 bg-white">
                <span className="text-sm text-gray-700 w-56 shrink-0">
                  {CORE_FIELD_LABELS[systemKey] ?? systemKey}
                </span>
                <select
                  value={assigned ?? ''}
                  onChange={(e) => setCoreField(systemKey, e.target.value)}
                  className={`text-xs border rounded px-2 py-1 flex-1 ${
                    assigned ? 'border-green-300 bg-green-50' : 'border-gray-300'
                  }`}
                >
                  <option value="">Обрати колонку Excel...</option>
                  {excelHeaders.map((h) => (
                    <option key={h} value={h}
                      disabled={coreAssignedHeaders.has(h) && assigned !== h}
                    >
                      {h}
                    </option>
                  ))}
                </select>
                {assigned && (
                  <span className="text-green-500 text-xs shrink-0">✓</span>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* GREEN — Exact (filtered) */}
      {triageExactFiltered.length > 0 && (
        <section className="border border-green-200 rounded-xl overflow-hidden">
          <button
            onClick={() => setExactOpen(!exactOpen)}
            className="w-full flex items-center gap-2 px-4 py-3 bg-green-50 text-green-800 text-sm font-medium hover:bg-green-100"
          >
            <span className="w-2 h-2 rounded-full bg-green-500" />
            Автоматично розпізнано ({triageExactFiltered.length})
            <span className="ml-auto text-green-400">{exactOpen ? '▲' : '▼'}</span>
          </button>
          {exactOpen && (
            <div className="divide-y divide-green-100">
              {triageExactFiltered.map((m) => (
                <div key={m.rawHeader} className="flex items-center gap-3 px-4 py-2 bg-white text-sm">
                  <span className="text-gray-600 flex-1">{m.rawHeader}</span>
                  {editingExact.has(m.rawHeader) ? (
                    <div className="flex flex-col gap-1.5">
                      {newVarForms[m.rawHeader] ? (
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-2">
                            <input
                              placeholder="Назва показника"
                              value={newVarForms[m.rawHeader].shortName}
                              onChange={(e) => setNewVarForms((prev) => ({ ...prev, [m.rawHeader]: { ...prev[m.rawHeader], shortName: e.target.value } }))}
                              className="text-xs border border-gray-300 rounded px-2 py-1 flex-1"
                            />
                            <select
                              value={newVarForms[m.rawHeader].dataType}
                              onChange={(e) => setNewVarForms((prev) => ({ ...prev, [m.rawHeader]: { ...prev[m.rawHeader], dataType: e.target.value } }))}
                              className="text-xs border border-gray-200 rounded px-2 py-1"
                            >
                              <option value="STRING">Текст</option>
                              <option value="NUMBER">Число</option>
                              <option value="BOOLEAN">Так/Ні</option>
                              <option value="DATE">Дата</option>
                            </select>
                            <button
                              onClick={() => handleCreateVar(m.rawHeader)}
                              disabled={isDuplicateShortName(newVarForms[m.rawHeader].shortName)}
                              className="text-xs px-3 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-40"
                            >
                              Зберегти
                            </button>
                            <button onClick={() => setNewVarForms((prev) => { const c = { ...prev }; delete c[m.rawHeader]; return c; })} className="text-xs text-gray-400 hover:text-gray-600">
                              Скасувати
                            </button>
                          </div>
                          {newVarForms[m.rawHeader].shortName && isDuplicateShortName(newVarForms[m.rawHeader].shortName) && (
                            <p className="text-xs text-red-500">Показник з такою назвою вже існує.</p>
                          )}
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <select
                            value={mappings[m.rawHeader] ?? m.systemKey}
                            onChange={(e) => setMapping(m.rawHeader, e.target.value)}
                            className="text-xs border border-gray-200 rounded px-2 py-1"
                          >
                            {dictionary.map((v) => (
                              <option key={v.systemKey} value={v.systemKey}>{v.shortName}</option>
                            ))}
                            <option value="IGNORE">Ігнорувати</option>
                          </select>
                          <button
                            onClick={() => setNewVarForms((prev) => ({ ...prev, [m.rawHeader]: { shortName: '', dataType: 'STRING' } }))}
                            className="text-xs px-2 py-1 bg-gray-100 text-gray-700 rounded hover:bg-gray-200"
                          >
                            + Новий
                          </button>
                          <button
                            onClick={() => {
                              setEditingExact((prev) => { const s = new Set(prev); s.delete(m.rawHeader); return s; });
                              setMapping(m.rawHeader, m.systemKey);
                            }}
                            className="text-xs text-gray-400 hover:text-gray-600"
                          >
                            Скасувати
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <>
                      <span className="text-green-700 font-medium">{
                        dictionary.find((d) => d.systemKey === (mappings[m.rawHeader] ?? m.systemKey))?.shortName
                        ?? m.shortName
                      }</span>
                      <button
                        onClick={() => {
                          setEditingExact((prev) => new Set(prev).add(m.rawHeader));
                          if (!mappings[m.rawHeader]) setMapping(m.rawHeader, m.systemKey);
                        }}
                        className="text-xs text-gray-400 hover:text-gray-600 ml-2"
                      >
                        Змінити
                      </button>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* YELLOW — Fuzzy (filtered) */}
      {triageFuzzyFiltered.length > 0 && (
        <section className="border border-yellow-200 rounded-xl overflow-hidden">
          <div className="flex items-center gap-2 px-4 py-3 bg-yellow-50 text-yellow-800 text-sm font-medium">
            <span className="w-2 h-2 rounded-full bg-yellow-400" />
            Схожі (потребують підтвердження) ({triageFuzzyFiltered.length})
          </div>
          <div className="divide-y divide-yellow-100">
            {triageFuzzyFiltered.map((m: FuzzyMatch) => (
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

      {/* RED — Unmapped (filtered) */}
      {triageUnmappedFiltered.length > 0 && (
        <section className="border border-red-200 rounded-xl overflow-hidden">
          <div className="flex items-center gap-2 px-4 py-3 bg-red-50 text-red-800 text-sm font-medium">
            <span className="w-2 h-2 rounded-full bg-red-500" />
            Не розпізнано ({triageUnmappedFiltered.length})
          </div>
          <div className="divide-y divide-red-100">
            {triageUnmappedFiltered.map((rawHeader) => (
              <div key={rawHeader} className="px-4 py-3 bg-white flex flex-col gap-2">
                <span className="text-sm text-gray-700 font-medium">{rawHeader}</span>

                {newVarForms[rawHeader] ? (
                  <div className="flex flex-col gap-1.5">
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
                        <option value="STRING">Текст</option>
                        <option value="NUMBER">Число</option>
                        <option value="BOOLEAN">Так/Ні</option>
                        <option value="DATE">Дата</option>
                      </select>
                      <button
                        onClick={() => handleCreateVar(rawHeader)}
                        disabled={isDuplicateShortName(newVarForms[rawHeader].shortName)}
                        className="text-xs px-3 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-40"
                      >
                        Зберегти
                      </button>
                      <button onClick={() => setNewVarForms((prev) => { const c = { ...prev }; delete c[rawHeader]; return c; })} className="text-xs text-gray-400 hover:text-gray-600">
                        Скасувати
                      </button>
                    </div>
                    {newVarForms[rawHeader].shortName && isDuplicateShortName(newVarForms[rawHeader].shortName) && (
                      <p className="text-xs text-red-500">
                        Показник з такою назвою вже існує.
                      </p>
                    )}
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

      {!allCoreAssigned && (
        <p className="text-xs text-amber-600">
          Заповніть усі обов'язкові поля у секції «Основні поля» ({assignedCoreCount} з {requiredKeys.length}).
        </p>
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
