import { useEffect, useState } from 'react';
import { type ImportStatsDto } from '../../api/import';

const UA_MONTHS = [
  'січень','лютий','березень','квітень','травень','червень',
  'липень','серпень','вересень','жовтень','листопад','грудень',
];

function formatMonth(yyyyMm: string): string {
  const [y, m] = yyyyMm.split('-').map(Number);
  return `${UA_MONTHS[m - 1]} ${y}`;
}

interface Props {
  loader: () => Promise<{ data: ImportStatsDto }>;
}

export default function ImportStats({ loader }: Props) {
  const [stats, setStats] = useState<ImportStatsDto | null>(null);

  useEffect(() => {
    loader()
      .then(({ data }) => setStats(data))
      .catch(() => { /* не критично */ });
  }, [loader]);

  if (!stats) return null;

  return (
    <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-gray-500 bg-white border border-gray-200 rounded-lg px-4 py-2.5">
      <span>
        <span className="text-gray-400">Всього записів:</span>{' '}
        <span className="font-medium text-gray-700">{stats.totalCount.toLocaleString('uk-UA')}</span>
      </span>

      <span>
        <span className="text-gray-400">Перший місяць:</span>{' '}
        <span className="font-medium text-gray-700">
          {stats.firstMonth ? formatMonth(stats.firstMonth) : '—'}
        </span>
      </span>

      <span>
        <span className="text-gray-400">Останній місяць:</span>{' '}
        <span className="font-medium text-gray-700">
          {stats.lastMonth ? formatMonth(stats.lastMonth) : '—'}
        </span>
      </span>

      <span>
        <span className="text-gray-400">Пропущені місяці:</span>{' '}
        {stats.missingMonths.length === 0 ? (
          <span className="font-medium text-green-600">немає</span>
        ) : (
          <span className="font-medium text-amber-600">
            {stats.missingMonths.map(formatMonth).join(', ')}
          </span>
        )}
      </span>
    </div>
  );
}
