import { useEffect, useState } from 'react';
import {
  getDictionary,
  getMappingRules,
  getTableTypes,
  deleteMappingRule,
  type DictionaryVariableDto,
  type MappingRuleDto,
  type TableTypeDto,
} from '../../api/import';

export default function MappingManagementScreen() {
  const [tableTypes, setTableTypes] = useState<TableTypeDto[]>([]);
  const [selectedTypeId, setSelectedTypeId] = useState<number | null>(null);
  const [dictionary, setDictionary] = useState<DictionaryVariableDto[]>([]);
  const [rules, setRules] = useState<MappingRuleDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getTableTypes()
      .then(({ data }) => {
        setTableTypes(data);
        if (data.length > 0) setSelectedTypeId(data[0].id);
      })
      .catch(() => setError('Не вдалося завантажити типи звітів'));
    getDictionary()
      .then(({ data }) => setDictionary(data))
      .catch(() => setError('Не вдалося завантажити довідник полів'));
  }, []);

  useEffect(() => {
    if (selectedTypeId == null) return;
    setLoading(true);
    getMappingRules(selectedTypeId)
      .then(({ data }) => setRules(data))
      .catch(() => setError('Не вдалося завантажити правила мапінгу'))
      .finally(() => setLoading(false));
  }, [selectedTypeId]);

  const handleDelete = async (id: string) => {
    const prev = rules;
    setRules((r) => r.filter((x) => x.id !== id));
    try {
      await deleteMappingRule(id);
    } catch {
      setRules(prev);
      setError('Не вдалося видалити правило');
    }
  };

  const ignoreRules = rules.filter((r) => r.systemKey === 'IGNORE');
  const regularRules = rules.filter((r) => r.systemKey !== 'IGNORE');

  const visibleVariables = dictionary.filter((v) =>
    regularRules.some((r) => r.systemKey === v.systemKey)
  );

  return (
    <div className="flex flex-col gap-4">
      {error && <p className="text-sm text-red-500">{error}</p>}
      <div className="flex items-center gap-4 flex-wrap">
        <h2 className="text-sm font-semibold text-gray-700">Керування мапінгом</h2>
        <div className="flex gap-2">
          {tableTypes.map((t) => (
            <button
              key={t.id}
              onClick={() => setSelectedTypeId(t.id)}
              className={`px-3 py-1 rounded-lg text-xs font-medium border transition-colors ${
                selectedTypeId === t.id
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white text-gray-600 border-gray-300 hover:border-gray-400'
              }`}
            >
              {t.name}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-gray-400">Завантаження...</p>
      ) : (
        <div className="flex flex-col gap-3">
          {visibleVariables.map((variable) => {
            const linkedRules = regularRules.filter((r) => r.systemKey === variable.systemKey);
            return (
              <div key={variable.systemKey} className="border border-gray-200 rounded-xl p-4 bg-white">
                <p className="text-sm font-medium text-gray-800 mb-2">
                  {variable.shortName}
                  <span className="ml-2 text-xs text-gray-400 font-normal">{variable.systemKey}</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  {linkedRules.map((rule) => (
                    <span
                      key={rule.id}
                      className="flex items-center gap-1 px-2 py-1 bg-gray-100 rounded-full text-xs text-gray-700"
                    >
                      {rule.rawExcelHeader}
                      <button
                        onClick={() => handleDelete(rule.id)}
                        className="text-gray-400 hover:text-red-500 transition-colors ml-1 leading-none"
                        title="Видалити зв'язок"
                      >
                        ✕
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            );
          })}

          {/* IGNORE section */}
          {ignoreRules.length > 0 && (
            <div className="border border-gray-200 rounded-xl p-4 bg-white">
              <p className="text-sm font-medium text-gray-500 mb-2">Ігноровані колонки</p>
              <div className="flex flex-wrap gap-2">
                {ignoreRules.map((rule) => (
                  <span
                    key={rule.id}
                    className="flex items-center gap-1 px-2 py-1 bg-gray-100 rounded-full text-xs text-gray-400"
                  >
                    {rule.rawExcelHeader}
                    <button
                      onClick={() => handleDelete(rule.id)}
                      className="text-gray-400 hover:text-red-500 transition-colors ml-1 leading-none"
                      title="Скасувати ігнорування"
                    >
                      ✕
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}

          {visibleVariables.length === 0 && ignoreRules.length === 0 && (
            <p className="text-sm text-gray-400 text-center py-8">
              Для типу «{tableTypes.find(t => t.id === selectedTypeId)?.name}» правила відсутні
            </p>
          )}
        </div>
      )}
    </div>
  );
}
