import { useEffect, useState } from 'react';
import {
  doctorTriage,
  getDoctorsDirectory,
  createMappedDoctor,
  saveMapping,
  type DoctorTriageResponse,
  type DoctorDirectory,
  type DoctorFuzzyMatch,
} from '../../api/import';

interface Props {
  file: File;
  headerRowIndex: number;
  tableTypeId: number;
  columnMappings: Record<string, string>;
  onDone: () => void;
  onBack: () => void;
}

const SKIP = 'SKIP';

// Селект лікаря, згрупований по відділеннях (у порядку з Кадрів).
function DoctorSelect({
  directory, value, onChange, placeholder,
}: {
  directory: DoctorDirectory;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="text-xs border border-gray-300 rounded px-2 py-1 flex-1 min-w-52"
    >
      <option value="">{placeholder}</option>
      {directory.departments.map((d) => (
        <optgroup key={d.id} label={d.name}>
          {d.doctors.map((doc) => (
            <option key={doc.id} value={doc.id}>{doc.fullName}</option>
          ))}
        </optgroup>
      ))}
      {directory.unassigned.length > 0 && (
        <optgroup label="Без відділення">
          {directory.unassigned.map((doc) => (
            <option key={doc.id} value={doc.id}>{doc.fullName}</option>
          ))}
        </optgroup>
      )}
    </select>
  );
}

