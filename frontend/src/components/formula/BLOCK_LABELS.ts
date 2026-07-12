// Ukrainian labels, colours and symbols for formula blocks. Kept in one place so the block
// editor and the text preview stay in sync (per UX rule: technical keys never reach the UI).

import type { NodeType } from './ast';

export type Category = 'data' | 'coef' | 'table' | 'literal' | 'op' | 'compare' | 'logic' | 'cond' | 'fn' | 'raw' | 'ref';

/** Tailwind classes per category — the visual language of the blocks. */
export const CATEGORY_STYLE: Record<Category, string> = {
  data:    'bg-sky-50 border-sky-300 text-sky-800',
  coef:    'bg-emerald-50 border-emerald-300 text-emerald-800',
  table:   'bg-violet-50 border-violet-300 text-violet-800',
  literal: 'bg-amber-50 border-amber-300 text-amber-800',
  op:      'bg-slate-100 border-slate-300 text-slate-700',
  compare: 'bg-rose-50 border-rose-300 text-rose-800',
  logic:   'bg-indigo-50 border-indigo-300 text-indigo-800',
  cond:    'bg-orange-50 border-orange-300 text-orange-800',
  fn:      'bg-teal-50 border-teal-300 text-teal-800',
  raw:     'bg-gray-100 border-gray-300 text-gray-600',
  ref:     'bg-cyan-50 border-cyan-300 text-cyan-800',
};

export const CATEGORY_OF: Record<NodeType, Category> = {
  NUM: 'literal', TEXT: 'literal', NULL: 'literal', BOOL: 'literal',
  COL: 'data',
  COEF: 'coef', TEXTCOEF: 'coef',
  MAPVAL: 'table', IN_LIST: 'table', STARTS_WITH_ANY: 'table',
  ADD: 'op', SUB: 'op', MUL: 'op', DIV: 'op',
  GT: 'compare', GE: 'compare', LT: 'compare', LE: 'compare', EQ: 'compare', NE: 'compare',
  AND: 'logic', OR: 'logic', NOT: 'logic',
  IF: 'cond',
  CONTAINS: 'fn', ARRAY_LEN: 'fn', ARRAY_CONTAINS: 'fn', IS_NULL: 'fn', COALESCE: 'fn',
  RAW: 'raw',
  REF: 'ref',
};

/** Infix symbol for operators/comparisons (also used by the text preview). */
export const OP_SYMBOL: Partial<Record<NodeType, string>> = {
  ADD: '+', SUB: '−', MUL: '×', DIV: '÷',
  GT: '>', GE: '≥', LT: '<', LE: '≤', EQ: '=', NE: '≠',
  AND: 'І', OR: 'АБО',
};

/** Short human label for a block / menu item. */
export const NODE_LABEL: Record<NodeType, string> = {
  NUM: 'Число',
  TEXT: 'Текст',
  NULL: 'Немає значення',
  BOOL: 'Булеве значення',
  COL: 'Дані рядка',
  COEF: 'Коефіцієнт',
  TEXTCOEF: 'Текстовий коефіцієнт',
  MAPVAL: 'Значення з таблиці',
  ADD: 'Сума', SUB: 'Різниця', MUL: 'Добуток', DIV: 'Частка',
  GT: 'Більше', GE: 'Більше або дорівнює', LT: 'Менше', LE: 'Менше або дорівнює',
  EQ: 'Дорівнює', NE: 'Не дорівнює',
  AND: 'І (усі умови)', OR: 'АБО (будь-яка умова)', NOT: 'НЕ (заперечення)',
  IF: 'ЯКЩО … ТО … ІНАКШЕ',
  IN_LIST: 'Є у списку',
  STARTS_WITH_ANY: 'Починається з коду зі списку',
  CONTAINS: 'Містить текст',
  ARRAY_LEN: 'Кількість елементів',
  ARRAY_CONTAINS: 'Список містить',
  IS_NULL: 'Порожнє значення',
  COALESCE: 'Перше непорожнє',
  RAW: 'Розширений вираз',
  REF: 'Колонка звіту',
};
