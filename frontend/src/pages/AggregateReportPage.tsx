import { useState, useEffect, useCallback } from 'react';
import NavBar from '../components/NavBar';
import { ConfirmModal, PromptModal } from '../components/dialogs';
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
  arrayMove,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import * as XLSX from 'xlsx';
import { aggregateReportApi } from '../api/aggregateReport';
import type {
  AggregateReportDto,
  AggregateColumnDto,
  AggregateColumnKind,
  AggFunc,
  AggregateDisplayRowDto,
} from '../api/aggregateReport';
import { reportConstructorApi } from '../api/reportConstructor';
import type { TemplateDto, ColumnDto } from '../api/reportConstructor';
import { getDictionary } from '../api/import';
import { getPackages, type PackageDto } from '../api/packages';
import { coefficientsApi, type CoefficientDefinitionDto } from '../api/coefficients';
import { apiErr } from '../utils/apiError';
import { fieldSource } from '../utils/fieldSource';
import FormulaBlockEditor from '../components/formula/FormulaBlockEditor';
import { normalizeAst, toApiAst, isComplete, type Slot } from '../components/formula/ast';
import type { ColumnOption } from '../components/formula/labels';
import { getCached, setCached } from '../utils/tableCache';

// ─── constants ──────────────────────────────────────────────────────────────

const KIND_LABELS: Record<AggregateColumnKind, string> = {
  FIELD: 'Поле',
  ATTRIBUTE: 'Обчислена ознака',
  AGGREGATE: 'Підсумок',
  DERIVED: 'Похідна формула',
  CONST: 'Стале значення',
};

const AGG_FUNC_LABELS: Record<AggFunc, string> = {
  SUM: 'Сума',
  MIN: 'Мінімум',
  MAX: 'Максимум',
  COUNT: 'Кількість',
  AVG: 'Середнє',
};

// ─── tiny helpers ───────────────────────────────────────────────────────────

function Spinner() {
  return (
    <svg className="animate-spin h-4 w-4 text-blue-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  );
}

function ErrorBanner({ msg }: { msg: string }) {
  return (
    <div className="bg-red-50 border border-red-200 text-red-700 text-xs px-3 py-2 rounded">
      {msg}
    </div>
  );
}

function usePackageCoefficients(packageCode: string) {
  const [coeffs, setCoeffs] = useState<CoefficientDefinitionDto[]>([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!packageCode) { setCoeffs([]); return; }
    let cancelled = false;
    setLoading(true);
    coefficientsApi.getByPackage(packageCode)
      .then(data => { if (!cancelled) setCoeffs(data); })
      .catch(() => { if (!cancelled) setCoeffs([]); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [packageCode]);
  return { coeffs, loading };
}

// ─── Group Keys Editor ──────────────────────────────────────────────────────

interface SortableKeyChipProps { fieldKey: string; label: string; onRemove: () => void; }

function SortableKeyChip({ fieldKey, label, onRemove }: SortableKeyChipProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: fieldKey });
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 };
  return (
    <div ref={setNodeRef} style={style} className="flex items-center gap-2 px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm">
      <button {...listeners} {...attributes} className="cursor-grab active:cursor-grabbing text-gray-300 hover:text-gray-500 select-none" title="Перетягнути">⠿</button>
      <span className="flex-1 font-medium text-gray-800">{label}</span>
      <button onClick={onRemove} className="text-xs px-2 py-1 rounded border border-red-200 text-red-500 hover:bg-red-50">видалити</button>
    </div>
  );
}

interface GroupKeysEditorProps {
  report: AggregateReportDto;
  fieldOptions: ColumnOption[];
}

