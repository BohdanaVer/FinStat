import { useEffect, useState } from 'react';
import { getZvitStats, type ZvitStatsDto } from '../../api/import';

const UA_MONTHS = [
  'січень','лютий','березень','квітень','травень','червень',
  'липень','серпень','вересень','жовтень','листопад','грудень',
];

function formatMonth(yyyyMm: string): string {
  const [y, m] = yyyyMm.split('-').map(Number);
  return `${UA_MONTHS[m - 1]} ${y}`;
}

interface Props { refreshKey?: number; }

export default function ZvitStats({ refreshKey }: Props) {
  const [stats, setStats] = useState<ZvitStatsDto | null>(null);

  useEffect(() => {
    getZvitStats()
      .then(({ data }) => setStats(data))
      .catch(() => { /* не критично */ });
  }, [refreshKey]);

  if (!stats) return <div className="h-9 bg-gray-100 border border-gray-200 rounded-lg animate-pulse" />;

  return (
    <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-gray-500 bg-white border border-gray-200 rounded-lg px-4 py-2.5">
      <span>
        <span className="text-gray-400">Покрито звітом:</span>{' '}
        <span className="font-medium text-gray-700">
          {stats.coveredCount.toLocaleString('uk-UA')} з {stats.totalWithDateCount.toLocaleString('uk-UA')}
        </span>
      </span>

      <span>
        <span className="text-gray-400">Перший місяць зі звіту:</span>{' '}
        <span className="font-medium text-gray-700">
          {stats.firstCoveredMonth ? formatMonth(stats.firstCoveredMonth) : '—'}
        </span>
      </span>

      <span>
        <span className="text-gray-400">Останній місяць звіту:</span>{' '}
        <span className="font-medium text-gray-700">
          {stats.lastCoveredMonth ? formatMonth(stats.lastCoveredMonth) : '—'}
        </span>
      </span>

      <span>
        <span className="text-gray-400">Місяці без звіту:</span>{' '}
        {stats.uncoveredMonths.length === 0 ? (
          <span className="font-medium text-green-600">немає</span>
        ) : (
          <span className="font-medium text-amber-600">
            {stats.uncoveredMonths.map(formatMonth).join(', ')}
          </span>
        )}
      </span>
    </div>
  );
}
