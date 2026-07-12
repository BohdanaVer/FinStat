import { useState, useEffect, useCallback, useMemo, createContext, useContext } from 'react';
import NavBar from '../components/NavBar';
import { ConfirmModal, PromptModal } from '../components/dialogs';
import FormulaBlockEditor from '../components/formula/FormulaBlockEditor';
import { normalizeAst, toApiAst, isComplete, type Slot } from '../components/formula/ast';
import type { ReportColumnOption } from '../components/formula/labels';
import { coefficientsApi, type CoefficientDefinitionDto } from '../api/coefficients';
import DataGrid from '../components/datagrid/DataGrid';
import type { DataGridColumn } from '../components/datagrid/types';
import { getCached, setCached } from '../utils/tableCache';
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
import { reportConstructorApi } from '../api/reportConstructor';
import { getDictionary } from '../api/import';
import { apiErr } from '../utils/apiError';
import { getPackages, type PackageDto } from '../api/packages';
import { fieldSource, BOOLEAN_FIELDS } from '../utils/fieldSource';
import type {
  TemplateDto,
  ColumnDto,
  RemarkDto,
  RemarkConditionDto,
  CalculatedRowDto,
  FormulaPeriodDto,
} from '../api/reportConstructor';

// ─── field / variable context ─────────────────────────────────────────────────

interface FieldOption { key: string; label: string; source?: string; }

const FieldsCtx = createContext<FieldOption[]>([]);
const PackagesCtx = createContext<PackageDto[]>([]);

// Column options for the block editor, derived from the dictionary fields.
// `source` (розшифровка / звіт / перерахунок) is shown in the insert menu, not in the block itself.
function useColumnOptions() {
  const fields = useContext(FieldsCtx);
  return useMemo(() => fields.map(f => ({ key: f.key, label: f.label, source: f.source, boolean: BOOLEAN_FIELDS.has(f.key) })), [fields]);
}

// Coefficients of the selected package — the block editor's coefficient palette.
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

const COLUMN_TYPE_LABELS: Record<'RAW_DECODING' | 'RAW_REPORT' | 'CALCULATED', string> = {
  RAW_DECODING: 'Дані розшифровки',
  RAW_REPORT:   'Дані звіту',
  CALCULATED:   'Розрахункова',
};

// ─── tiny helpers ────────────────────────────────────────────────────────────

