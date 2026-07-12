// Builds the human-label lookup used by both the block editor and the text preview,
// from the data columns (dictionary) and the coefficients of the selected package.

import type { CoefficientDefinitionDto } from '../../api/coefficients';
import type { FormulaLabels } from './astToText';

export interface ColumnOption { key: string; label: string; source?: string; boolean?: boolean; }
export interface ReportColumnOption { id: string; displayName: string; }

export function buildLabels(
  columns: ColumnOption[],
  coeffs: CoefficientDefinitionDto[],
  reportColumns: ReportColumnOption[] = [],
): FormulaLabels {
  const colMap = new Map(columns.map(c => [c.key, c.label]));
  const coefMap = new Map(coeffs.map(c => [c.internalKey, c.displayName]));
  const reportColMap = new Map(reportColumns.map(c => [c.id, c.displayName]));
  return {
    column: key => colMap.get(key) ?? key,
    coefficient: key => coefMap.get(key) ?? key,
    // For MAP coefficients the value-field name is itself the human header the user typed.
    mapValue: (coefKey, field) => {
      const name = coefMap.get(coefKey);
      return name ? `${name}: ${field}` : field;
    },
    reportColumn: id => reportColMap.get(id) ?? '(колонка)',
  };
}
