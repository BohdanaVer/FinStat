import { useState } from 'react';
import NavBar from '../components/NavBar';
import ImportPreviewStep from '../components/import/ImportPreviewStep';
import ImportMappingStep from '../components/import/ImportMappingStep';
import DoctorMappingStep from '../components/import/DoctorMappingStep';
import MedicalCasesTable from '../components/import/MedicalCasesTable';
import MappingManagementScreen from '../components/import/MappingManagementScreen';
import AdjustmentsTable from '../components/import/AdjustmentsTable';
import { saveMapping } from '../api/import';

type Tab = 'import' | 'cases' | 'adjustments' | 'mapping';
type Step = 0 | 1 | 2;

interface WizardState {
  file: File;
  headerRowIndex: number;
  tableTypeId: number;
  tableTypeCode: string;
}

function readTab(): Tab {
  const saved = localStorage.getItem('import_tab');
  if (saved === 'cases' || saved === 'adjustments' || saved === 'mapping') return saved;
  return 'import';
}

const tabs: { id: Tab; label: string }[] = [
  { id: 'import',      label: 'Імпорт файлу' },
  { id: 'cases',       label: 'Медичні епізоди' },
  { id: 'adjustments', label: 'Перерахунки' },
  { id: 'mapping',     label: 'Керування мапінгом' },
];

const stepLabels = ['Вибір файлу та шапки', 'Тріаж та мапінг', 'Результат'];