export default function DoctorMappingStep({ file, headerRowIndex, tableTypeId, columnMappings, onDone, onBack }: Props) {
  const [triage, setTriage] = useState<DoctorTriageResponse | null>(null);
  const [directory, setDirectory] = useState<DoctorDirectory | null>(null);
  const [mappings, setMappings] = useState<Record<string, string>>({});
  const [confirmedFuzzy, setConfirmedFuzzy] = useState<Set<string>>(new Set());
  const [editingExact, setEditingExact] = useState<Set<string>>(new Set());
  const [addForms, setAddForms] = useState<Record<string, { fullName: string; departmentId: string }>>({});

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exactOpen, setExactOpen] = useState(false);

  useEffect(() => {
    Promise.all([
      doctorTriage(file, headerRowIndex, columnMappings),
      getDoctorsDirectory(),
    ]).then(([triageRes, dirRes]) => {
      setTriage(triageRes.data);
      setDirectory(dirRes.data);
      const initial: Record<string, string> = {};
      triageRes.data.exactMatches.forEach((m) => { initial[m.rawName] = m.doctorId; });
      triageRes.data.fuzzyMatches.forEach((m) => { initial[m.rawName] = m.suggestedDoctorId; });
      setMappings(initial);
    }).catch(() => setError('Не вдалося завантажити тріаж лікарів'))
      .finally(() => setLoading(false));
  }, [file, headerRowIndex]);

  const nameById = (id: string): string => {
    if (!directory) return id;
    for (const d of directory.departments) {
      const found = d.doctors.find((x) => x.id === id);
      if (found) return found.fullName;
    }
    return directory.unassigned.find((x) => x.id === id)?.fullName ?? id;
  };

  const setMapping = (rawName: string, doctorId: string) =>
    setMappings((prev) => ({ ...prev, [rawName]: doctorId }));

  const handleCreate = async (rawName: string) => {
    const form = addForms[rawName];
    if (!form?.fullName.trim() || !form.departmentId) return;
    try {
      const { data } = await createMappedDoctor(form.fullName.trim(), form.departmentId);
      // Додаємо у локальний довідник під обране відділення.
      setDirectory((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          departments: prev.departments.map((d) =>
            d.id === form.departmentId ? { ...d, doctors: [...d.doctors, data] } : d),
        };
      });
      setMapping(rawName, data.id);
      setAddForms((prev) => { const c = { ...prev }; delete c[rawName]; return c; });
      setError(null);
    } catch {
      setError('Не вдалося створити лікаря');
    }
  };

  const allUnmappedHandled = (triage?.unmapped ?? []).every((r) => !!mappings[r]);
  const canSave = allUnmappedHandled;

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      const doctorMappings: Record<string, string> = {};
      Object.entries(mappings).forEach(([raw, id]) => {
        if (id && id !== SKIP) doctorMappings[raw] = id;
      });
      await saveMapping(file, { tableTypeId, headerRowIndex, mappings: columnMappings, doctorMappings });
      onDone();
    } catch {
      setError('Помилка при збереженні мапінгу та завантаженні');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p className="text-sm text-gray-400">Завантаження...</p>;
  if (!triage || !directory) return null;

  const noDoctorsInHr = directory.departments.every((d) => d.doctors.length === 0) && directory.unassigned.length === 0;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <p className="text-sm text-gray-600 font-medium">Крок 2: зіставлення лікарів</p>
        <button onClick={onBack} className="text-xs text-gray-400 hover:text-gray-600 transition-colors shrink-0">
          ← Назад до колонок
        </button>
      </div>

      {error && <p className="text-sm text-red-500">{error}</p>}

      {noDoctorsInHr && (
        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          У розділі «Кадри» ще немає лікарів. Додайте їх тут кнопкою «+ Новий лікар» (з вибором відділення) або спершу внесіть у Кадрах.
        </p>
      )}

      {/* GREEN — exact */}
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
                <div key={m.rawName} className="flex items-center gap-3 px-4 py-2 bg-white text-sm">
                  <span className="text-gray-600 flex-1">{m.rawName}</span>
                  {editingExact.has(m.rawName) ? (
                    <div className="flex items-center gap-2">
                      <DoctorSelect
                        directory={directory}
                        value={mappings[m.rawName] ?? m.doctorId}
                        onChange={(v) => setMapping(m.rawName, v)}
                        placeholder="Обрати лікаря..."
                      />
                      <button
                        onClick={() => setEditingExact((prev) => { const s = new Set(prev); s.delete(m.rawName); return s; })}
                        className="text-xs text-gray-400 hover:text-gray-600"
                      >
                        Готово
                      </button>
                    </div>
                  ) : (
                    <>
                      <span className="text-green-700 font-medium">{nameById(mappings[m.rawName] ?? m.doctorId)}</span>
                      <button
                        onClick={() => setEditingExact((prev) => new Set(prev).add(m.rawName))}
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

      {/* YELLOW — fuzzy */}
      {triage.fuzzyMatches.length > 0 && (
        <section className="border border-yellow-200 rounded-xl overflow-hidden">
          <div className="flex items-center gap-2 px-4 py-3 bg-yellow-50 text-yellow-800 text-sm font-medium">
            <span className="w-2 h-2 rounded-full bg-yellow-400" />
            Схожі (потребують підтвердження) ({triage.fuzzyMatches.length})
          </div>
          <div className="divide-y divide-yellow-100">
            {triage.fuzzyMatches.map((m: DoctorFuzzyMatch) => (
              <div key={m.rawName} className="px-4 py-3 bg-white flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-700">{m.rawName}</span>
                  <span className="text-xs text-gray-400">{m.similarity}% схожість</span>
                </div>
                {confirmedFuzzy.has(m.rawName) ? (
                  <div className="flex items-center gap-2 text-sm text-green-700">
                    <span className="w-2 h-2 rounded-full bg-green-400" />
                    {nameById(mappings[m.rawName])}
                    <button
                      onClick={() => setConfirmedFuzzy((prev) => { const s = new Set(prev); s.delete(m.rawName); return s; })}
                      className="ml-auto text-xs text-gray-400 hover:text-gray-600"
                    >
                      Змінити
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm text-yellow-700 font-medium flex-1">→ {m.suggestedFullName}</span>
                    <button
                      onClick={() => { setMapping(m.rawName, m.suggestedDoctorId); setConfirmedFuzzy((prev) => new Set(prev).add(m.rawName)); }}
                      className="text-xs px-3 py-1 bg-green-100 text-green-700 rounded hover:bg-green-200"
                    >
                      Підтвердити
                    </button>
                    <DoctorSelect
                      directory={directory}
                      value={mappings[m.rawName] === m.suggestedDoctorId ? '' : (mappings[m.rawName] ?? '')}
                      onChange={(v) => { setMapping(m.rawName, v); setConfirmedFuzzy((prev) => new Set(prev).add(m.rawName)); }}
                      placeholder="Інший лікар..."
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* RED — unmapped */}
      {triage.unmapped.length > 0 && (
        <section className="border border-red-200 rounded-xl overflow-hidden">
          <div className="flex items-center gap-2 px-4 py-3 bg-red-50 text-red-800 text-sm font-medium">
            <span className="w-2 h-2 rounded-full bg-red-500" />
            Не розпізнано ({triage.unmapped.length})
          </div>
          <div className="divide-y divide-red-100">
            {triage.unmapped.map((rawName) => (
              <div key={rawName} className="px-4 py-3 bg-white flex flex-col gap-2">
                <span className="text-sm text-gray-700 font-medium">{rawName}</span>

                {addForms[rawName] ? (
                  <div className="flex items-center gap-2 flex-wrap">
                    <input
                      placeholder="ПІБ нового лікаря"
                      value={addForms[rawName].fullName}
                      onChange={(e) => setAddForms((prev) => ({ ...prev, [rawName]: { ...prev[rawName], fullName: e.target.value } }))}
                      className="text-xs border border-gray-300 rounded px-2 py-1 flex-1 min-w-48"
                    />
                    <select
                      value={addForms[rawName].departmentId}
                      onChange={(e) => setAddForms((prev) => ({ ...prev, [rawName]: { ...prev[rawName], departmentId: e.target.value } }))}
                      className="text-xs border border-gray-300 rounded px-2 py-1"
                    >
                      <option value="">Відділення...</option>
                      {directory.departments.map((d) => (
                        <option key={d.id} value={d.id}>{d.name}</option>
                      ))}
                    </select>
                    <button
                      onClick={() => handleCreate(rawName)}
                      disabled={!addForms[rawName].fullName.trim() || !addForms[rawName].departmentId}
                      className="text-xs px-3 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-40"
                    >
                      Створити
                    </button>
                    <button
                      onClick={() => setAddForms((prev) => { const c = { ...prev }; delete c[rawName]; return c; })}
                      className="text-xs text-gray-400 hover:text-gray-600"
                    >
                      Скасувати
                    </button>
                  </div>
                ) : mappings[rawName] && mappings[rawName] !== SKIP ? (
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-green-700 flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-green-400" />
                      {nameById(mappings[rawName])}
                    </span>
                    <button
                      onClick={() => setMappings((prev) => { const c = { ...prev }; delete c[rawName]; return c; })}
                      className="ml-2 text-xs text-gray-400 hover:text-gray-600"
                    >
                      Змінити
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 flex-wrap">
                    <DoctorSelect
                      directory={directory}
                      value={mappings[rawName] === SKIP ? '' : (mappings[rawName] ?? '')}
                      onChange={(v) => setMapping(rawName, v)}
                      placeholder="Обрати лікаря зі списку..."
                    />
                    <button
                      onClick={() => setAddForms((prev) => ({ ...prev, [rawName]: { fullName: rawName, departmentId: '' } }))}
                      className="text-xs px-3 py-1 bg-gray-100 text-gray-700 rounded hover:bg-gray-200"
                    >
                      + Новий лікар
                    </button>
                    <button
                      onClick={() => setMapping(rawName, SKIP)}
                      className="text-xs px-3 py-1 text-gray-400 hover:text-red-500"
                    >
                      Пропустити
                    </button>
                  </div>
                )}

                {mappings[rawName] === SKIP && (
                  <span className="text-xs text-gray-400 italic">Залишиться без прив'язки до Кадрів</span>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {!allUnmappedHandled && (
        <p className="text-xs text-amber-600">
          Оберіть лікаря, додайте нового або пропустіть для кожного нерозпізнаного запису.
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
