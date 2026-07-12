// Read-only, 100%-Ukrainian preview of the formula ("як в Екселі" half of the hybrid editor).

import type { CoefficientDefinitionDto } from '../../api/coefficients';
import type { Slot } from './ast';
import { astToText } from './astToText';
import { buildLabels, type ColumnOption, type ReportColumnOption } from './labels';

interface FormulaPreviewProps {
  node: Slot;
  columns: ColumnOption[];
  coefficients: CoefficientDefinitionDto[];
  reportColumns?: ReportColumnOption[];
}

export default function FormulaPreview({ node, columns, coefficients, reportColumns = [] }: FormulaPreviewProps) {
  const labels = buildLabels(columns, coefficients, reportColumns);
  const text = node == null ? 'Формула ще не побудована' : astToText(node, labels);
  return (
    <div className="flex items-start gap-2 text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
      <span className="shrink-0 select-none" title="Як читається формула">📖</span>
      <span className={node == null ? 'text-gray-400 italic' : 'text-slate-700 leading-relaxed'}>{text}</span>
    </div>
  );
}
