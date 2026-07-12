import { useState, useEffect, useCallback, type FormEvent } from 'react';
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
import NavBar from '../components/NavBar';
import { ConfirmModal, PromptModal } from '../components/dialogs';
import DoctorProfessionsModal from '../components/hr/DoctorProfessionsModal';
import DoctorAbsencesModal from '../components/hr/DoctorAbsencesModal';
import { apiErr } from '../utils/apiError';
import { currentMonth, isValidPeriod, prevMonth, nextMonth } from '../utils/period';
import {
  hrApi,
  type DepartmentBoardDto,
  type DoctorsBoardDto,
  type DoctorDto,
} from '../api/hr';

/** "Нефролог дитячий · 1", "Ендоскопіст · 0.5" */
const professionsSummary = (doc: DoctorDto) =>
  doc.professions.map((p) => `${p.professionName} · ${Number(p.rate)}`).join(', ');

// ─── Doctor form modal (створення / редагування) ──────────────────────────────

interface DoctorFormModalProps {
  title: string;
  initialFullName?: string;
  initialNotes?: string;
  submitLabel: string;
  onSubmit: (fullName: string, notes: string) => Promise<void>;
  onCancel: () => void;
}

function DoctorFormModal({
  title,
  initialFullName = '',
  initialNotes = '',
  submitLabel,
  onSubmit,
  onCancel,
}: DoctorFormModalProps) {
  const [fullName, setFullName] = useState(initialFullName);
  const [notes, setNotes] = useState(initialNotes);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    setSaving(true);
    setError('');
    try {
      await onSubmit(fullName.trim(), notes.trim());
    } catch (err) {
      setError(apiErr(err));
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl shadow-xl p-6 w-full max-w-md">
        <h2 className="text-base font-semibold text-gray-800 mb-4">{title}</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm text-gray-600 mb-1">ПІБ *</label>
            <input
              autoFocus
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm text-gray-600 mb-1">Примітки</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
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
              disabled={!fullName.trim() || saving}
              className="px-4 py-2 text-sm bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg"
            >
              {submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Doctor row (sortable) ────────────────────────────────────────────────────

interface DoctorRowProps {
  doctor: DoctorDto;
  departments: DepartmentBoardDto[];
  currentDeptId: string | null;
  month: string;
  onTransfer: (doctorId: string, departmentId: string) => void;
  onEdit: (doctor: DoctorDto) => void;
  onDelete: (doctor: DoctorDto) => void;
  onProfessions: (doctor: DoctorDto) => void;
  onAbsences: (doctor: DoctorDto) => void;
  sortable: boolean;
}

function DoctorRow({
  doctor,
  departments,
  currentDeptId,
  month,
  onTransfer,
  onEdit,
  onDelete,
  onProfessions,
  onAbsences,
  sortable,
}: DoctorRowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: doctor.id,
    disabled: !sortable,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <li
      ref={setNodeRef}
      style={style}
      className="flex items-center gap-2 px-3 py-2 border-b border-gray-100 last:border-b-0 hover:bg-gray-50"
    >
      {sortable ? (
        <button
          {...listeners}
          {...attributes}
          title="Перетягнути"
          className="cursor-grab active:cursor-grabbing text-gray-300 hover:text-gray-500 select-none px-0.5"
        >
          ⠿
        </button>
      ) : (
        <span className="px-0.5 text-gray-200 select-none">⠿</span>
      )}

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="text-sm text-gray-800 truncate">{doctor.fullName}</span>
          {doctor.isHead && (
            <span className="text-xs font-medium px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 shrink-0">
              Завідувач
            </span>
          )}
          {doctor.notes && (
            <span className="text-xs text-gray-400 truncate">{doctor.notes}</span>
          )}
        </div>
        <div className="text-xs text-gray-400 truncate mt-0.5">
          {doctor.professions.length > 0
            ? professionsSummary(doctor)
            : <span className="italic">Немає професій у цьому місяці</span>}
        </div>
      </div>

      <button
        onClick={() => onProfessions(doctor)}
        title="Професії та ставки"
        className="text-xs px-2 h-7 flex items-center border border-gray-300 rounded hover:bg-gray-50 text-gray-600 hover:text-gray-800 shrink-0"
      >
        Професії
      </button>
      <button
        onClick={() => onAbsences(doctor)}
        title="Відпустки, лікарняні, відрядження"
        className="text-xs px-2 h-7 flex items-center border border-gray-300 rounded hover:bg-gray-50 text-gray-600 hover:text-gray-800 shrink-0"
      >
        Пропуски
      </button>

      <label className="text-xs text-gray-400">Відділення:</label>
      <select
        value={currentDeptId ?? ''}
        onChange={(e) => {
          if (e.target.value && e.target.value !== currentDeptId) {
            onTransfer(doctor.id, e.target.value);
          }
        }}
        title={`Переведення застосується з ${month}`}
        className="border border-gray-300 rounded px-2 h-7 text-xs max-w-48 focus:outline-none focus:ring-2 focus:ring-blue-400"
      >
        {currentDeptId === null && <option value="">— оберіть —</option>}
        {departments.map((d) => (
          <option key={d.id} value={d.id}>
            {d.name}
          </option>
        ))}
      </select>

      <button
        onClick={() => onEdit(doctor)}
        title="Редагувати"
        className="text-xs w-7 h-7 flex items-center justify-center border border-gray-300 rounded hover:bg-gray-50 text-gray-500 hover:text-gray-800"
      >
        ✎
      </button>
      <button
        onClick={() => onDelete(doctor)}
        title="Видалити лікаря"
        className="text-xs w-7 h-7 flex items-center justify-center border border-red-200 rounded hover:bg-red-50 text-red-400 hover:text-red-600"
      >
        ×
      </button>
    </li>
  );
}

// ─── Department card (sortable) ───────────────────────────────────────────────

interface DepartmentCardProps {
  dept: DepartmentBoardDto;
  departments: DepartmentBoardDto[];
  month: string;
  onRename: (id: string, name: string) => void;
  onDelete: (dept: DepartmentBoardDto) => void;
  onAddDoctor: (dept: DepartmentBoardDto) => void;
  onDoctorsReorder: (deptId: string, doctors: DoctorDto[]) => void;
  onTransfer: (doctorId: string, departmentId: string) => void;
  onEditDoctor: (doctor: DoctorDto) => void;
  onDeleteDoctor: (doctor: DoctorDto) => void;
  onProfessions: (doctor: DoctorDto) => void;
  onAbsences: (doctor: DoctorDto) => void;
  onSetHead: (departmentId: string, doctorId: string | null) => void;
}

function DepartmentCard({
  dept,
  departments,
  month,
  onRename,
  onDelete,
  onAddDoctor,
  onDoctorsReorder,
  onTransfer,
  onEditDoctor,
  onDeleteDoctor,
  onProfessions,
  onAbsences,
  onSetHead,
}: DepartmentCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: dept.id,
  });
  const [renaming, setRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState(dept.name);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const headId = dept.doctors.find((d) => d.isHead)?.id ?? '';

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  const commitRename = () => {
    const trimmed = nameDraft.trim();
    if (trimmed && trimmed !== dept.name) onRename(dept.id, trimmed);
    setRenaming(false);
  };

  const handleDoctorDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const oldIndex = dept.doctors.findIndex((d) => d.id === active.id);
    const newIndex = dept.doctors.findIndex((d) => d.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    onDoctorsReorder(dept.id, arrayMove(dept.doctors, oldIndex, newIndex));
  };

  return (
    <section
      ref={setNodeRef}
      style={style}
      id={`dept-${dept.id}`}
      className="bg-white border border-gray-200 rounded-xl shadow-sm"
    >
      <header className="flex items-center gap-2 px-3 py-2.5 border-b border-gray-200">
        <button
          {...listeners}
          {...attributes}
          title="Перетягнути відділення"
          className="cursor-grab active:cursor-grabbing text-gray-300 hover:text-gray-500 select-none px-0.5"
        >
          ⠿
        </button>

        {renaming ? (
          <span className="flex items-center gap-1 flex-1">
            <input
              autoFocus
              type="text"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitRename();
                if (e.key === 'Escape') { setNameDraft(dept.name); setRenaming(false); }
              }}
              className="border border-gray-300 rounded px-2 h-7 text-sm flex-1 focus:outline-none focus:ring-2 focus:ring-blue-400"
            />
            <button onClick={commitRename} className="text-sm text-green-600 hover:text-green-800 font-medium">✓</button>
            <button
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => { setNameDraft(dept.name); setRenaming(false); }}
              className="text-sm text-gray-400 hover:text-gray-600"
            >✕</button>
          </span>
        ) : (
          <>
            <h2 className="text-sm font-semibold text-gray-800 flex-1 truncate">{dept.name}</h2>
            <span className="text-xs text-gray-400">
              {dept.doctors.length} лікар(ів)
            </span>

            <label className="text-xs text-gray-400">Завідувач:</label>
            <select
              value={headId}
              onChange={(e) => onSetHead(dept.id, e.target.value === '' ? null : e.target.value)}
              disabled={dept.doctors.length === 0}
              title={`Застосується з ${month}`}
              className="border border-gray-300 rounded px-2 h-7 text-xs max-w-48 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-blue-400"
            >
              <option value="">— немає —</option>
              {dept.doctors.map((d) => (
                <option key={d.id} value={d.id}>{d.fullName}</option>
              ))}
            </select>

            <button
              onClick={() => onAddDoctor(dept)}
              className="text-xs px-2 h-7 flex items-center border border-gray-300 rounded hover:bg-gray-50 text-gray-600 hover:text-gray-800"
            >
              + Лікар
            </button>
            <button
              onClick={() => { setNameDraft(dept.name); setRenaming(true); }}
              title="Перейменувати"
              className="text-xs w-7 h-7 flex items-center justify-center border border-gray-300 rounded hover:bg-gray-50 text-gray-500 hover:text-gray-800"
            >
              ✎
            </button>
            <button
              onClick={() => onDelete(dept)}
              title="Видалити відділення"
              className="text-xs w-7 h-7 flex items-center justify-center border border-red-200 rounded hover:bg-red-50 text-red-400 hover:text-red-600"
            >
              ×
            </button>
          </>
        )}
      </header>

      {dept.doctors.length === 0 ? (
        <p className="text-sm text-gray-400 italic px-3 py-3">Немає лікарів у цьому місяці</p>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDoctorDragEnd}>
          <SortableContext items={dept.doctors.map((d) => d.id)} strategy={verticalListSortingStrategy}>
            <ul>
              {dept.doctors.map((doc) => (
                <DoctorRow
                  key={doc.id}
                  doctor={doc}
                  departments={departments}
                  currentDeptId={dept.id}
                  month={month}
                  onTransfer={onTransfer}
                  onEdit={onEditDoctor}
                  onDelete={onDeleteDoctor}
                  onProfessions={onProfessions}
                  onAbsences={onAbsences}
                  sortable
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}
    </section>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function HrDoctorsPage() {
  const [month, setMonth] = useState(() => localStorage.getItem('hr_month') ?? currentMonth());
  const [monthInput, setMonthInput] = useState(month);
  const [board, setBoard] = useState<DoctorsBoardDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(
    () => localStorage.getItem('hr_sidebar') !== 'closed',
  );

  const [showCreateDept, setShowCreateDept] = useState(false);
  const [deptToDelete, setDeptToDelete] = useState<DepartmentBoardDto | null>(null);
  const [doctorToDelete, setDoctorToDelete] = useState<DoctorDto | null>(null);
  const [addDoctorDept, setAddDoctorDept] = useState<DepartmentBoardDto | null>(null);
  const [doctorToEdit, setDoctorToEdit] = useState<DoctorDto | null>(null);
  const [professionsDoctor, setProfessionsDoctor] = useState<DoctorDto | null>(null);
  const [absencesDoctor, setAbsencesDoctor] = useState<DoctorDto | null>(null);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const toggleSidebar = () => {
    const next = !sidebarOpen;
    setSidebarOpen(next);
    localStorage.setItem('hr_sidebar', next ? 'open' : 'closed');
  };

  const loadBoard = useCallback(() => {
    setLoading(true);
    setError('');
    hrApi
      .getBoard(month)
      .then(setBoard)
      .catch((err) => setError(apiErr(err)))
      .finally(() => setLoading(false));
  }, [month]);

  useEffect(() => { loadBoard(); }, [loadBoard]);

  const changeMonth = (m: string) => {
    setMonth(m);
    setMonthInput(m);
    localStorage.setItem('hr_month', m);
  };

  const handleMonthInput = (value: string) => {
    setMonthInput(value);
    if (isValidPeriod(value)) changeMonth(value);
  };

  // --- Відділення ---

  const handleCreateDept = async (name: string) => {
    setShowCreateDept(false);
    try {
      await hrApi.createDepartment(name);
      loadBoard();
    } catch (err) {
      setError(apiErr(err));
    }
  };

  const handleRenameDept = async (id: string, name: string) => {
    try {
      await hrApi.renameDepartment(id, name);
      loadBoard();
    } catch (err) {
      setError(apiErr(err));
    }
  };

  const handleDeleteDept = async () => {
    if (!deptToDelete) return;
    const target = deptToDelete;
    setDeptToDelete(null);
    try {
      await hrApi.deleteDepartment(target.id);
      loadBoard();
    } catch (err) {
      setError(apiErr(err));
    }
  };

  const handleDeptDragEnd = async (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id || !board) return;
    const oldIndex = board.departments.findIndex((d) => d.id === active.id);
    const newIndex = board.departments.findIndex((d) => d.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;

    const prevBoard = board;
    const reordered = arrayMove(board.departments, oldIndex, newIndex);
    setBoard({ ...board, departments: reordered });
    try {
      await hrApi.reorderDepartments({
        items: reordered.map((d, i) => ({ id: d.id, newOrder: i })),
      });
    } catch (err) {
      setBoard(prevBoard);
      setError(apiErr(err));
    }
  };

  // --- Лікарі ---

  const handleDoctorsReorder = async (deptId: string, doctors: DoctorDto[]) => {
    if (!board) return;
    const prevBoard = board;
    setBoard({
      ...board,
      departments: board.departments.map((d) => (d.id === deptId ? { ...d, doctors } : d)),
    });
    try {
      await hrApi.reorderDoctors({
        items: doctors.map((d, i) => ({ id: d.id, newOrder: i })),
      });
    } catch (err) {
      setBoard(prevBoard);
      setError(apiErr(err));
    }
  };

  const handleAddDoctor = async (fullName: string, notes: string) => {
    if (!addDoctorDept) return;
    await hrApi.createDoctor({
      fullName,
      notes: notes || null,
      departmentId: addDoctorDept.id,
      fromMonth: month,
    });
    setAddDoctorDept(null);
    loadBoard();
  };

  const handleEditDoctor = async (fullName: string, notes: string) => {
    if (!doctorToEdit) return;
    await hrApi.updateDoctor(doctorToEdit.id, { fullName, notes: notes || null });
    setDoctorToEdit(null);
    loadBoard();
  };

  const handleDeleteDoctor = async () => {
    if (!doctorToDelete) return;
    const target = doctorToDelete;
    setDoctorToDelete(null);
    try {
      await hrApi.deleteDoctor(target.id);
      loadBoard();
    } catch (err) {
      setError(apiErr(err));
    }
  };

  const handleTransfer = async (doctorId: string, departmentId: string) => {
    try {
      await hrApi.transferDoctor(doctorId, { departmentId, fromMonth: month });
      loadBoard();
    } catch (err) {
      setError(apiErr(err));
    }
  };

  const handleSetHead = async (departmentId: string, doctorId: string | null) => {
    try {
      await hrApi.setDepartmentHead(departmentId, { doctorId, fromMonth: month });
      loadBoard();
    } catch (err) {
      setError(apiErr(err));
    }
  };

  const departments = board?.departments ?? [];
  const unassigned = board?.unassigned ?? [];

  return (
    <div className="h-screen flex flex-col bg-gray-50">
      <NavBar />

      {/* Page header bar */}
      <div className="bg-white border-b border-gray-200 px-5 py-4 flex items-center gap-4 shrink-0">
        <h1 className="text-lg font-semibold text-gray-800 flex-1">Відділення та лікарі</h1>
        <div className="flex items-center gap-2">
          <label className="text-sm text-gray-600 font-medium">Місяць:</label>
          <button
            onClick={() => changeMonth(prevMonth(month))}
            title="Попередній місяць"
            className="text-sm w-7 h-7 flex items-center justify-center border border-gray-300 rounded hover:bg-gray-50 text-gray-600 hover:text-gray-800"
          >
            −
          </button>
          <input
            type="text"
            value={monthInput}
            onChange={(e) => handleMonthInput(e.target.value)}
            onBlur={() => setMonthInput(month)}
            placeholder="2025-01"
            pattern="\d{4}-\d{2}"
            className="border border-gray-300 rounded px-2 h-7 text-sm w-28 text-center focus:outline-none focus:ring-2 focus:ring-blue-400"
          />
          <button
            onClick={() => changeMonth(nextMonth(month))}
            title="Наступний місяць"
            className="text-sm w-7 h-7 flex items-center justify-center border border-gray-300 rounded hover:bg-gray-50 text-gray-600 hover:text-gray-800"
          >
            +
          </button>
        </div>
      </div>

      <div className="flex flex-1 min-h-0">
        {/* Sidebar */}
        {sidebarOpen ? (
          <aside className="w-56 shrink-0 bg-white border-r border-gray-200 flex flex-col">
            <div className="flex items-center justify-between px-3 py-2 border-b border-gray-100 shrink-0">
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Відділення</span>
              <button onClick={toggleSidebar} className="text-gray-400 hover:text-gray-600 text-sm px-1" title="Згорнути">‹</button>
            </div>
            <div className="px-3 pt-3 pb-2 shrink-0">
              <button
                onClick={() => setShowCreateDept(true)}
                className="w-full text-sm bg-blue-600 hover:bg-blue-700 text-white font-medium py-1.5 rounded-lg transition-colors"
              >
                + Нове відділення
              </button>
            </div>
            <hr className="border-gray-200" />
            <div className="flex-1 overflow-y-auto">
              {loading && <p className="text-sm text-gray-500 p-3">Завантаження...</p>}
              {!loading && departments.length === 0 && (
                <p className="text-sm text-gray-400 italic p-3">Немає відділень</p>
              )}
              <ul>
                {departments.map((d) => (
                  <li key={d.id}>
                    <a
                      href={`#dept-${d.id}`}
                      className="block px-3 py-2 text-sm border-b border-gray-100 text-gray-600 hover:bg-gray-50 hover:text-gray-800 transition-colors"
                    >
                      <span className="truncate block">{d.name}</span>
                      <span className="text-xs text-gray-400">{d.doctors.length} лікар(ів)</span>
                    </a>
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

        {/* Main content */}
        <main className="flex-1 overflow-y-auto px-6 py-6">
          {error && (
            <div className="mb-4 flex items-start gap-2 bg-red-50 border border-red-200 rounded-lg px-4 py-2">
              <p className="text-sm text-red-700 flex-1">{error}</p>
              <button onClick={() => setError('')} className="text-sm text-red-400 hover:text-red-600">✕</button>
            </div>
          )}

          {loading && <p className="text-sm text-gray-500">Завантаження...</p>}

          {!loading && departments.length === 0 && (
            <p className="text-sm text-gray-400 italic">
              Ще немає жодного відділення. Створіть перше у панелі ліворуч.
            </p>
          )}

          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDeptDragEnd}>
            <SortableContext items={departments.map((d) => d.id)} strategy={verticalListSortingStrategy}>
              <div className="flex flex-col gap-4">
                {departments.map((dept) => (
                  <DepartmentCard
                    key={dept.id}
                    dept={dept}
                    departments={departments}
                    month={month}
                    onRename={handleRenameDept}
                    onDelete={setDeptToDelete}
                    onAddDoctor={setAddDoctorDept}
                    onDoctorsReorder={handleDoctorsReorder}
                    onTransfer={handleTransfer}
                    onEditDoctor={setDoctorToEdit}
                    onDeleteDoctor={setDoctorToDelete}
                    onProfessions={setProfessionsDoctor}
                    onAbsences={setAbsencesDoctor}
                    onSetHead={handleSetHead}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>

          {unassigned.length > 0 && (
            <section className="mt-4 bg-white border border-amber-200 rounded-xl shadow-sm">
              <header className="px-3 py-2.5 border-b border-amber-200">
                <h2 className="text-sm font-semibold text-amber-700">
                  Без відділення у {month}
                </h2>
              </header>
              <ul>
                {unassigned.map((doc) => (
                  <DoctorRow
                    key={doc.id}
                    doctor={doc}
                    departments={departments}
                    currentDeptId={null}
                    month={month}
                    onTransfer={handleTransfer}
                    onEdit={setDoctorToEdit}
                    onDelete={setDoctorToDelete}
                    onProfessions={setProfessionsDoctor}
                    onAbsences={setAbsencesDoctor}
                    sortable={false}
                  />
                ))}
              </ul>
            </section>
          )}
        </main>
      </div>

      {/* Modals */}
      {showCreateDept && (
        <PromptModal
          title="Нове відділення"
          placeholder="Назва відділення"
          onConfirm={handleCreateDept}
          onCancel={() => setShowCreateDept(false)}
        />
      )}

      {deptToDelete && (
        <ConfirmModal
          danger
          message={`Видалити відділення «${deptToDelete.name}»?`}
          onConfirm={handleDeleteDept}
          onCancel={() => setDeptToDelete(null)}
        />
      )}

      {doctorToDelete && (
        <ConfirmModal
          danger
          message={`Видалити лікаря «${doctorToDelete.fullName}»? Буде втрачено всю історію призначень.`}
          onConfirm={handleDeleteDoctor}
          onCancel={() => setDoctorToDelete(null)}
        />
      )}

      {addDoctorDept && (
        <DoctorFormModal
          title={`Новий лікар — ${addDoctorDept.name} (з ${month})`}
          submitLabel="Створити"
          onSubmit={handleAddDoctor}
          onCancel={() => setAddDoctorDept(null)}
        />
      )}

      {doctorToEdit && (
        <DoctorFormModal
          title="Редагувати лікаря"
          initialFullName={doctorToEdit.fullName}
          initialNotes={doctorToEdit.notes ?? ''}
          submitLabel="Зберегти"
          onSubmit={handleEditDoctor}
          onCancel={() => setDoctorToEdit(null)}
        />
      )}

      {professionsDoctor && (
        <DoctorProfessionsModal
          doctorId={professionsDoctor.id}
          doctorName={professionsDoctor.fullName}
          month={month}
          onClose={(changed) => {
            setProfessionsDoctor(null);
            if (changed) loadBoard();
          }}
        />
      )}

      {absencesDoctor && (
        <DoctorAbsencesModal
          doctorId={absencesDoctor.id}
          doctorName={absencesDoctor.fullName}
          onClose={() => setAbsencesDoctor(null)}
        />
      )}
    </div>
  );
}