function GroupKeysEditor({ report, fieldOptions }: GroupKeysEditorProps) {
  const [keys, setKeys] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const [addValue, setAddValue] = useState('');

  useEffect(() => {
    setLoading(true);
    aggregateReportApi.getGroupKeys(report.id)
      .then(data => setKeys(data.sort((a, b) => a.keyOrder - b.keyOrder).map(k => k.fieldKey)))
      .catch(() => setErr('Не вдалося завантажити ключі групування'))
      .finally(() => setLoading(false));
  }, [report.id]);

  const labelOf = (key: string) => fieldOptions.find(f => f.key === key)?.label ?? key;
  const available = fieldOptions.filter(f => !keys.includes(f.key));

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = keys.indexOf(String(active.id));
    const newIndex = keys.indexOf(String(over.id));
    setKeys(arrayMove(keys, oldIndex, newIndex));
  };

  const addKey = () => {
    if (!addValue) return;
    setKeys(prev => [...prev, addValue]);
    setAddValue('');
  };

  const removeKey = (key: string) => setKeys(prev => prev.filter(k => k !== key));

  const handleSave = async () => {
    setSaving(true);
    setErr('');
    try {
      await aggregateReportApi.saveGroupKeys(report.id, { fieldKeys: keys });
    } catch (e) {
      setErr(apiErr(e));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="flex items-center gap-2 text-sm text-gray-400"><Spinner /> Завантаження…</div>;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs text-gray-400">
        Порядок ключів визначає ієрархію групування — від найбільшого (згори) до найменшого. Перший ключ визначає, за чим об'єднуються рядки насамперед.
      </p>
      {err && <ErrorBanner msg={err} />}

      {keys.length === 0 ? (
        <p className="text-sm text-gray-400">Ключів немає — додайте хоча б один</p>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={keys} strategy={verticalListSortingStrategy}>
            <div className="flex flex-col gap-2">
              {keys.map(k => (
                <SortableKeyChip key={k} fieldKey={k} label={labelOf(k)} onRemove={() => removeKey(k)} />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}

      <div className="flex gap-2 items-center">
        <select
          value={addValue}
          onChange={e => setAddValue(e.target.value)}
          className="border border-gray-300 rounded-lg px-3 py-2 text-sm flex-1 focus:outline-none focus:ring-1 focus:ring-blue-400"
        >
          <option value="">— оберіть поле —</option>
          {available.map(f => (
            <option key={f.key} value={f.key}>{f.label}{f.source ? ` (${f.source})` : ''}</option>
          ))}
        </select>
        <button
          onClick={addKey}
          disabled={!addValue}
          className="text-sm px-4 py-2 border border-indigo-300 text-indigo-700 rounded-lg hover:bg-indigo-50 disabled:opacity-50"
        >
          + Додати ключ
        </button>
      </div>

      <div>
        <button
          onClick={handleSave}
          disabled={saving || keys.length === 0}
          className="text-sm px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1.5"
        >
          {saving && <Spinner />}
          Зберегти групування
        </button>
      </div>
    </div>
  );
}

// ─── Column Editor Form ─────────────────────────────────────────────────────

interface ColumnEditorFormProps {
  aggregateReportId: string;
  column: AggregateColumnDto | null;
  siblingColumns: AggregateColumnDto[];
  sourceColumns: ColumnDto[];
  fieldOptions: ColumnOption[];
  packages: PackageDto[];
  onSaved: () => void;
  onCancel: () => void;
}

function ColumnEditorForm({
  aggregateReportId, column, siblingColumns, sourceColumns, fieldOptions, packages, onSaved, onCancel,
}: ColumnEditorFormProps) {
  const [displayName, setDisplayName] = useState(column?.displayName ?? '');
  const [kind, setKind] = useState<AggregateColumnKind>(column?.kind ?? 'FIELD');
  const [fieldKey, setFieldKey] = useState(column?.fieldKey ?? '');
  const [attrAst, setAttrAst] = useState<Slot>(() => normalizeAst(column?.attrAst ?? undefined));
  const [aggFunc, setAggFunc] = useState<AggFunc>(column?.aggFunc ?? 'SUM');
  const [sourceColumnId, setSourceColumnId] = useState(column?.sourceColumnId ?? '');
  const [derivedAst, setDerivedAst] = useState<Slot>(() => normalizeAst(column?.derivedAst ?? undefined));
  const [constValue, setConstValue] = useState(column?.constValue ?? '');
  const [previewPkg, setPreviewPkg] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  const { coeffs, loading: coeffsLoading } = usePackageCoefficients(previewPkg);

  const referableColumns = siblingColumns
    .filter(c => c.id !== column?.id)
    .map(c => ({ id: c.id, displayName: c.displayName }));

  const validate = (): string | null => {
    if (!displayName.trim()) return 'Назва обов\'язкова';
    if (kind === 'FIELD' && !fieldKey) return 'Оберіть поле';
    if (kind === 'ATTRIBUTE' && !isComplete(attrAst)) return 'Заповніть усі частини формули';
    if (kind === 'AGGREGATE' && aggFunc !== 'COUNT' && !sourceColumnId) return 'Оберіть колонку джерела';
    if (kind === 'DERIVED' && !isComplete(derivedAst)) return 'Заповніть усі частини формули';
    return null;
  };

  const handleSave = async () => {
    const validationErr = validate();
    if (validationErr) { setErr(validationErr); return; }
    setSaving(true);
    setErr('');
    try {
      const req = {
        displayName: displayName.trim(),
        kind,
        fieldKey: kind === 'FIELD' ? fieldKey : undefined,
        attrAst: kind === 'ATTRIBUTE' ? toApiAst(attrAst) : undefined,
        aggFunc: kind === 'AGGREGATE' ? aggFunc : undefined,
        sourceColumnId: kind === 'AGGREGATE' && aggFunc !== 'COUNT' ? sourceColumnId : undefined,
        derivedAst: kind === 'DERIVED' ? toApiAst(derivedAst) : undefined,
        constValue: kind === 'CONST' ? constValue : undefined,
      };
      if (column) {
        await aggregateReportApi.updateColumn(aggregateReportId, column.id, req);
      } else {
        await aggregateReportApi.addColumn(aggregateReportId, req);
      }
      onSaved();
    } catch (e) {
      setErr(apiErr(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 p-4 bg-indigo-50 border border-indigo-200 rounded-xl">
      {err && <ErrorBanner msg={err} />}

      <div className="flex gap-2 flex-wrap">
        <div className="flex flex-col gap-1 flex-1 min-w-40">
          <label className="text-xs text-gray-500">Назва колонки</label>
          <input
            value={displayName}
            onChange={e => setDisplayName(e.target.value)}
            placeholder="Напр.: Лікар"
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-400"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-gray-500">Тип</label>
          <select
            value={kind}
            onChange={e => setKind(e.target.value as AggregateColumnKind)}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-400"
          >
            {(Object.entries(KIND_LABELS) as [AggregateColumnKind, string][]).map(([val, label]) => (
              <option key={val} value={val}>{label}</option>
            ))}
          </select>
        </div>
      </div>

      {kind === 'FIELD' && (
        <div className="flex flex-col gap-1">
          <label className="text-xs text-gray-500">Поле довідника (значення бере представник групи)</label>
          <select
            value={fieldKey}
            onChange={e => setFieldKey(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-400"
          >
            <option value="">— оберіть поле —</option>
            {fieldOptions.map(f => (
              <option key={f.key} value={f.key}>{f.label}{f.source ? ` (${f.source})` : ''}</option>
            ))}
          </select>
        </div>
      )}

      {kind === 'ATTRIBUTE' && (
        <div className="flex flex-col gap-2">
          <div className="flex flex-col gap-1">
            <label className="text-xs text-gray-500">Пакет для перегляду коефіцієнтів (не зберігається — формула працює для будь-якого пакету групи)</label>
            <select
              value={previewPkg}
              onChange={e => setPreviewPkg(e.target.value)}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm w-56 focus:outline-none focus:ring-1 focus:ring-blue-400"
            >
              <option value="">— пакет —</option>
              {packages.map(p => (
                <option key={p.id} value={p.code}>{p.name ?? p.code}</option>
              ))}
            </select>
          </div>
          <FormulaBlockEditor
            mode="numeric"
            value={attrAst}
            onChange={setAttrAst}
            columns={fieldOptions}
            coefficients={coeffs}
            coeffsLoading={coeffsLoading}
          />
        </div>
      )}

      {kind === 'AGGREGATE' && (
        <div className="flex gap-2 flex-wrap">
          <div className="flex flex-col gap-1">
            <label className="text-xs text-gray-500">Функція</label>
            <select
              value={aggFunc}
              onChange={e => setAggFunc(e.target.value as AggFunc)}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm w-40 focus:outline-none focus:ring-1 focus:ring-blue-400"
            >
              {(Object.entries(AGG_FUNC_LABELS) as [AggFunc, string][]).map(([val, label]) => (
                <option key={val} value={val}>{label}</option>
              ))}
            </select>
          </div>
          {aggFunc !== 'COUNT' && (
            <div className="flex flex-col gap-1 flex-1 min-w-56">
              <label className="text-xs text-gray-500">Колонка джерела (з основного звіту)</label>
              <select
                value={sourceColumnId}
                onChange={e => setSourceColumnId(e.target.value)}
                className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-400"
              >
                <option value="">— оберіть колонку —</option>
                {sourceColumns.map(c => (
                  <option key={c.id} value={c.id}>{c.displayName}</option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}

      {kind === 'DERIVED' && (
        <FormulaBlockEditor
          mode="numeric"
          value={derivedAst}
          onChange={setDerivedAst}
          columns={[]}
          coefficients={[]}
          reportColumns={referableColumns}
        />
      )}

      {kind === 'CONST' && (
        <div className="flex flex-col gap-1">
          <label className="text-xs text-gray-500">Значення</label>
          <input
            value={constValue}
            onChange={e => setConstValue(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-400"
          />
        </div>
      )}

      <div className="flex justify-end gap-2">
        <button onClick={onCancel} className="text-xs px-3 py-1.5 border border-gray-300 text-gray-600 rounded-md hover:bg-gray-50">
          Скасувати
        </button>
        <button
          onClick={handleSave}
          disabled={saving}
          className="text-xs px-3 py-1.5 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1"
        >
          {saving && <Spinner />}
          Зберегти
        </button>
      </div>
    </div>
  );
}

// ─── Columns Editor ─────────────────────────────────────────────────────────

interface SortableAggColumnRowProps {
  col: AggregateColumnDto;
  onEdit: () => void;
  onDelete: () => void;
}

function SortableAggColumnRow({ col, onEdit, onDelete }: SortableAggColumnRowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: col.id });
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 };
  return (
    <div ref={setNodeRef} style={style} className="flex items-center gap-2 px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm">
      <button {...listeners} {...attributes} className="cursor-grab active:cursor-grabbing text-gray-300 hover:text-gray-500 select-none" title="Перетягнути">⠿</button>
      <span className="flex-1 font-medium text-gray-800 truncate">{col.displayName}</span>
      <span className="text-xs px-1.5 py-0.5 rounded bg-gray-100 text-gray-500 shrink-0">{KIND_LABELS[col.kind]}</span>
      {col.kind === 'AGGREGATE' && col.aggFunc && (
        <span className="text-xs text-gray-400 shrink-0">{AGG_FUNC_LABELS[col.aggFunc]}</span>
      )}
      <button onClick={onEdit} className="text-xs px-2 py-1 rounded border border-gray-200 text-gray-600 hover:bg-gray-50">ред.</button>
      <button onClick={onDelete} className="text-xs px-2 py-1 rounded border border-red-200 text-red-500 hover:bg-red-50">видалити</button>
    </div>
  );
}

interface ColumnsEditorProps {
  report: AggregateReportDto;
  columns: AggregateColumnDto[];
  sourceColumns: ColumnDto[];
  fieldOptions: ColumnOption[];
  packages: PackageDto[];
  loading: boolean;
  onRefresh: () => void;
}

function ColumnsEditor({ report, columns, sourceColumns, fieldOptions, packages, loading, onRefresh }: ColumnsEditorProps) {
  const [localCols, setLocalCols] = useState<AggregateColumnDto[]>(columns);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [addingNew, setAddingNew] = useState(false);
  const [err, setErr] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  useEffect(() => { setLocalCols(columns); }, [columns]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const handleDragEnd = useCallback(async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = localCols.findIndex(c => c.id === active.id);
    const newIndex = localCols.findIndex(c => c.id === over.id);
    const reordered = arrayMove(localCols, oldIndex, newIndex);
    setLocalCols(reordered);
    try {
      await aggregateReportApi.reorderColumns(report.id, {
        items: reordered.map((c, i) => ({ columnId: c.id, newOrder: i + 1 })),
      });
    } catch {
      setErr('Помилка зміни порядку');
      setLocalCols(columns);
    }
  }, [localCols, columns, report.id]);

  const handleDelete = async (cid: string) => {
    setConfirmDelete(null);
    try {
      await aggregateReportApi.deleteColumn(report.id, cid);
      onRefresh();
    } catch {
      setErr('Помилка видалення');
    }
  };

  const handleSaved = () => {
    setEditingId(null);
    setAddingNew(false);
    onRefresh();
  };

  const editingCol = editingId ? localCols.find(c => c.id === editingId) ?? null : null;

  return (
    <div className="flex flex-col gap-4">
      {err && <ErrorBanner msg={err} />}

      {!addingNew && (
        <div>
          <button
            onClick={() => { setEditingId(null); setAddingNew(true); }}
            className="text-sm px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            + Нова колонка
          </button>
        </div>
      )}

      {addingNew && (
        <ColumnEditorForm
          aggregateReportId={report.id}
          column={null}
          siblingColumns={localCols}
          sourceColumns={sourceColumns}
          fieldOptions={fieldOptions}
          packages={packages}
          onSaved={handleSaved}
          onCancel={() => setAddingNew(false)}
        />
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-gray-400"><Spinner /> Завантаження…</div>
      ) : localCols.length === 0 ? (
        <p className="text-sm text-gray-400">Колонок немає</p>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={localCols.map(c => c.id)} strategy={verticalListSortingStrategy}>
            <div className="flex flex-col gap-2">
              {localCols.map(col => (
                <div key={col.id} className="flex flex-col gap-2">
                  <SortableAggColumnRow
                    col={col}
                    onEdit={() => { setAddingNew(false); setEditingId(prev => (prev === col.id ? null : col.id)); }}
                    onDelete={() => setConfirmDelete(col.id)}
                  />
                  {editingCol && editingCol.id === col.id && (
                    <ColumnEditorForm
                      aggregateReportId={report.id}
                      column={editingCol}
                      siblingColumns={localCols}
                      sourceColumns={sourceColumns}
                      fieldOptions={fieldOptions}
                      packages={packages}
                      onSaved={handleSaved}
                      onCancel={() => setEditingId(null)}
                    />
                  )}
                </div>
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}

      {confirmDelete && (
        <ConfirmModal
          message="Видалити колонку?"
          onConfirm={() => handleDelete(confirmDelete)}
          onCancel={() => setConfirmDelete(null)}
          danger
        />
      )}
    </div>
  );
}

// ─── Results Panel ──────────────────────────────────────────────────────────

interface ResultsPanelProps {
  report: AggregateReportDto;
  columns: AggregateColumnDto[];
}

interface AggResultsRangeGate { yearFrom: number; monthFrom: number; yearTo: number; monthTo: number; }
const AGG_RESULTS_LARGE_RANGE_MONTHS = 6;

function aggMonthSpan(g: AggResultsRangeGate): number {
  return (g.yearTo - g.yearFrom) * 12 + (g.monthTo - g.monthFrom) + 1;
}

function ResultsPanel({ report, columns }: ResultsPanelProps) {
  const now = new Date();
  const gateCacheKey = `aggregate-results:${report.id}:gate`;
  const [gate, setGate] = useState<AggResultsRangeGate>(() => getCached<AggResultsRangeGate>(gateCacheKey) ?? {
    yearFrom: now.getFullYear(), monthFrom: now.getMonth() + 1, yearTo: now.getFullYear(), monthTo: now.getMonth() + 1,
  });
  const [calculating, setCalculating] = useState(false);
  const [rows, setRows] = useState<AggregateDisplayRowDto[] | null>(null);
  const [loadingResults, setLoadingResults] = useState(false);
  const [err, setErr] = useState('');

  const aggDataCacheKey = (g: AggResultsRangeGate) =>
    `aggregate-results:${report.id}:data:${g.yearFrom}-${g.monthFrom}_${g.yearTo}-${g.monthTo}`;

  // Show cached results instantly on mount — leaving and returning to this tab doesn't refetch.
  useEffect(() => {
    const cached = getCached<AggregateDisplayRowDto[]>(aggDataCacheKey(gate));
    if (cached) setRows(cached);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchResults = useCallback(async (g: AggResultsRangeGate) => {
    setLoadingResults(true);
    setErr('');
    try {
      const data = await aggregateReportApi.getResults(report.id, g.yearFrom, g.monthFrom, g.yearTo, g.monthTo);
      setRows(data);
      setCached(aggDataCacheKey(g), data);
    } catch (e) {
      setErr(apiErr(e));
    } finally {
      setLoadingResults(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [report.id]);

  const handleCalculate = async () => {
    setCalculating(true);
    setErr('');
    setCached(gateCacheKey, gate);
    try {
      await aggregateReportApi.calculateRange(report.id, gate.yearFrom, gate.monthFrom, gate.yearTo, gate.monthTo);
      await fetchResults(gate);
    } catch (e) {
      setErr(apiErr(e));
    } finally {
      setCalculating(false);
    }
  };

  const handleRefresh = async () => {
    setCached(gateCacheKey, gate);
    await fetchResults(gate);
  };

  const handleExport = () => {
    if (!rows) return;
    const header = ['Група / Рядок', ...columns.map(c => c.displayName)];
    const body = rows.map(r => [
      // Відступ у першому стовпці передає ієрархію в Excel.
      '    '.repeat(r.depth) + r.label,
      ...columns.map(c => cellText(r.columnValues[c.id])),
    ]);
    const ws = XLSX.utils.aoa_to_sheet([header, ...body]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Зведений');
    XLSX.writeFile(wb, `зведений_${gate.yearFrom}_${String(gate.monthFrom).padStart(2, '0')}.xlsx`);
  };

  const span = aggMonthSpan(gate);

  return (
    <div className="flex flex-col gap-4">
      {err && <ErrorBanner msg={err} />}

      <div className="flex items-end gap-3 flex-wrap">
        <div className="flex flex-col gap-1">
          <label className="text-xs text-gray-500">Від (рік)</label>
          <input type="number" value={gate.yearFrom} onChange={e => setGate(g => ({ ...g, yearFrom: Number(e.target.value) }))} min={2000} max={2100}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm w-24 focus:outline-none focus:ring-1 focus:ring-blue-400" />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-gray-500">Від (місяць)</label>
          <input type="number" value={gate.monthFrom} onChange={e => setGate(g => ({ ...g, monthFrom: Number(e.target.value) }))} min={1} max={12}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm w-20 focus:outline-none focus:ring-1 focus:ring-blue-400" />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-gray-500">До (рік)</label>
          <input type="number" value={gate.yearTo} onChange={e => setGate(g => ({ ...g, yearTo: Number(e.target.value) }))} min={2000} max={2100}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm w-24 focus:outline-none focus:ring-1 focus:ring-blue-400" />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-gray-500">До (місяць)</label>
          <input type="number" value={gate.monthTo} onChange={e => setGate(g => ({ ...g, monthTo: Number(e.target.value) }))} min={1} max={12}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm w-20 focus:outline-none focus:ring-1 focus:ring-blue-400" />
        </div>
        <button
          onClick={handleCalculate}
          disabled={calculating || loadingResults}
          className="text-sm px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50 flex items-center gap-1.5"
        >
          {calculating && <Spinner />}
          Розрахувати
        </button>
        {rows && !calculating && (
          <button
            onClick={handleRefresh}
            disabled={loadingResults}
            className="text-sm px-4 py-2 border border-gray-300 text-gray-600 rounded-lg hover:bg-gray-50 disabled:opacity-50"
          >
            Оновити
          </button>
        )}
        {span > AGG_RESULTS_LARGE_RANGE_MONTHS && (
          <span className="text-xs text-amber-600">⚠ Великий діапазон ({span} міс.) — розрахунок і завантаження можуть зайняти час</span>
        )}
      </div>

      {(calculating || loadingResults) && (
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <Spinner /> {calculating ? 'Розраховується…' : 'Завантаження…'}
        </div>
      )}

      {!rows && !calculating && !loadingResults && (
        <p className="text-sm text-gray-400 text-center py-10">Оберіть період і натисніть «Розрахувати»</p>
      )}

      {rows && !calculating && !loadingResults && (
        rows.length === 0 ? (
          <p className="text-sm text-gray-400 text-center py-10">Немає результатів</p>
        ) : (
          <div className="flex flex-col gap-2">
            <div className="flex justify-end">
              <button
                onClick={handleExport}
                className="text-sm px-4 py-2 border border-gray-300 text-gray-600 rounded-lg hover:bg-gray-50"
              >
                Експорт в Excel
              </button>
            </div>
            <div className="border border-gray-200 rounded-xl overflow-auto">
              <table className="w-full text-sm border-collapse">
                <thead className="bg-gray-50 sticky top-0">
                  <tr className="text-left text-xs text-gray-500 uppercase tracking-wider">
                    <th className="px-3 py-2 font-semibold border-b border-gray-200 min-w-64">Група / Рядок</th>
                    {columns.map(c => (
                      <th key={c.id} className="px-3 py-2 font-semibold border-b border-gray-200 text-right whitespace-nowrap">
                        {c.displayName}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <AggregateResultRow key={i} row={r} columns={columns} />
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      )}
    </div>
  );
}

/** Значення комірки як текст (для таблиці та експорту). */
function cellText(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') return JSON.stringify(v);
  if (typeof v === 'number') return String(v);
  return String(v);
}

/** Рядок ієрархічного зведеного звіту: заголовок групи / дані / підсумок / усього. */
function AggregateResultRow({ row, columns }: { row: AggregateDisplayRowDto; columns: AggregateColumnDto[] }) {
  const isGroup = row.type === 'GROUP';
  const isSubtotal = row.type === 'SUBTOTAL';
  const isGrand = row.type === 'GRAND_TOTAL';

  const rowCls = isGroup
    ? 'bg-gray-50 font-semibold text-gray-800'
    : isGrand
    ? 'bg-blue-50 font-semibold text-blue-800 border-t-2 border-blue-200'
    : isSubtotal
    ? 'bg-gray-50/60 font-medium text-gray-700 border-t border-gray-200'
    : 'hover:bg-gray-50 text-gray-700';

  return (
    <tr className={`border-b border-gray-100 last:border-b-0 ${rowCls}`}>
      <td className="px-3 py-1.5 whitespace-nowrap">
        <span style={{ paddingLeft: `${row.depth * 18}px` }}>{row.label}</span>
      </td>
      {columns.map(c => (
        <td key={c.id} className="px-3 py-1.5 text-right whitespace-nowrap tabular-nums">
          {cellText(row.columnValues[c.id])}
        </td>
      ))}
    </tr>
  );
}

// ─── Main Page ──────────────────────────────────────────────────────────────

type MainTab = 'keys' | 'columns' | 'results';

interface CreateAggregateReportModalProps {
  templates: TemplateDto[];
  onClose: () => void;
  onCreate: (name: string, sourceTemplateId: string) => Promise<void>;
}

function CreateAggregateReportModal({ templates, onClose, onCreate }: CreateAggregateReportModalProps) {
  const [name, setName] = useState('');
  const [sourceTemplateId, setSourceTemplateId] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  const handleSubmit = async () => {
    if (!name.trim()) { setErr('Назва обов\'язкова'); return; }
    if (!sourceTemplateId) { setErr('Оберіть звіт-джерело'); return; }
    setSaving(true);
    setErr('');
    try {
      await onCreate(name.trim(), sourceTemplateId);
      onClose();
    } catch (e) {
      setErr(apiErr(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl shadow-xl p-6 w-full max-w-md flex flex-col gap-4">
        <h3 className="text-base font-semibold text-gray-800">Новий зведений звіт</h3>
        {err && <ErrorBanner msg={err} />}
        <div className="flex flex-col gap-1">
          <label className="text-xs text-gray-500">Назва</label>
          <input
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="Напр.: Зведення по лікарях"
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-400"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-gray-500">Звіт-джерело (по випадках)</label>
          <select
            value={sourceTemplateId}
            onChange={e => setSourceTemplateId(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-400"
          >
            <option value="">— оберіть звіт —</option>
            {templates.map(t => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <button onClick={onClose} className="text-sm px-4 py-2 border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50">
            Скасувати
          </button>
          <button
            onClick={handleSubmit}
            disabled={saving}
            className="text-sm px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1.5"
          >
            {saving && <Spinner />}
            Створити
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AggregateReportPage() {
  const [fieldOptions, setFieldOptions] = useState<ColumnOption[]>([]);
  useEffect(() => {
    getDictionary()
      .then(({ data }) => setFieldOptions(data.map(d => ({ key: d.systemKey, label: d.shortName, source: fieldSource(d.systemKey) || undefined }))))
      .catch(() => {/* non-critical */});
  }, []);

  const [templates, setTemplates] = useState<TemplateDto[]>([]);
  useEffect(() => {
    reportConstructorApi.getAll().then(setTemplates).catch(() => {});
  }, []);

  const [packages, setPackages] = useState<PackageDto[]>([]);
  useEffect(() => {
    getPackages().then(({ data }) => setPackages(data)).catch(() => {});
  }, []);

  const [reports, setReports] = useState<AggregateReportDto[]>([]);
  const [reportsLoading, setReportsLoading] = useState(true);
  const [reportsErr, setReportsErr] = useState('');

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = reports.find(r => r.id === selectedId) ?? null;

  const [columns, setColumns] = useState<AggregateColumnDto[]>([]);
  const [columnsLoading, setColumnsLoading] = useState(false);
  const [sourceColumns, setSourceColumns] = useState<ColumnDto[]>([]);

  const [tab, setTab] = useState<MainTab>(() => {
    const s = localStorage.getItem('aggregate_tab');
    return (s === 'keys' || s === 'columns' || s === 'results') ? s : 'keys';
  });
  const switchTab = (t: MainTab) => { setTab(t); localStorage.setItem('aggregate_tab', t); };

  const [sidebarOpen, setSidebarOpen] = useState(() => localStorage.getItem('aggregate_sidebar') !== 'closed');
  const toggleSidebar = () => {
    const next = !sidebarOpen;
    setSidebarOpen(next);
    localStorage.setItem('aggregate_sidebar', next ? 'open' : 'closed');
  };

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showRenamePrompt, setShowRenamePrompt] = useState(false);
  const [reportErr, setReportErr] = useState('');

  const loadReports = useCallback(async () => {
    setReportsLoading(true);
    setReportsErr('');
    try {
      const data = await aggregateReportApi.getAll();
      setReports(data);
      setSelectedId(prev => (prev && data.find(r => r.id === prev) ? prev : data[0]?.id ?? null));
    } catch {
      setReportsErr('Помилка завантаження звітів');
    } finally {
      setReportsLoading(false);
    }
  }, []);

  useEffect(() => { loadReports(); }, [loadReports]);

  const loadColumns = useCallback(async (id: string) => {
    setColumnsLoading(true);
    try {
      const data = await aggregateReportApi.getColumns(id);
      setColumns(data);
    } catch {
      setColumns([]);
    } finally {
      setColumnsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!selected) { setColumns([]); setSourceColumns([]); return; }
    loadColumns(selected.id);
    reportConstructorApi.getColumns(selected.sourceTemplateId).then(setSourceColumns).catch(() => setSourceColumns([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  const handleCreate = async (name: string, sourceTemplateId: string) => {
    const created = await aggregateReportApi.create({ name, sourceTemplateId });
    await loadReports();
    setSelectedId(created.id);
  };

  const handleDelete = async () => {
    if (!selected) return;
    setShowDeleteConfirm(false);
    setReportErr('');
    try {
      await aggregateReportApi.delete(selected.id);
      setSelectedId(null);
      await loadReports();
    } catch {
      setReportErr('Помилка видалення');
    }
  };

  const handleRename = async (name: string) => {
    if (!selected) return;
    setShowRenamePrompt(false);
    setReportErr('');
    try {
      const updated = await aggregateReportApi.update(selected.id, { name });
      setReports(prev => prev.map(r => (r.id === updated.id ? updated : r)));
    } catch {
      setReportErr('Помилка перейменування');
    }
  };

  const tabs: { id: MainTab; label: string }[] = [
    { id: 'keys', label: 'Ключі групування' },
    { id: 'columns', label: 'Колонки' },
    { id: 'results', label: 'Результати' },
  ];

  return (
    <div className="h-screen flex flex-col bg-gray-50">
      <NavBar />
      <div className="bg-white border-b border-gray-200 px-5 py-4 flex items-center gap-4 shrink-0">
        <h1 className="text-lg font-semibold text-gray-800">Зведені звіти</h1>
      </div>

      <div className="flex flex-1 min-h-0">
        {sidebarOpen ? (
          <aside className="w-64 shrink-0 bg-white border-r border-gray-200 flex flex-col">
            <div className="flex items-center justify-between px-3 py-2 border-b border-gray-100 shrink-0">
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Звіти</span>
              <button onClick={toggleSidebar} className="text-gray-400 hover:text-gray-600 text-sm px-1" title="Згорнути">‹</button>
            </div>
            <div className="px-3 pt-3 pb-2 shrink-0">
              <button
                onClick={() => setShowCreateModal(true)}
                className="w-full text-sm bg-blue-600 hover:bg-blue-700 text-white font-medium py-1.5 rounded-lg transition-colors"
              >
                + Новий зведений звіт
              </button>
            </div>
            <hr className="border-gray-200" />

            {reportsErr && <div className="px-3 py-2 shrink-0"><ErrorBanner msg={reportsErr} /></div>}

            {reportsLoading ? (
              <div className="flex items-center gap-2 px-4 py-3 text-sm text-gray-400"><Spinner /> Завантаження…</div>
            ) : (
              <ul className="flex-1 overflow-y-auto py-1">
                {reports.length === 0 && <li className="px-4 py-3 text-sm text-gray-400 italic">Немає звітів</li>}
                {reports.map(r => (
                  <li key={r.id}>
                    <button
                      onClick={() => setSelectedId(r.id)}
                      className={`w-full text-left px-4 py-2.5 text-sm flex flex-col gap-0.5 transition-colors ${
                        selectedId === r.id ? 'bg-blue-50 text-blue-700 font-medium border-r-2 border-blue-600' : 'text-gray-700 hover:bg-gray-50'
                      }`}
                    >
                      <span className="truncate">{r.name}</span>
                      <span className="text-[11px] text-gray-400 truncate font-normal">джерело: {r.sourceTemplateName ?? '—'}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </aside>
        ) : (
          <div className="w-9 shrink-0 bg-white border-r border-gray-200 flex flex-col items-center pt-3">
            <button onClick={toggleSidebar} className="text-gray-400 hover:text-gray-600 text-sm px-1" title="Розгорнути">›</button>
          </div>
        )}

        <main className="flex-1 overflow-y-auto px-6 py-5 flex flex-col gap-4">
          {!selected ? (
            <div className="flex flex-col items-center justify-center flex-1 text-gray-400 gap-2">
              <p className="text-sm">Виберіть звіт або створіть новий</p>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3 flex-wrap">
                <h2 className="text-base font-semibold text-gray-800">{selected.name}</h2>
                <span className="text-xs px-2 py-0.5 bg-gray-50 text-gray-500 border border-gray-200 rounded-full">
                  джерело: {selected.sourceTemplateName ?? '—'}
                </span>
                <div className="flex-1" />
                <button onClick={() => setShowRenamePrompt(true)} className="text-xs px-3 py-1 border border-gray-300 text-gray-600 rounded-lg hover:bg-gray-50">
                  Перейменувати
                </button>
                <button onClick={() => setShowDeleteConfirm(true)} className="text-xs px-3 py-1.5 border border-red-200 text-red-500 rounded-lg hover:bg-red-50">
                  Видалити
                </button>
              </div>

              {reportErr && <ErrorBanner msg={reportErr} />}

              <div className="border-b border-gray-200 flex gap-1">
                {tabs.map(t => (
                  <button
                    key={t.id}
                    onClick={() => switchTab(t.id)}
                    className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                      tab === t.id ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {tab === 'keys' && <GroupKeysEditor report={selected} fieldOptions={fieldOptions} />}
              {tab === 'columns' && (
                <ColumnsEditor
                  report={selected}
                  columns={columns}
                  sourceColumns={sourceColumns}
                  fieldOptions={fieldOptions}
                  packages={packages}
                  loading={columnsLoading}
                  onRefresh={() => loadColumns(selected.id)}
                />
              )}
              {tab === 'results' && <ResultsPanel report={selected} columns={columns} />}
            </>
          )}
        </main>
      </div>

      {showCreateModal && (
        <CreateAggregateReportModal templates={templates} onClose={() => setShowCreateModal(false)} onCreate={handleCreate} />
      )}

      {showDeleteConfirm && selected && (
        <ConfirmModal
          message={`Видалити зведений звіт «${selected.name}»?`}
          onConfirm={handleDelete}
          onCancel={() => setShowDeleteConfirm(false)}
          danger
        />
      )}

      {showRenamePrompt && (
        <PromptModal
          title="Нова назва звіту"
          placeholder="введіть назву"
          onConfirm={handleRename}
          onCancel={() => setShowRenamePrompt(false)}
        />
      )}
    </div>
  );
}
