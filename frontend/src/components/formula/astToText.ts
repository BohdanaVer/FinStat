// Renders a formula AST as a readable, 100%-Ukrainian one-liner for the live preview
// ("як в Екселі" half of the hybrid editor). Never emits technical keys — only human labels.

import type { FormulaNode, Slot, NodeType } from './ast';
import { OP_SYMBOL } from './BLOCK_LABELS';

export interface FormulaLabels {
  /** Human label of a data column by its systemKey (falls back to the key). */
  column: (key: string) => string;
  /** Human displayName of a coefficient by its internalKey (falls back to the key). */
  coefficient: (key: string) => string;
  /** Human label of a MAP value field (falls back to the field name). */
  mapValue: (coefKey: string, field: string) => string;
  /** Human displayName of another report column by its id (for REF nodes). */
  reportColumn: (id: string) => string;
}

const HOLE = '⟨…⟩';

const COMPOUND: ReadonlySet<NodeType> = new Set<NodeType>([
  'ADD', 'SUB', 'MUL', 'DIV', 'GT', 'GE', 'LT', 'LE', 'EQ', 'NE', 'AND', 'OR', 'IF',
]);

function wrap(node: Slot, labels: FormulaLabels): string {
  if (node && COMPOUND.has(node.type)) return '(' + astToText(node, labels) + ')';
  return astToText(node, labels);
}

export function astToText(node: Slot, labels: FormulaLabels): string {
  if (node == null) return HOLE;
  const n: FormulaNode = node;
  switch (n.type) {
    case 'NUM': return n.value.trim() === '' ? HOLE : n.value.trim();
    case 'TEXT': return `«${n.value}»`;
    case 'NULL': return 'нічого';
    case 'BOOL': return n.value ? 'так' : 'ні';
    case 'COL': return labels.column(n.key);
    case 'COEF': return labels.coefficient(n.key);
    case 'TEXTCOEF': return labels.coefficient(n.key);
    case 'MAPVAL': return `${labels.mapValue(n.coef, n.field)} за ${wrap(n.byKey, labels)}`;

    case 'GT': case 'GE': case 'LT': case 'LE': case 'EQ': case 'NE':
      return `${wrap(n.left, labels)} ${OP_SYMBOL[n.type] ?? '?'} ${wrap(n.right, labels)}`;

    case 'ADD': case 'SUB': case 'MUL': case 'DIV': case 'AND': case 'OR':
      return n.operands.map((o: Slot) => wrap(o, labels)).join(` ${OP_SYMBOL[n.type] ?? '?'} `);

    case 'NOT': return `НЕ (${astToText(n.operand, labels)})`;
    case 'IF':
      return `ЯКЩО ${astToText(n.condition, labels)}, ТО ${wrap(n.then, labels)}, ІНАКШЕ ${wrap(n.else, labels)}`;

    case 'IN_LIST': return `${wrap(n.byKey, labels)} є у списку «${labels.coefficient(n.coef)}»`;
    case 'STARTS_WITH_ANY': return `${wrap(n.text, labels)} починається з коду зі списку «${labels.coefficient(n.coefKeys)}»`;
    case 'CONTAINS': return `${wrap(n.text, labels)} містить ${wrap(n.substring, labels)}`;
    case 'ARRAY_LEN': return `кількість елементів у ${wrap(n.array, labels)}`;
    case 'ARRAY_CONTAINS': return `${wrap(n.array, labels)} містить ${wrap(n.value, labels)}`;
    case 'IS_NULL': return `${wrap(n.operand, labels)} — порожнє`;
    case 'COALESCE': return `${wrap(n.value, labels)} або ${wrap(n.fallback, labels)}`;
    case 'RAW': return n.expr.trim() === '' ? HOLE : `розширений вираз: ${n.expr.trim()}`;
    case 'REF': return `[${labels.reportColumn(n.columnId)}]`;
    default: return HOLE;
  }
}
