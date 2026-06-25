import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import ImportPreviewStep from '../components/import/ImportPreviewStep';
import ImportMappingStep from '../components/import/ImportMappingStep';
import MedicalCasesTable, { type TableState } from '../components/import/MedicalCasesTable';
import MappingManagementScreen from '../components/import/MappingManagementScreen';

type Tab = 'import' | 'cases' | 'mapping';
type Step = 0 | 1 | 2;

interface WizardState {
  file: File;
  headerRowIndex: number;
  tableTypeId: number;
  tableTypeCode: string;
}

export default function ImportPage() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('import');
  const [step, setStep] = useState<Step>(0);
  const [wizard, setWizard] = useState<WizardState | null>(null);
  const [tableState, setTableState] = useState<TableState | undefined>(undefined);

  const handleLogout = () => { logout(); navigate('/login'); };

  const handlePreviewConfirm = (file: File, headerRowIndex: number, tableTypeId: number, tableTypeCode: string) => {
    setWizard({ file, headerRowIndex, tableTypeId, tableTypeCode });
    setStep(1);
  };

  const handleMappingDone = () => setStep(2);

  const resetImport = () => {
    setStep(0);
    setWizard(null);
  };

  const tabs: { id: Tab; label: string }[] = [
    { id: 'import', label: 'Імпорт файлу' },
    { id: 'cases', label: 'Медичні епізоди' },
    { id: 'mapping', label: 'Керування мапінгом' },
  ];

  const stepLabels = ['Вибір файлу та шапки', 'Тріаж та мапінг', 'Результат'];

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <header className="bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between">
        <span className="text-sm font-semibold text-gray-700">FinStat — АСУ</span>
        <button onClick={handleLogout} className="text-xs text-gray-400 hover:text-red-500 transition-colors">
          Вийти
        </button>
      </header>

      <nav className="bg-white border-b border-gray-200 px-6 flex gap-6">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`py-3 text-sm font-medium border-b-2 transition-colors ${
              tab === t.id
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </nav>

      <main className="flex-1 px-6 py-6 max-w-6xl mx-auto w-full">
        {tab === 'import' && (
          <div className="flex flex-col gap-6">
            {/* Step indicator */}
            <div className="flex items-center gap-2">
              {stepLabels.map((label, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <div className={`flex items-center justify-center w-6 h-6 rounded-full text-xs font-semibold ${
                    step === idx ? 'bg-blue-600 text-white' :
                    step > idx ? 'bg-green-500 text-white' :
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
              <ImportMappingStep
                file={wizard.file}
                headerRowIndex={wizard.headerRowIndex}
                tableTypeId={wizard.tableTypeId}
                tableTypeCode={wizard.tableTypeCode}
                onDone={handleMappingDone}
                onCancel={resetImport}
              />
            )}

            {step === 2 && (
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-green-700 font-medium">Файл успішно імпортовано!</p>
                  <button
                    onClick={resetImport}
                    className="text-xs px-4 py-2 border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50"
                  >
                    Імпортувати ще один файл
                  </button>
                </div>
                <MedicalCasesTable tableState={tableState} onTableStateChange={setTableState} />
              </div>
            )}
          </div>
        )}

        {tab === 'cases' && (
          <MedicalCasesTable tableState={tableState} onTableStateChange={setTableState} />
        )}
        {tab === 'mapping' && <MappingManagementScreen />}
      </main>
    </div>
  );
}
