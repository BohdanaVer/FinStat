import { useState } from 'react';
import NavBar from '../components/NavBar';
import { apiErr } from '../utils/apiError';
import { currentMonth, isValidPeriod, prevMonth, nextMonth } from '../utils/period';
import { hrApi, type PlanReportDto, type PlanRowDto } from '../api/hr';

/** 13.200000 -> "13.2"; 19.211982 -> "19.2120" */
const fmtPlan = (n: number) => {
  const v = Number(n);
  if (Number.isInteger(v)) return String(v);
  return v.toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
};

function DoctorRow({ row }: { row: PlanRowDto }) {
  const [open, setOpen] = useState(false);
  const hasProfessions = row.professions.length > 0;

  return (
    <>
      <tr className="border-b border-gray-100 hover:bg-gray-50">
        <td className="px-3 py-2">
          <button
            onClick={() => setOpen((o) => !o)}
            disabled={!hasProfessions}
            className="text-xs text-gray-400 hover:text-gray-600 disabled:opacity-30 w-4"
            title={hasProfessions ? 'Показати професії' : 'Немає професій'}
          >
            {open ? '▾' : '▸'}
          </button>
        </td>
        <td className="px-3 py-2">
          <div className="flex items-center gap-1.5">
            <span className="text-sm text-gray-800">{row.fullName}</span>
            {row.isHead && (
              <span className="text-xs font-medium px-1.5 py-0.5 rounded bg-amber-100 text-amber-700">
                Завідувач
              </span>
            )}
          </div>
          {!hasProfessions && (
            <span className="text-xs text-gray-400 italic">Немає професій у цьому місяці</span>
          )}
        </td>
        <td className="px-3 py-2 text-right text-gray-600">{fmtPlan(row.basePlan)}</td>
        <td className="px-3 py-2 text-right text-gray-600">
          {row.isHead ? (
            <span className="text-amber-700">{fmtPlan(row.headAdjustedPlan)}</span>
          ) : (
            <span className="text-gray-300">—</span>
          )}
        </td>
        <td className="px-3 py-2 text-right text-gray-600">
          {row.absenceDays > 0 ? (
            <span title={`Відпустка ${row.vacationDays}, лікарняний ${row.sickDays}, відрядження ${row.businessTripDays}`}>
              {row.absenceDays}
            </span>
          ) : (
            <span className="text-gray-300">0</span>
          )}
        </td>
        <td className="px-3 py-2 text-right font-semibold text-gray-900">{fmtPlan(row.finalPlan)}</td>
      </tr>

      {open && hasProfessions && (
        <tr className="bg-gray-50 border-b border-gray-100">
          <td />
          <td colSpan={5} className="px-3 py-2">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-gray-400">
                  <th className="py-1 font-medium">Професія</th>
                  <th className="py-1 font-medium text-right">Ставка</th>
                  <th className="py-1 font-medium text-right">План на 1 ставку</th>
                  <th className="py-1 font-medium text-right">Внесок</th>
                </tr>
              </thead>
              <tbody>
                {row.professions.map((p) => (
                  <tr key={p.professionName} className="text-gray-600">
                    <td className="py-1">{p.professionName}</td>
                    <td className="py-1 text-right">{Number(p.rate)}</td>
                    <td className="py-1 text-right">{fmtPlan(p.planPerRate)}</td>
                    <td className="py-1 text-right font-medium text-gray-800">{fmtPlan(p.planContribution)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </td>
        </tr>
      )}
    </>
  );
}

export default function HrPlanPage() {
  const [month, setMonth] = useState(() => localStorage.getItem('hr_month') ?? currentMonth());
  const [monthInput, setMonthInput] = useState(month);
  const [report, setReport] = useState<PlanReportDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(
    () => localStorage.getItem('hr_plan_sidebar') !== 'closed',
  );

  const toggleSidebar = () => {
    const next = !sidebarOpen;
    setSidebarOpen(next);
    localStorage.setItem('hr_plan_sidebar', next ? 'open' : 'closed');
  };

  const changeMonth = (m: string) => {
    setMonth(m);
    setMonthInput(m);
    localStorage.setItem('hr_month', m);
  };

  const handleMonthInput = (value: string) => {
    setMonthInput(value);
    if (isValidPeriod(value)) changeMonth(value);
  };

  const calculate = () => {
    if (!isValidPeriod(month)) {
      setError('Невірний формат місяця (очікується РРРР-ММ)');
      return;
    }
    setLoading(true);
    setError('');
    hrApi
      .calculatePlan(month)
      .then(setReport)
      .catch((err) => setError(apiErr(err)))
      .finally(() => setLoading(false));
  };

  const departments = report?.departments ?? [];

  return (
    <div className="h-screen flex flex-col bg-gray-50">
      <NavBar />

      <div className="bg-white border-b border-gray-200 px-5 py-4 flex items-center gap-4 shrink-0">
        <h1 className="text-lg font-semibold text-gray-800 flex-1">План</h1>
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
          <button
            onClick={calculate}
            disabled={loading}
            className="ml-2 px-4 h-7 text-sm bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg"
          >
            {loading ? 'Обрахунок...' : 'Розрахувати'}
          </button>
        </div>
      </div>

      <div className="flex flex-1 min-h-0">
        {sidebarOpen ? (
          <aside className="w-56 shrink-0 bg-white border-r border-gray-200 flex flex-col">
            <div className="flex items-center justify-between px-3 py-2 border-b border-gray-100 shrink-0">
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Підсумки</span>
              <button onClick={toggleSidebar} className="text-gray-400 hover:text-gray-600 text-sm px-1" title="Згорнути">‹</button>
            </div>
            <div className="flex-1 overflow-y-auto">
              {!report ? (
                <p className="text-sm text-gray-400 italic p-3">Натисніть «Розрахувати»</p>
              ) : (
                <>
                  <div className="px-3 py-3 border-b border-gray-100">
                    <div className="text-xs text-gray-400">Робочих днів у {report.month}</div>
                    <div className="text-lg font-semibold text-gray-800">{report.workingDays}</div>
                  </div>
                  <ul>
                    {departments.map((d) => (
                      <li key={d.id}>
                        <a
                          href={`#plan-dept-${d.id}`}
                          className="block px-3 py-2 text-sm border-b border-gray-100 text-gray-600 hover:bg-gray-50 hover:text-gray-800 transition-colors"
                        >
                          <span className="truncate block">{d.name}</span>
                          <span className="text-xs text-gray-400">{fmtPlan(d.totalPlan)}</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                  <div className="px-3 py-3 border-t border-gray-200">
                    <div className="text-xs text-gray-400">Разом по закладу</div>
                    <div className="text-lg font-semibold text-blue-700">{fmtPlan(report.grandTotal)}</div>
                  </div>
                </>
              )}
            </div>
          </aside>
        ) : (
          <div className="w-9 shrink-0 bg-white border-r border-gray-200 flex flex-col items-center pt-3">
            <button onClick={toggleSidebar} className="text-gray-400 hover:text-gray-600 text-sm px-1" title="Розгорнути">›</button>
          </div>
        )}

        <main className="flex-1 overflow-y-auto px-6 py-6">
          {error && (
            <div className="mb-4 flex items-start gap-2 bg-red-50 border border-red-200 rounded-lg px-4 py-2">
              <p className="text-sm text-red-700 flex-1">{error}</p>
              <button onClick={() => setError('')} className="text-sm text-red-400 hover:text-red-600">✕</button>
            </div>
          )}

          {!report && !loading && (
            <p className="text-sm text-gray-400 italic">
              Оберіть місяць і натисніть «Розрахувати», щоб побачити план по відділеннях.
            </p>
          )}

          {loading && <p className="text-sm text-gray-500">Обрахунок...</p>}

          {report && !loading && (
            <div className="flex flex-col gap-4">
              {departments.length === 0 && (
                <p className="text-sm text-gray-400 italic">Немає відділень.</p>
              )}
              {departments.map((dept) => (
                <section
                  key={dept.id}
                  id={`plan-dept-${dept.id}`}
                  className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden"
                >
                  <header className="flex items-center gap-2 px-3 py-2.5 border-b border-gray-200">
                    <h2 className="text-sm font-semibold text-gray-800 flex-1 truncate">{dept.name}</h2>
                    <span className="text-xs text-gray-400">Підсумок:</span>
                    <span className="text-sm font-semibold text-gray-900">{fmtPlan(dept.totalPlan)}</span>
                  </header>

                  {dept.rows.length === 0 ? (
                    <p className="text-sm text-gray-400 italic px-3 py-3">
                      Немає лікарів у цьому місяці
                    </p>
                  ) : (
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50 border-b border-gray-200">
                        <tr className="text-left text-xs text-gray-500 uppercase tracking-wider">
                          <th className="px-3 py-2 w-8" />
                          <th className="px-3 py-2 font-semibold">Лікар</th>
                          <th className="px-3 py-2 font-semibold text-right">Загальний план</th>
                          <th className="px-3 py-2 font-semibold text-right">Поправка завідувача</th>
                          <th className="px-3 py-2 font-semibold text-right">Пропуски (р.д.)</th>
                          <th className="px-3 py-2 font-semibold text-right">План</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dept.rows.map((row) => (
                          <DoctorRow key={row.doctorId} row={row} />
                        ))}
                      </tbody>
                    </table>
                  )}
                </section>
              ))}

              {departments.length > 0 && (
                <div className="bg-white border border-gray-200 rounded-xl shadow-sm px-3 py-3 flex items-center">
                  <span className="text-sm font-semibold text-gray-800 flex-1">Разом по закладу</span>
                  <span className="text-base font-semibold text-blue-700">{fmtPlan(report.grandTotal)}</span>
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