export default function ImportPage() {
  const [tab, setTab] = useState<Tab>(readTab);
  const [step, setStep] = useState<Step>(0);
  const [wizard, setWizard] = useState<WizardState | null>(null);
  // Крок 1 має дві фази: зіставлення колонок → (за потреби) зіставлення лікарів.
  const [mappingPhase, setMappingPhase] = useState<'columns' | 'doctors'>('columns');
  const [columnMappings, setColumnMappings] = useState<Record<string, string>>({});
  const [importError, setImportError] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(
    () => localStorage.getItem('import_sidebar') !== 'closed'
  );

  const switchTab = (t: Tab) => {
    setTab(t);
    localStorage.setItem('import_tab', t);
  };

  const toggleSidebar = () => {
    const next = !sidebarOpen;
    setSidebarOpen(next);
    localStorage.setItem('import_sidebar', next ? 'open' : 'closed');
  };

  const handlePreviewConfirm = (file: File, headerRowIndex: number, tableTypeId: number, tableTypeCode: string) => {
    setWizard({ file, headerRowIndex, tableTypeId, tableTypeCode });
    setMappingPhase('columns');
    setColumnMappings({});
    setImportError(null);
    setStep(1);
  };

  // Колонки зіставлені: якщо у звіті є лікар — переходимо до їх зіставлення, інакше одразу імпортуємо.
  const handleColumnsMapped = async (merged: Record<string, string>) => {
    if (!wizard) return;
    setColumnMappings(merged);
    const hasDoctor = Object.values(merged).includes('doctor_name');
    if (wizard.tableTypeCode !== 'PERERAKHUNOK' && hasDoctor) {
      setMappingPhase('doctors');
      return;
    }
    try {
      setImportError(null);
      await saveMapping(wizard.file, {
        tableTypeId: wizard.tableTypeId,
        headerRowIndex: wizard.headerRowIndex,
        mappings: merged,
      });
      setStep(2);
    } catch {
      setImportError('Помилка при збереженні мапінгу');
    }
  };

  const handleMappingDone = () => setStep(2);
  const resetImport = () => { setStep(0); setWizard(null); setMappingPhase('columns'); setColumnMappings({}); setImportError(null); };

  return (
    <div className="h-screen flex flex-col bg-gray-50">
      <NavBar />

      {/* Page header bar — unified across all pages */}
      <div className="bg-white border-b border-gray-200 px-5 py-4 flex items-center gap-4 shrink-0">
        <h1 className="text-lg font-semibold text-gray-800">Імпорт</h1>
      </div>

      <div className="flex flex-1 min-h-0">
        {/* Sidebar */}
        {sidebarOpen ? (
          <aside className="w-56 shrink-0 bg-white border-r border-gray-200 flex flex-col">
            {/* Sidebar header with collapse */}
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-gray-100">
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Розділи</span>
              <button
                onClick={toggleSidebar}
                className="text-gray-400 hover:text-gray-600 text-sm leading-none px-1"
                title="Згорнути"
              >
                ‹
              </button>
            </div>
            <nav className="flex flex-col py-1">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  onClick={() => switchTab(t.id)}
                  className={`text-left px-4 py-2.5 text-sm transition-colors ${
                    tab === t.id
                      ? 'bg-blue-50 text-blue-700 font-medium border-r-2 border-blue-600'
                      : 'text-gray-600 hover:bg-gray-50 hover:text-gray-800'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </nav>
          </aside>
        ) : (
          <div className="w-9 shrink-0 bg-white border-r border-gray-200 flex flex-col items-center pt-3">
            <button
              onClick={toggleSidebar}
              className="text-gray-400 hover:text-gray-600 text-sm px-1"
              title="Розгорнути"
            >
              ›
            </button>
          </div>
        )}

        {/* Main content */}
        <main className="flex-1 overflow-y-auto px-6 py-6">
          {tab === 'import' && (
            <div className="flex flex-col gap-6">
              <div className="flex items-center gap-2">
                {stepLabels.map((label, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <div className={`flex items-center justify-center w-6 h-6 rounded-full text-xs font-semibold ${
                      step === idx ? 'bg-blue-600 text-white' :
                      step > idx  ? 'bg-green-500 text-white' :
                      'bg-gray-200 text-gray-500'
                    }`}>
                      {step > idx ? '✓' : idx + 1}
                    </div>
                    <span className={`text-xs ${step === idx ? 'text-blue-600 font-medium' : 'text-gray-400'}`}>
                      {label}
                    </span>
                    {idx < stepLabels.length - 1 && <span className="text-gray-300 mx-1">→</span>}
                  </div>
                ))}
                {wizard && step > 0 && (
                  <span className="ml-4 text-xs text-gray-400 border border-gray-200 rounded-full px-2 py-0.5">
                    {wizard.tableTypeCode === 'ROZSHYFROVKA' ? 'Розшифровка'
                      : wizard.tableTypeCode === 'ZVIT' ? 'Звіт'
                      : 'Перерахунок'}
                  </span>
                )}
              </div>

              {step === 0 && <ImportPreviewStep onConfirm={handlePreviewConfirm} />}
              {step === 1 && wizard && (
                <>
                  {importError && <p className="text-sm text-red-500">{importError}</p>}
                  {mappingPhase === 'columns' ? (
                    <ImportMappingStep
                      file={wizard.file}
                      headerRowIndex={wizard.headerRowIndex}
                      tableTypeId={wizard.tableTypeId}
                      tableTypeCode={wizard.tableTypeCode}
                      onColumnsMapped={handleColumnsMapped}
                      onCancel={resetImport}
                    />
                  ) : (
                    <DoctorMappingStep
                      file={wizard.file}
                      headerRowIndex={wizard.headerRowIndex}
                      tableTypeId={wizard.tableTypeId}
                      columnMappings={columnMappings}
                      onDone={handleMappingDone}
                      onBack={() => setMappingPhase('columns')}
                    />
                  )}
                </>
              )}
              {step === 2 && (
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between">
                    <p className="text-sm text-green-700 font-medium">Файл успішно імпортовано!</p>
                    <button onClick={resetImport} className="text-xs px-4 py-2 border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50">
                      Імпортувати ще один файл
                    </button>
                  </div>
                  <MedicalCasesTable />
                </div>
              )}
            </div>
          )}

          {/* Keep mounted to avoid re-fetch on tab switch */}
          <div className={tab === 'cases' ? '' : 'hidden'}>
            <MedicalCasesTable />
          </div>
          <div className={tab === 'adjustments' ? '' : 'hidden'}>
            <AdjustmentsTable />
          </div>
          <div className={tab === 'mapping' ? '' : 'hidden'}>
            <MappingManagementScreen />
          </div>
        </main>
      </div>
    </div>
  );
}