function Spinner() {
  return (
    <svg
      className="animate-spin h-4 w-4 text-blue-500"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
    >
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
      />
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

// ─── SourceKeyField ───────────────────────────────────────────────────────────

interface SourceKeyFieldProps { value: string; onChange: (v: string) => void; }

function SourceKeyField({ value, onChange }: SourceKeyFieldProps) {
  const fields = useContext(FieldsCtx);
  const isKnown = fields.some(f => f.key === value);
  const [custom, setCustom] = useState(!!value && !isKnown);

  const handleSelect = (v: string) => {
    if (v === '__custom__') { setCustom(true); onChange(''); }
    else { setCustom(false); onChange(v); }
  };

  return (
    <div className="flex flex-col gap-1.5">
      <select
        value={custom ? '__custom__' : (value || '')}
        onChange={e => handleSelect(e.target.value)}
        className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-400"
      >
        <option value="">— вибрати поле —</option>
        {fields.map(f => (
          <option key={f.key} value={f.key}>{f.label}</option>
        ))}
        <option value="__custom__">інше (ввести вручну)…</option>
      </select>
      {custom && (
        <input
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder="ключ поля з dynamic_data"
          className="border border-gray-300 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:ring-1 focus:ring-blue-400"
        />
      )}
    </div>
  );
}

// ─── drag-handle sortable column row ─────────────────────────────────────────

interface SortableColumnRowProps {
  col: ColumnDto;
  onEdit: (col: ColumnDto) => void;
  onDelete: (id: string) => void;
  onFormula: (col: ColumnDto) => void;
}

function SortableColumnRow({ col, onEdit, onDelete, onFormula }: SortableColumnRowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: col.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="flex items-center gap-2 px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm"
    >
      {/* drag handle */}
      <button
        {...listeners}
        {...attributes}
        className="cursor-grab active:cursor-grabbing text-gray-300 hover:text-gray-500 select-none"
        title="Перетягнути"
      >
        ⠿
      </button>

      <span className="flex-1 font-medium text-gray-800 truncate">{col.displayName}</span>

      {col.hidden && (
        <span className="text-xs px-1.5 py-0.5 rounded bg-cyan-50 text-cyan-600 border border-cyan-200 shrink-0" title="Проміжна: не виводиться у звіт">
          проміжна
        </span>
      )}

      <span className="text-xs px-1.5 py-0.5 rounded bg-gray-100 text-gray-500 shrink-0">
        {COLUMN_TYPE_LABELS[col.columnType] ?? col.columnType}
      </span>

      {col.sourceKey && (
        <span className="text-xs text-gray-400 font-mono shrink-0">{col.sourceKey}</span>
      )}

      {col.columnType === 'CALCULATED' && (
        <button
          onClick={() => onFormula(col)}
          className="text-xs px-2 py-1 rounded border border-indigo-200 text-indigo-600 hover:bg-indigo-50"
        >
          формула
        </button>
      )}

      <button
        onClick={() => onEdit(col)}
        className="text-xs px-2 py-1 rounded border border-gray-200 text-gray-600 hover:bg-gray-50"
      >
        ред.
      </button>

      <button
        onClick={() => onDelete(col.id)}
        className="text-xs px-2 py-1 rounded border border-red-200 text-red-500 hover:bg-red-50"
      >
        видалити
      </button>
    </div>
  );
}

// ─── Add Column Modal ─────────────────────────────────────────────────────────

interface AddColumnModalProps {
  onClose: () => void;
  onSave: (displayName: string, columnType: ColumnDto['columnType'], sourceKey: string, hidden: boolean) => Promise<void>;
}

function AddColumnModal({ onClose, onSave }: AddColumnModalProps) {
  const [displayName, setDisplayName] = useState('');
  const [columnType, setColumnType] = useState<ColumnDto['columnType']>('RAW_DECODING');
  const [sourceKey, setSourceKey] = useState('');
  const [hidden, setHidden] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  const handleSubmit = async () => {
    if (!displayName.trim()) { setErr('Назва обов\'язкова'); return; }
    setSaving(true);
    setErr('');
    try {
      await onSave(displayName.trim(), columnType, sourceKey.trim(), columnType === 'CALCULATED' && hidden);
      onClose();
    } catch {
      setErr('Помилка збереження');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl shadow-xl p-6 w-full max-w-md flex flex-col gap-4">
        <h3 className="text-base font-semibold text-gray-800">Нова колонка</h3>

        {err && <ErrorBanner msg={err} />}

        <div className="flex flex-col gap-1">
          <label className="text-xs text-gray-500">Назва</label>
          <input
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-400"
            value={displayName}
            onChange={e => setDisplayName(e.target.value)}
            placeholder="Наприклад: Пацієнт"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs text-gray-500">Тип</label>
          <select
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-400"
            value={columnType}
            onChange={e => setColumnType(e.target.value as ColumnDto['columnType'])}
          >
            {(Object.entries(COLUMN_TYPE_LABELS) as [ColumnDto['columnType'], string][]).map(([val, label]) => (
              <option key={val} value={val}>{label}</option>
            ))}
          </select>
        </div>

        {columnType !== 'CALCULATED' && (
          <div className="flex flex-col gap-1">
            <label className="text-xs text-gray-500">Поле даних</label>
            <SourceKeyField value={sourceKey} onChange={setSourceKey} />
          </div>
        )}

        {columnType === 'CALCULATED' && (
          <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
            <input type="checkbox" checked={hidden} onChange={e => setHidden(e.target.checked)} className="rounded" />
            Проміжна (не виводити у звіт, лише для обрахунків інших колонок)
          </label>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            onClick={onClose}
            className="text-sm px-4 py-2 border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50"
          >
            Скасувати
          </button>
          <button
            onClick={handleSubmit}
            disabled={saving}
            className="text-sm px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1.5"
          >
            {saving && <Spinner />}
            Додати
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Edit Column Inline ───────────────────────────────────────────────────────

interface EditColumnFormProps {
  col: ColumnDto;
  onSave: (displayName: string, sourceKey: string, hidden: boolean) => Promise<void>;
  onCancel: () => void;
}

function EditColumnForm({ col, onSave, onCancel }: EditColumnFormProps) {
  const [displayName, setDisplayName] = useState(col.displayName);
  const [sourceKey, setSourceKey] = useState(col.sourceKey ?? '');
  const [hidden, setHidden] = useState(col.hidden);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  const handleSubmit = async () => {
    if (!displayName.trim()) { setErr('Назва обов\'язкова'); return; }
    setSaving(true);
    setErr('');
    try {
      await onSave(displayName.trim(), sourceKey.trim(), hidden);
      onCancel();
    } catch {
      setErr('Помилка збереження');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-2 px-3 py-3 bg-blue-50 border border-blue-200 rounded-lg">
      {err && <ErrorBanner msg={err} />}
      <div className="flex gap-2 items-center">
        <input
          className="border border-gray-300 rounded-md px-2 py-1 text-sm flex-1 focus:outline-none focus:ring-1 focus:ring-blue-400"
          value={displayName}
          onChange={e => setDisplayName(e.target.value)}
          placeholder="Назва"
        />
        {col.columnType !== 'CALCULATED' && (
          <div className="w-56">
            <SourceKeyField value={sourceKey} onChange={setSourceKey} />
          </div>
        )}
        {col.columnType === 'CALCULATED' && (
          <label className="flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer whitespace-nowrap" title="Не виводити у звіт; лише для обрахунків інших колонок">
            <input type="checkbox" checked={hidden} onChange={e => setHidden(e.target.checked)} className="rounded" />
            проміжна
          </label>
        )}
        <button
          onClick={handleSubmit}
          disabled={saving}
          className="text-xs px-3 py-1.5 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1"
        >
          {saving && <Spinner />}
          Зберегти
        </button>
        <button
          onClick={onCancel}
          className="text-xs px-3 py-1.5 border border-gray-300 rounded-md text-gray-600 hover:bg-white"
        >
          Скасувати
        </button>
      </div>
    </div>
  );
}

// ─── Formula Period Row ───────────────────────────────────────────────────────

interface FormulaPeriodRowProps {
  period: Partial<FormulaPeriodDto> & { _key: string };
  templateId: string;
  columnId: string;
  reportColumns: ReportColumnOption[];
  onSaved: () => void;
  onCancel?: () => void;
}

function FormulaPeriodRow({ period, templateId, columnId, reportColumns, onSaved, onCancel }: FormulaPeriodRowProps) {
  const packages = useContext(PackagesCtx);
  const columns = useColumnOptions();
  const [packageCode, setPackageCode] = useState(period.packageCode ?? '');
  const [validFrom, setValidFrom] = useState(period.validFrom ?? '');
  const [validTo, setValidTo] = useState(period.validTo ?? '');
  const [ast, setAst] = useState<Slot>(() => normalizeAst(period.formulaAst));
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const { coeffs, loading } = usePackageCoefficients(packageCode);

  const handleSave = async () => {
    if (!packageCode.trim()) { setErr('Оберіть пакет'); return; }
    if (!validFrom.trim()) { setErr('Вкажіть місяць початку дії (РРРР-ММ)'); return; }
    if (!isComplete(ast)) { setErr('Заповніть усі частини формули'); return; }
    setSaving(true);
    setErr('');
    try {
      await reportConstructorApi.saveFormula(templateId, columnId, {
        packageCode: packageCode.trim(),
        validFrom: validFrom.trim(),
        validTo: validTo.trim() || undefined,
        formulaAst: toApiAst(ast),
      });
      onSaved();
    } catch (e) {
      setErr(apiErr(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-2 p-3 border border-indigo-200 rounded-lg bg-white">
      {err && <ErrorBanner msg={err} />}
      <div className="flex gap-2 flex-wrap">
        <select
          className="border border-gray-300 rounded-md px-2 py-1 text-xs w-44 focus:outline-none focus:ring-1 focus:ring-blue-400"
          value={packageCode}
          onChange={e => setPackageCode(e.target.value)}
        >
          <option value="">— пакет —</option>
          {packages.map(p => (
            <option key={p.id} value={p.code}>{p.name ?? p.code}</option>
          ))}
        </select>
        <div className="flex flex-col gap-0.5">
          <label className="text-xs text-gray-600">Дійсно з (РРРР-ММ) *</label>
          <input
            type="text"
            required
            pattern="\d{4}-\d{2}"
            placeholder="2025-01"
            className="border border-gray-300 rounded-md px-2 py-1 text-xs w-28 focus:outline-none focus:ring-1 focus:ring-blue-400"
            value={validFrom}
            onChange={e => setValidFrom(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-0.5">
          <label className="text-xs text-gray-600">Дійсно по (РРРР-ММ)</label>
          <input
            type="text"
            pattern="\d{4}-\d{2}"
            placeholder="2027-12"
            className="border border-gray-300 rounded-md px-2 py-1 text-xs w-28 focus:outline-none focus:ring-1 focus:ring-blue-400"
            value={validTo}
            onChange={e => setValidTo(e.target.value)}
          />
        </div>
      </div>
      <FormulaBlockEditor
        mode="numeric"
        value={ast}
        onChange={setAst}
        columns={columns}
        coefficients={coeffs}
        reportColumns={reportColumns}
        coeffsLoading={loading}
      />
      <div className="flex justify-end gap-2">
        {onCancel && (
          <button
            onClick={onCancel}
            className="text-xs px-3 py-1.5 border border-gray-300 text-gray-600 rounded-md hover:bg-gray-50"
          >
            Скасувати
          </button>
        )}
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

// ─── Formula Panel ────────────────────────────────────────────────────────────

interface FormulaPanelProps {
  col: ColumnDto;
  templateId: string;
  reportColumns: ReportColumnOption[];
  onClose: () => void;
  onRefreshColumns: () => void;
}

function FormulaPanel({ col, templateId, reportColumns, onClose, onRefreshColumns }: FormulaPanelProps) {
  const packages = useContext(PackagesCtx);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [addingNew, setAddingNew] = useState(false);
  const [deleteErr, setDeleteErr] = useState('');

  // ── filters ──────────────────────────────────────────────────────────────────
  const [filterPkg, setFilterPkg] = useState('');
  const [filterPeriod, setFilterPeriod] = useState('');
  const [onlyActive, setOnlyActive] = useState(false);

  const visiblePeriods = col.formulaPeriods.filter(p => {
    if (filterPkg && p.packageCode !== filterPkg) return false;
    if (onlyActive && filterPeriod) {
      if (p.validFrom > filterPeriod) return false;
      if (p.validTo && p.validTo < filterPeriod) return false;
    }
    return true;
  });

  // Unique packages present in this column's formula periods
  const presentPackages = Array.from(new Set(col.formulaPeriods.map(p => p.packageCode)));

  // ── helpers ───────────────────────────────────────────────────────────────────
  const handleSaved = () => {
    setEditingId(null);
    setAddingNew(false);
    onRefreshColumns();
  };

  const handleDelete = async (periodId: string) => {
    setDeleteErr('');
    try {
      await reportConstructorApi.deleteFormulaPeriod(templateId, col.id, periodId);
      onRefreshColumns();
    } catch (e) {
      setDeleteErr(apiErr(e));
    }
  };

  const openEdit = (id: string) => {
    setAddingNew(false);
    setEditingId(prev => (prev === id ? null : id));
  };

  const getPkgName = (code: string) => packages.find(p => p.code === code)?.name ?? code;

  return (
    <div className="flex flex-col gap-3 p-4 bg-indigo-50 border border-indigo-200 rounded-xl mt-2">
      {/* header */}
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-indigo-800">
          Формули: {col.displayName}
        </span>
        <button onClick={onClose} className="text-xs text-indigo-500 hover:text-indigo-700">
          закрити ✕
        </button>
      </div>

      {/* filters */}
      <div className="flex items-center gap-3 flex-wrap">
        <select
          value={filterPkg}
          onChange={e => { setFilterPkg(e.target.value); setEditingId(null); }}
          className="border border-gray-300 rounded-md px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-400"
        >
          <option value="">— усі пакети —</option>
          {presentPackages.map(code => (
            <option key={code} value={code}>{getPkgName(code)}</option>
          ))}
        </select>
        <input
          type="text"
          pattern="\d{4}-\d{2}"
          placeholder="РРРР-ММ"
          value={filterPeriod}
          onChange={e => setFilterPeriod(e.target.value)}
          className="border border-gray-300 rounded-md px-2 py-1 text-xs w-24 focus:outline-none focus:ring-1 focus:ring-indigo-400"
        />
        <label className="flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={onlyActive}
            onChange={e => setOnlyActive(e.target.checked)}
            className="rounded"
          />
          лише актуальні
        </label>
        {(filterPkg || (onlyActive && filterPeriod)) && (
          <span className="text-xs text-indigo-500">
            {visiblePeriods.length} з {col.formulaPeriods.length}
          </span>
        )}
      </div>

      {deleteErr && <ErrorBanner msg={deleteErr} />}

      {col.formulaPeriods.length === 0 && !addingNew && (
        <p className="text-xs text-gray-400">Немає формул. Натисніть &ldquo;+ Нова формула&rdquo;</p>
      )}

      {col.formulaPeriods.length > 0 && visiblePeriods.length === 0 && (
        <p className="text-xs text-gray-400 italic">Жодна формула не відповідає фільтру</p>
      )}

      <div className="flex flex-col gap-2">
        {visiblePeriods.map(p =>
          editingId === p.id ? (
            <FormulaPeriodRow
              key={p.id}
              period={{ ...p, _key: p.id }}
              templateId={templateId}
              columnId={col.id}
              reportColumns={reportColumns}
              onSaved={handleSaved}
              onCancel={() => setEditingId(null)}
            />
          ) : (
            <div
              key={p.id}
              className="flex items-center gap-2 px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs"
            >
              <span className="font-medium text-gray-700 shrink-0">{getPkgName(p.packageCode)}</span>
              <span className="text-gray-400 shrink-0">{p.validFrom} → {p.validTo ?? '∞'}</span>
              <span className="font-mono text-gray-400 truncate flex-1 min-w-0">{p.formulaExpression}</span>
              <button
                onClick={() => openEdit(p.id)}
                className="shrink-0 text-xs px-2 py-1 border border-gray-200 text-gray-600 rounded hover:bg-gray-50"
              >
                ред.
              </button>
              <button
                onClick={() => handleDelete(p.id)}
                className="shrink-0 text-xs px-2 py-1 border border-red-200 text-red-500 rounded hover:bg-red-50"
              >
                ✕
              </button>
            </div>
          )
        )}
      </div>

      {addingNew && (
        <FormulaPeriodRow
          period={{ _key: 'new', packageCode: filterPkg, validFrom: '', validTo: null, formulaExpression: '', formulaAst: {} }}
          templateId={templateId}
          columnId={col.id}
          reportColumns={reportColumns}
          onSaved={handleSaved}
          onCancel={() => setAddingNew(false)}
        />
      )}

      {!addingNew && (
        <button
          onClick={() => { setEditingId(null); setAddingNew(true); }}
          className="self-start text-xs px-3 py-1.5 border border-indigo-300 text-indigo-700 rounded-md hover:bg-indigo-100"
        >
          + Нова формула
        </button>
      )}
    </div>
  );
}

// ─── Columns Tab ──────────────────────────────────────────────────────────────

interface ColumnsTabProps {
  templateId: string;
  columns: ColumnDto[];
  loading: boolean;
  onRefresh: () => void;
}

function ColumnsTab({ templateId, columns, loading, onRefresh }: ColumnsTabProps) {
  const [localCols, setLocalCols] = useState<ColumnDto[]>(columns);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formulaColId, setFormulaColId] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  useEffect(() => {
    setLocalCols(columns);
  }, [columns]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const handleDragEnd = useCallback(
    async (event: DragEndEvent) => {
      const { active, over } = event;
      if (!over || active.id === over.id) return;

      const oldIndex = localCols.findIndex(c => c.id === active.id);
      const newIndex = localCols.findIndex(c => c.id === over.id);
      const reordered = arrayMove(localCols, oldIndex, newIndex);
      setLocalCols(reordered);

      try {
        await reportConstructorApi.reorderColumns(templateId, {
          items: reordered.map((c, i) => ({ columnId: c.id, newOrder: i + 1 })),
        });
      } catch {
        setErr('Помилка зміни порядку');
        setLocalCols(columns);
      }
    },
    [localCols, columns, templateId]
  );

  const handleAddColumn = async (
    displayName: string,
    columnType: ColumnDto['columnType'],
    sourceKey: string,
    hidden: boolean
  ) => {
    await reportConstructorApi.addColumn(templateId, {
      displayName,
      columnType,
      sourceKey: sourceKey || undefined,
      hidden,
    });
    onRefresh();
  };

  const handleEditSave = async (col: ColumnDto, displayName: string, sourceKey: string, hidden: boolean) => {
    await reportConstructorApi.updateColumn(templateId, col.id, {
      displayName,
      sourceKey: sourceKey || undefined,
      hidden,
    });
    onRefresh();
  };

  const handleDelete = (cid: string) => {
    setConfirmDelete(cid);
  };

  const doDeleteColumn = async (cid: string) => {
    setConfirmDelete(null);
    try {
      await reportConstructorApi.deleteColumn(templateId, cid);
      onRefresh();
    } catch {
      setErr('Помилка видалення');
    }
  };

  const formulaCol = formulaColId ? localCols.find(c => c.id === formulaColId) : null;

  return (
    <div className="flex flex-col gap-4">
      {err && <ErrorBanner msg={err} />}

      <div>
        <button
          onClick={() => setShowAddModal(true)}
          className="text-sm px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
        >
          + Нова колонка
        </button>
      </div>

      {/* fixed system columns */}
      <div className="flex flex-col gap-1">
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">Системні (незмінні)</p>
        {[
          { label: 'ID ЕМЗ',   key: 'id_emz' },
          { label: 'Лікар',    key: 'doctor_name' },
          { label: 'Пакет',    key: 'package_code' },
        ].map(s => (
          <div key={s.key} className="flex items-center gap-2 px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-500">
            <span className="text-gray-300 select-none">⠿</span>
            <span className="flex-1 font-medium">{s.label}</span>
            <span className="text-xs px-1.5 py-0.5 rounded bg-gray-100 text-gray-400 font-mono shrink-0">{s.key}</span>
            <span className="text-xs text-gray-300 italic shrink-0">системна</span>
          </div>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-gray-400">
          <Spinner /> Завантаження…
        </div>
      ) : localCols.length === 0 ? (
        <p className="text-sm text-gray-400 mt-1">Користувацьких колонок немає</p>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={localCols.map(c => c.id)} strategy={verticalListSortingStrategy}>
            <div className="flex flex-col gap-2">
              {localCols.map(col => (
                <div key={col.id}>
                  {editingId === col.id ? (
                    <EditColumnForm
                      col={col}
                      onSave={(dn, sk, hd) => handleEditSave(col, dn, sk, hd)}
                      onCancel={() => setEditingId(null)}
                    />
                  ) : (
                    <SortableColumnRow
                      col={col}
                      onEdit={c => setEditingId(c.id)}
                      onDelete={handleDelete}
                      onFormula={c => setFormulaColId(prev => (prev === c.id ? null : c.id))}
                    />
                  )}
                  {formulaCol && formulaCol.id === col.id && (
                    <FormulaPanel
                      key={formulaCol.id}
                      col={formulaCol}
                      templateId={templateId}
                      reportColumns={localCols
                        .filter(c => c.columnType === 'CALCULATED' && c.id !== formulaCol.id)
                        .map(c => ({ id: c.id, displayName: c.displayName }))}
                      onClose={() => setFormulaColId(null)}
                      onRefreshColumns={onRefresh}
                    />
                  )}
                </div>
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}

      {showAddModal && (
        <AddColumnModal onClose={() => setShowAddModal(false)} onSave={handleAddColumn} />
      )}

      {confirmDelete && (
        <ConfirmModal
          message="Видалити колонку?"
          onConfirm={() => doDeleteColumn(confirmDelete)}
          onCancel={() => setConfirmDelete(null)}
          danger
        />
      )}
    </div>
  );
}

// ─── Remark Condition Row ─────────────────────────────────────────────────────

interface RemarkConditionRowProps {
  condition: Partial<RemarkConditionDto> & { _key: string };
  templateId: string;
  remarkId: string;
  onSaved: () => void;
}

function RemarkConditionRow({ condition, templateId, remarkId, onSaved }: RemarkConditionRowProps) {
  const packages = useContext(PackagesCtx);
  const columns = useColumnOptions();
  const [packageCode, setPackageCode] = useState(condition.packageCode ?? '');
  const [ast, setAst] = useState<Slot>(() => normalizeAst(condition.conditionAst ?? undefined));
  const [neverAppears, setNeverAppears] = useState(condition.neverAppears ?? false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const { coeffs, loading } = usePackageCoefficients(packageCode);

  const handleSave = async () => {
    if (!packageCode.trim()) { setErr('Оберіть пакет'); return; }
    if (!neverAppears && !isComplete(ast)) { setErr('Заповніть умову або оберіть «ніколи»'); return; }
    setSaving(true);
    setErr('');
    try {
      await reportConstructorApi.saveRemarkCondition(templateId, remarkId, packageCode.trim(), {
        neverAppears,
        conditionAst: neverAppears ? undefined : toApiAst(ast),
      });
      onSaved();
    } catch (e) {
      setErr(apiErr(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-2 pl-4 py-2 border-l-2 border-gray-200">
      {err && <ErrorBanner msg={err} />}
      <div className="flex gap-2 items-center flex-wrap">
        <select
          className="border border-gray-300 rounded-md px-2 py-1 text-xs w-44 focus:outline-none focus:ring-1 focus:ring-blue-400"
          value={packageCode}
          onChange={e => setPackageCode(e.target.value)}
        >
          <option value="">— пакет —</option>
          {packages.map(p => (
            <option key={p.id} value={p.code}>{p.name ?? p.code}</option>
          ))}
        </select>
        <label className="flex items-center gap-1 text-xs text-gray-600 cursor-pointer">
          <input
            type="checkbox"
            checked={neverAppears}
            onChange={e => setNeverAppears(e.target.checked)}
            className="rounded"
          />
          ніколи не з'являється
        </label>
        <div className="flex-1" />
        <button
          onClick={handleSave}
          disabled={saving}
          className="text-xs px-3 py-1.5 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1"
        >
          {saving && <Spinner />}
          зберегти
        </button>
      </div>
      {!neverAppears && (
        <FormulaBlockEditor
          mode="boolean"
          value={ast}
          onChange={setAst}
          columns={columns}
          coefficients={coeffs}
          coeffsLoading={loading}
        />
      )}
    </div>
  );
}

// ─── Remark Item ──────────────────────────────────────────────────────────────

interface RemarkItemProps {
  remark: RemarkDto;
  templateId: string;
  onDelete: (rid: string) => void;
  onRefresh: () => void;
}

function RemarkItem({ remark, templateId, onDelete, onRefresh }: RemarkItemProps) {
  const [expanded, setExpanded] = useState(false);
  const [counter, setCounter] = useState(0);
  const [extraConditions, setExtraConditions] = useState<
    (Partial<RemarkConditionDto> & { _key: string })[]
  >([]);

  const addPkg = () => {
    setExpanded(true);
    setCounter(c => c + 1);
    setExtraConditions(prev => [
      ...prev,
      { _key: `new-${counter}`, packageCode: '', neverAppears: false, conditionExpression: '' },
    ]);
  };

  const allConditions: (Partial<RemarkConditionDto> & { _key: string })[] = [
    ...remark.conditions.map(c => ({ ...c, _key: c.id })),
    ...extraConditions,
  ];

  return (
    <div className="border border-gray-200 rounded-xl overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 bg-gray-50">
        <button
          onClick={() => setExpanded(e => !e)}
          className="flex items-center gap-2 text-sm font-medium text-gray-800 hover:text-blue-600"
        >
          <span className="text-gray-400">{expanded ? '▼' : '▶'}</span>
          {remark.name}
          <span className="text-xs text-gray-400">
            ({remark.conditions.length} умов)
          </span>
        </button>
        <button
          onClick={() => onDelete(remark.id)}
          className="text-xs px-2 py-1 border border-red-200 text-red-500 rounded hover:bg-red-50"
        >
          видалити
        </button>
      </div>

      {expanded && (
        <div className="flex flex-col gap-2 p-3">
          {allConditions.length === 0 && (
            <p className="text-xs text-gray-400">Умов немає</p>
          )}
          {allConditions.map(c => (
            <RemarkConditionRow
              key={c._key}
              condition={c}
              templateId={templateId}
              remarkId={remark.id}
              onSaved={onRefresh}
            />
          ))}
          <button
            onClick={addPkg}
            className="self-start text-xs px-3 py-1.5 border border-gray-300 text-gray-600 rounded-md hover:bg-gray-50 mt-1"
          >
            + Додати пакет
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Remarks Tab ──────────────────────────────────────────────────────────────

interface RemarksTabProps {
  templateId: string;
  remarks: RemarkDto[];
  loading: boolean;
  onRefresh: () => void;
}

function RemarksTab({ templateId, remarks, loading, onRefresh }: RemarksTabProps) {
  const [err, setErr] = useState('');
  const [adding, setAdding] = useState(false);
  const [showAddPrompt, setShowAddPrompt] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleAdd = () => {
    setShowAddPrompt(true);
  };

  const doAddRemark = async (name: string) => {
    setShowAddPrompt(false);
    setAdding(true);
    setErr('');
    try {
      await reportConstructorApi.addRemark(templateId, { name });
      onRefresh();
    } catch {
      setErr('Помилка створення зауваження');
    } finally {
      setAdding(false);
    }
  };

  const handleDelete = (rid: string) => {
    setConfirmDeleteId(rid);
  };

  const doDeleteRemark = async (rid: string) => {
    setConfirmDeleteId(null);
    try {
      await reportConstructorApi.deleteRemark(templateId, rid);
      onRefresh();
    } catch {
      setErr('Помилка видалення');
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {err && <ErrorBanner msg={err} />}

      <div>
        <button
          onClick={handleAdd}
          disabled={adding}
          className="text-sm px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1.5"
        >
          {adding && <Spinner />}
          + Нове зауваження
        </button>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-gray-400">
          <Spinner /> Завантаження…
        </div>
      ) : remarks.length === 0 ? (
        <p className="text-sm text-gray-400">Зауважень немає</p>
      ) : (
        <div className="flex flex-col gap-2">
          {remarks.map(r => (
            <RemarkItem
              key={r.id}
              remark={r}
              templateId={templateId}
              onDelete={handleDelete}
              onRefresh={onRefresh}
            />
          ))}
        </div>
      )}

      {showAddPrompt && (
        <PromptModal
          title="Назва зауваження"
          placeholder="введіть назву"
          onConfirm={doAddRemark}
          onCancel={() => setShowAddPrompt(false)}
        />
      )}

      {confirmDeleteId && (
        <ConfirmModal
          message="Видалити зауваження?"
          onConfirm={() => doDeleteRemark(confirmDeleteId)}
          onCancel={() => setConfirmDeleteId(null)}
          danger
        />
      )}
    </div>
  );
}

// ─── Results Tab ──────────────────────────────────────────────────────────────

interface ResultsTabProps {
  templateId: string;
  columns: ColumnDto[];
  remarks: RemarkDto[];
}

interface ResultsRangeGate { yearFrom: number; monthFrom: number; yearTo: number; monthTo: number; }
const RESULTS_LARGE_RANGE_MONTHS = 6;

function monthSpan(g: ResultsRangeGate): number {
  return (g.yearTo - g.yearFrom) * 12 + (g.monthTo - g.monthFrom) + 1;
}

function ResultsTab({ templateId, columns, remarks }: ResultsTabProps) {
  const now = new Date();
  const gateCacheKey = `constructor-results:${templateId}:gate`;
  const [gate, setGate] = useState<ResultsRangeGate>(() => getCached<ResultsRangeGate>(gateCacheKey) ?? {
    yearFrom: now.getFullYear(), monthFrom: now.getMonth() + 1, yearTo: now.getFullYear(), monthTo: now.getMonth() + 1,
  });
  const [calculating, setCalculating] = useState(false);
  const [rows, setRows] = useState<CalculatedRowDto[] | null>(null);
  const [loadingResults, setLoadingResults] = useState(false);
  const [err, setErr] = useState('');

  // Intermediate (hidden) columns are computed but not shown in the report output.
  const visibleColumns = columns.filter(c => !c.hidden);
  const resultsDataCacheKey = (g: ResultsRangeGate) =>
    `constructor-results:${templateId}:data:${g.yearFrom}-${g.monthFrom}_${g.yearTo}-${g.monthTo}`;

  // Show cached results instantly on mount — leaving and returning to this tab doesn't refetch.
  useEffect(() => {
    const cached = getCached<CalculatedRowDto[]>(resultsDataCacheKey(gate));
    if (cached) setRows(cached);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchResults = useCallback(async (g: ResultsRangeGate) => {
    setLoadingResults(true);
    setErr('');
    try {
      const data = await reportConstructorApi.getResults(templateId, g.yearFrom, g.monthFrom, g.yearTo, g.monthTo);
      setRows(data);
      setCached(resultsDataCacheKey(g), data);
    } catch (e) {
      setErr(apiErr(e));
    } finally {
      setLoadingResults(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templateId]);

  const handleCalculate = async () => {
    setCalculating(true);
    setErr('');
    setCached(gateCacheKey, gate);
    try {
      await reportConstructorApi.calculateRange(templateId, gate.yearFrom, gate.monthFrom, gate.yearTo, gate.monthTo);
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

  const dataColumns = useMemo<DataGridColumn<CalculatedRowDto>[]>(() => [
    {
      id: '_idEmz', header: 'ID ЕМЗ', width: 150,
      accessor: (r) => r.idEmz,
      render: (r) => (
        <span className="flex items-center gap-1.5">
          <span>{r.idEmz}</span>
          {!r.included && (
            <span
              className="text-[10px] px-1.5 py-0.5 rounded-full bg-gray-200 text-gray-500 whitespace-nowrap"
              title="Рядок не пройшов рядковий фільтр — розрахункові колонки не заповнювались"
            >
              поза розрахунком
            </span>
          )}
        </span>
      ),
    },
    { id: '_doctorName', header: 'Лікар', accessor: (r) => r.doctorName, width: 160 },
    { id: '_packageCode', header: 'Пакет', accessor: (r) => r.packageCode, width: 90 },
    ...visibleColumns.map((c): DataGridColumn<CalculatedRowDto> => ({
      id: c.id,
      header: c.displayName,
      accessor: (r) => {
        const v = r.columnValues[c.id];
        if (v === null || v === undefined) return null;
        return typeof v === 'object' ? JSON.stringify(v) : (v as string | number | boolean);
      },
    })),
    ...remarks.map((rm): DataGridColumn<CalculatedRowDto> => ({
      id: `_remark_${rm.id}`,
      header: rm.name,
      type: 'boolean' as const,
      accessor: (r) => !!r.remarksFlags[rm.id],
      exportAccessor: (r) => r.remarksFlags[rm.id] ? 'так' : 'ні',
      render: (r) => (
        <span
          className={`inline-block w-2 h-2 rounded-full ${r.remarksFlags[rm.id] ? 'bg-amber-400' : 'bg-gray-200'}`}
          title={r.remarksFlags[rm.id] ? 'так' : 'ні'}
        />
      ),
    })),
  ], [visibleColumns, remarks]);

  const span = monthSpan(gate);

  return (
    <div className="flex flex-col gap-4">
      {err && <ErrorBanner msg={err} />}

      {/* Controls */}
      <div className="flex items-end gap-3 flex-wrap">
        <div className="flex flex-col gap-1">
          <label className="text-xs text-gray-500">Від (рік)</label>
          <input
            type="number"
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm w-24 focus:outline-none focus:ring-1 focus:ring-blue-400"
            value={gate.yearFrom}
            onChange={e => setGate(g => ({ ...g, yearFrom: Number(e.target.value) }))}
            min={2000}
            max={2100}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-gray-500">Від (місяць)</label>
          <input
            type="number"
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm w-20 focus:outline-none focus:ring-1 focus:ring-blue-400"
            value={gate.monthFrom}
            onChange={e => setGate(g => ({ ...g, monthFrom: Number(e.target.value) }))}
            min={1}
            max={12}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-gray-500">До (рік)</label>
          <input
            type="number"
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm w-24 focus:outline-none focus:ring-1 focus:ring-blue-400"
            value={gate.yearTo}
            onChange={e => setGate(g => ({ ...g, yearTo: Number(e.target.value) }))}
            min={2000}
            max={2100}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-gray-500">До (місяць)</label>
          <input
            type="number"
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm w-20 focus:outline-none focus:ring-1 focus:ring-blue-400"
            value={gate.monthTo}
            onChange={e => setGate(g => ({ ...g, monthTo: Number(e.target.value) }))}
            min={1}
            max={12}
          />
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
        {span > RESULTS_LARGE_RANGE_MONTHS && (
          <span className="text-xs text-amber-600">⚠ Великий діапазон ({span} міс.) — розрахунок і завантаження можуть зайняти час</span>
        )}
      </div>

      {/* Spinner while calculating or loading */}
      {(calculating || loadingResults) && (
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <Spinner />
          {calculating ? 'Розраховується…' : 'Завантаження…'}
        </div>
      )}

      {!rows && !calculating && !loadingResults && (
        <p className="text-sm text-gray-400 text-center py-10">Оберіть період і натисніть «Розрахувати»</p>
      )}

      {rows && !calculating && !loadingResults && (
        <DataGrid
          rows={rows}
          columns={dataColumns}
          getRowId={(r) => r.id}
          cacheKey={`constructor-results:${templateId}:${gate.yearFrom}-${gate.monthFrom}_${gate.yearTo}-${gate.monthTo}`}
          exportFileName={`результати_${gate.yearFrom}_${String(gate.monthFrom).padStart(2, '0')}.xlsx`}
          emptyMessage="Немає результатів"
          rowClassName={(r) => r.included ? '' : 'bg-gray-100 opacity-60'}
        />
      )}
    </div>
  );
}

// ─── Row Filter Section ───────────────────────────────────────────────────────

interface RowFilterSectionProps {
  template: TemplateDto;
  onSaved: (updated: TemplateDto) => void;
}

// The row filter is global (no package), so the block editor gets no coefficients —
// only data columns, operators and literals. A boolean result decides if a row is included.
function RowFilterSection({ template, onSaved }: RowFilterSectionProps) {
  const columns = useColumnOptions();
  const [expanded, setExpanded] = useState(false);
  const [ast, setAst] = useState<Slot>(() => normalizeAst(template.rowFilterAst));
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    setAst(normalizeAst(template.rowFilterAst));
    setExpanded(false);
  }, [template.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSave = async () => {
    setSaving(true);
    setErr('');
    try {
      const updated = await reportConstructorApi.update(template.id, { rowFilterAst: toApiAst(ast) });
      onSaved(updated);
    } catch (e) {
      setErr(apiErr(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="border border-gray-200 rounded-xl overflow-hidden">
      <button
        onClick={() => setExpanded(e => !e)}
        className="w-full flex items-center gap-2 px-4 py-3 bg-gray-50 text-sm text-gray-700 hover:bg-gray-100 text-left"
      >
        <span className="text-gray-400">{expanded ? '▼' : '▶'}</span>
        Рядковий фільтр
        {template.rowFilterExpr && (
          <span className="text-xs text-emerald-600">✓ налаштовано</span>
        )}
      </button>
      {expanded && (
        <div className="flex flex-col gap-2 p-4 border-t border-gray-100">
          {err && <ErrorBanner msg={err} />}
          <p className="text-xs text-gray-400">
            Рядок потрапляє у звіт, лише якщо умова виконується. Порожня умова — всі рядки.
          </p>
          <FormulaBlockEditor mode="boolean" value={ast} onChange={setAst} columns={columns} coefficients={[]} />
          <div className="flex justify-end">
            <button
              onClick={handleSave}
              disabled={saving}
              className="text-sm px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1.5"
            >
              {saving && <Spinner />}
              Зберегти
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

type MainTab = 'columns' | 'remarks' | 'results';

export default function ConstructorPage() {
  // Dictionary (field labels from import module)
  const [fieldOptions, setFieldOptions] = useState<FieldOption[]>([]);
  useEffect(() => {
    getDictionary()
      .then(({ data }) => setFieldOptions(data.map(d => ({ key: d.systemKey, label: d.shortName, source: fieldSource(d.systemKey) || undefined }))))
      .catch(() => {/* non-critical, fallback to empty */});
  }, []);

  // Packages for formula/remark package selects
  const [availablePackages, setAvailablePackages] = useState<PackageDto[]>([]);
  useEffect(() => {
    getPackages().then(({ data }) => setAvailablePackages(data)).catch(() => {});
  }, []);

  // Template list
  const [templates, setTemplates] = useState<TemplateDto[]>([]);
  const [templatesLoading, setTemplatesLoading] = useState(true);
  const [templatesErr, setTemplatesErr] = useState('');

  // Selected template
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = templates.find(t => t.id === selectedId) ?? null;

  // Columns & remarks for selected template
  const [columns, setColumns] = useState<ColumnDto[]>([]);
  const [columnsLoading, setColumnsLoading] = useState(false);
  const [remarks, setRemarks] = useState<RemarkDto[]>([]);
  const [remarksLoading, setRemarksLoading] = useState(false);

  // Active tab (persisted)
  const [tab, setTab] = useState<MainTab>(() => {
    const s = localStorage.getItem('constructor_tab');
    return (s === 'columns' || s === 'remarks' || s === 'results') ? s : 'columns';
  });
  const switchTab = (t: MainTab) => { setTab(t); localStorage.setItem('constructor_tab', t); };

  const [sidebarOpen, setSidebarOpen] = useState(() => localStorage.getItem('constructor_sidebar') !== 'closed');
  const toggleSidebar = () => {
    const next = !sidebarOpen;
    setSidebarOpen(next);
    localStorage.setItem('constructor_sidebar', next ? 'open' : 'closed');
  };

  // Template-level actions
  const [templateErr, setTemplateErr] = useState('');
  const [showCreateTemplatePrompt, setShowCreateTemplatePrompt] = useState(false);
  const [showDeleteTemplateConfirm, setShowDeleteTemplateConfirm] = useState(false);

  // ── load templates ──────────────────────────────────────────────────────────

  const loadTemplates = useCallback(async () => {
    setTemplatesLoading(true);
    setTemplatesErr('');
    try {
      const data = await reportConstructorApi.getAll();
      setTemplates(data);
      // auto-select first if nothing selected
      setSelectedId(prev => {
        if (prev && data.find(t => t.id === prev)) return prev;
        return data[0]?.id ?? null;
      });
    } catch {
      setTemplatesErr('Помилка завантаження шаблонів');
    } finally {
      setTemplatesLoading(false);
    }
  }, []);

  useEffect(() => { loadTemplates(); }, [loadTemplates]);

  // ── load columns & remarks when template changes ────────────────────────────

  const loadColumns = useCallback(async (tid: string) => {
    setColumnsLoading(true);
    try {
      const data = await reportConstructorApi.getColumns(tid);
      setColumns(data);
    } catch {
      setColumns([]);
    } finally {
      setColumnsLoading(false);
    }
  }, []);

  const loadRemarks = useCallback(async (tid: string) => {
    setRemarksLoading(true);
    try {
      const data = await reportConstructorApi.getRemarks(tid);
      setRemarks(data);
    } catch {
      setRemarks([]);
    } finally {
      setRemarksLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedId) { setColumns([]); setRemarks([]); return; }
    loadColumns(selectedId);
    loadRemarks(selectedId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]); // loadColumns/loadRemarks are stable (no deps)

  // ── template CRUD ───────────────────────────────────────────────────────────

  const handleCreateTemplate = () => {
    setShowCreateTemplatePrompt(true);
  };

  const doCreateTemplate = async (name: string) => {
    setShowCreateTemplatePrompt(false);
    setTemplateErr('');
    try {
      const created = await reportConstructorApi.create({ name });
      await loadTemplates();
      setSelectedId(created.id);
    } catch {
      setTemplateErr('Помилка створення шаблону');
    }
  };

  const handleDeleteTemplate = () => {
    if (!selected) return;
    setShowDeleteTemplateConfirm(true);
  };

  const doDeleteTemplate = async () => {
    if (!selected) return;
    setShowDeleteTemplateConfirm(false);
    setTemplateErr('');
    try {
      await reportConstructorApi.delete(selected.id);
      setSelectedId(null);
      await loadTemplates();
    } catch {
      setTemplateErr('Помилка видалення шаблону');
    }
  };

  const handleSetMain = async () => {
    if (!selected) return;
    setTemplateErr('');
    try {
      const updated = await reportConstructorApi.update(selected.id, { isMain: true });
      setTemplates(prev => prev.map(t => (t.id === updated.id ? updated : { ...t, isMain: false })));
    } catch {
      setTemplateErr('Помилка збереження');
    }
  };

  const handleFilterSaved = (updated: TemplateDto) =>
    setTemplates(prev => prev.map(t => (t.id === updated.id ? updated : t)));

  // ── render ──────────────────────────────────────────────────────────────────

  const tabs: { id: MainTab; label: string }[] = [
    { id: 'columns', label: 'Колонки' },
    { id: 'remarks', label: 'Зауваження' },
    { id: 'results', label: 'Результати' },
  ];

  return (
    <FieldsCtx.Provider value={fieldOptions}>
    <PackagesCtx.Provider value={availablePackages}>
    <div className="h-screen flex flex-col bg-gray-50">
      <NavBar />
      {/* Page header */}
      <div className="bg-white border-b border-gray-200 px-5 py-4 flex items-center gap-4 shrink-0">
        <h1 className="text-lg font-semibold text-gray-800">Конструктор звітів</h1>
      </div>

      <div className="flex flex-1 min-h-0">
        {/* ── Left panel: template list (collapsible) ── */}
        {sidebarOpen ? (
          <aside className="w-56 shrink-0 bg-white border-r border-gray-200 flex flex-col">
            <div className="flex items-center justify-between px-3 py-2 border-b border-gray-100 shrink-0">
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Шаблони</span>
              <button onClick={toggleSidebar} className="text-gray-400 hover:text-gray-600 text-sm px-1" title="Згорнути">‹</button>
            </div>
            <div className="px-3 pt-3 pb-2 shrink-0">
              <button
                onClick={handleCreateTemplate}
                className="w-full text-sm bg-blue-600 hover:bg-blue-700 text-white font-medium py-1.5 rounded-lg transition-colors"
              >
                + Новий шаблон
              </button>
            </div>
            <hr className="border-gray-200" />

            {templatesErr && (
              <div className="px-3 py-2 shrink-0">
                <ErrorBanner msg={templatesErr} />
              </div>
            )}

            {templatesLoading ? (
              <div className="flex items-center gap-2 px-4 py-3 text-sm text-gray-400">
                <Spinner /> Завантаження…
              </div>
            ) : (
              <ul className="flex-1 overflow-y-auto py-1">
                {templates.length === 0 && (
                  <li className="px-4 py-3 text-sm text-gray-400 italic">Немає шаблонів</li>
                )}
                {templates.map(t => (
                  <li key={t.id}>
                    <button
                      onClick={() => setSelectedId(t.id)}
                      className={`w-full text-left px-4 py-2.5 text-sm flex items-center gap-1.5 transition-colors ${
                        selectedId === t.id
                          ? 'bg-blue-50 text-blue-700 font-medium border-r-2 border-blue-600'
                          : 'text-gray-700 hover:bg-gray-50'
                      }`}
                    >
                      <span className="truncate flex-1">{t.name}</span>
                      {t.isMain && (
                        <span className="text-amber-500 shrink-0" title="Основний">☆</span>
                      )}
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

        {/* ── Right panel: template detail ── */}
        <main className="flex-1 overflow-y-auto px-6 py-5 flex flex-col gap-4">
          {!selected ? (
            <div className="flex flex-col items-center justify-center flex-1 text-gray-400 gap-2">
              <p className="text-sm">Виберіть шаблон або створіть новий</p>
            </div>
          ) : (
            <>
              {/* Template header */}
              <div className="flex items-center gap-3 flex-wrap">
                <h2 className="text-base font-semibold text-gray-800">{selected.name}</h2>
                {selected.isMain && (
                  <span className="text-xs px-2 py-0.5 bg-amber-50 text-amber-600 border border-amber-200 rounded-full">
                    ☆ основний
                  </span>
                )}
                {!selected.isMain && (
                  <button onClick={handleSetMain} className="text-xs px-3 py-1 border border-gray-300 text-gray-600 rounded-lg hover:bg-gray-50">
                    Зробити основним
                  </button>
                )}
                <div className="flex-1" />
                <button onClick={handleDeleteTemplate} className="text-xs px-3 py-1.5 border border-red-200 text-red-500 rounded-lg hover:bg-red-50">
                  Видалити
                </button>
              </div>

              {templateErr && <ErrorBanner msg={templateErr} />}

              {/* Row filter */}
              <RowFilterSection template={selected} onSaved={handleFilterSaved} />

              {/* Tabs */}
              <div className="border-b border-gray-200 flex gap-1">
                {tabs.map(t => (
                  <button
                    key={t.id}
                    onClick={() => switchTab(t.id)}
                    className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                      tab === t.id
                        ? 'border-blue-600 text-blue-600'
                        : 'border-transparent text-gray-500 hover:text-gray-700'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* Tab content */}
              {tab === 'columns' && (
                <ColumnsTab
                  templateId={selected.id}
                  columns={columns}
                  loading={columnsLoading}
                  onRefresh={() => loadColumns(selected.id)}
                />
              )}
              {tab === 'remarks' && (
                <RemarksTab
                  templateId={selected.id}
                  remarks={remarks}
                  loading={remarksLoading}
                  onRefresh={() => loadRemarks(selected.id)}
                />
              )}
              {tab === 'results' && (
                <ResultsTab
                  templateId={selected.id}
                  columns={columns}
                  remarks={remarks}
                />
              )}
            </>
          )}
        </main>
      </div>

      {showCreateTemplatePrompt && (
        <PromptModal
          title="Назва нового шаблону"
          placeholder="введіть назву"
          onConfirm={doCreateTemplate}
          onCancel={() => setShowCreateTemplatePrompt(false)}
        />
      )}

      {showDeleteTemplateConfirm && selected && (
        <ConfirmModal
          message={`Видалити шаблон «${selected.name}»?`}
          onConfirm={doDeleteTemplate}
          onCancel={() => setShowDeleteTemplateConfirm(false)}
          danger
        />
      )}
    </div>
    </PackagesCtx.Provider>
    </FieldsCtx.Provider>
  );
}
