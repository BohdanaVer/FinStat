// Discriminated union of formula AST nodes — the source of truth for a formula.
// The backend (FormulaCompiler.java) compiles this tree to SpEL; node types mirror it 1:1.
// An unfilled slot is `null`; the editor renders it as a "＋" placeholder.

export type Slot = FormulaNode | null;

export interface NumNode { type: 'NUM'; value: string; }
export interface TextNode { type: 'TEXT'; value: string; }
export interface NullNode { type: 'NULL'; }
export interface BoolNode { type: 'BOOL'; value: boolean; }
export interface ColNode { type: 'COL'; key: string; }
export interface CoefNode { type: 'COEF'; key: string; }
export interface TextCoefNode { type: 'TEXTCOEF'; key: string; }
export interface MapValNode { type: 'MAPVAL'; coef: string; field: string; byKey: Slot; }

export type NaryType = 'ADD' | 'SUB' | 'MUL' | 'DIV' | 'AND' | 'OR';
export interface NaryNode { type: NaryType; operands: Slot[]; }

export type CmpType = 'GT' | 'GE' | 'LT' | 'LE' | 'EQ' | 'NE';
export interface CmpNode { type: CmpType; left: Slot; right: Slot; }

export interface NotNode { type: 'NOT'; operand: Slot; }
export interface IfNode { type: 'IF'; condition: Slot; then: Slot; else: Slot; }

export interface InListNode { type: 'IN_LIST'; coef: string; byKey: Slot; }
export interface StartsWithAnyNode { type: 'STARTS_WITH_ANY'; text: Slot; coefKeys: string; }
export interface ContainsNode { type: 'CONTAINS'; text: Slot; substring: Slot; }
export interface ArrayLenNode { type: 'ARRAY_LEN'; array: Slot; }
export interface ArrayContainsNode { type: 'ARRAY_CONTAINS'; array: Slot; value: Slot; }
export interface IsNullNode { type: 'IS_NULL'; operand: Slot; }
export interface CoalesceNode { type: 'COALESCE'; value: Slot; fallback: Slot; }
export interface RawNode { type: 'RAW'; expr: string; }
export interface RefNode { type: 'REF'; columnId: string; }

export type FormulaNode =
  | NumNode | TextNode | NullNode | BoolNode | ColNode | CoefNode | TextCoefNode | MapValNode
  | NaryNode | CmpNode | NotNode | IfNode
  | InListNode | StartsWithAnyNode | ContainsNode | ArrayLenNode | ArrayContainsNode
  | IsNullNode | CoalesceNode | RawNode | RefNode;

export type NodeType = FormulaNode['type'];

/** What a slot expects — filters which blocks the insert menu offers. */
export type Kind = 'value' | 'bool';

// ─── factories ────────────────────────────────────────────────────────────────

export const makeNum = (value = ''): NumNode => ({ type: 'NUM', value });
export const makeText = (value = ''): TextNode => ({ type: 'TEXT', value });
export const makeNull = (): NullNode => ({ type: 'NULL' });
export const makeBool = (value: boolean): BoolNode => ({ type: 'BOOL', value });
export const makeCol = (key: string): ColNode => ({ type: 'COL', key });
export const makeCoef = (key: string): CoefNode => ({ type: 'COEF', key });
export const makeTextCoef = (key: string): TextCoefNode => ({ type: 'TEXTCOEF', key });
export const makeMapVal = (coef: string, field: string): MapValNode => ({ type: 'MAPVAL', coef, field, byKey: null });
export const makeNary = (type: NaryType): NaryNode => ({ type, operands: [null, null] });
export const makeCmp = (type: CmpType): CmpNode => ({ type, left: null, right: null });
export const makeNot = (): NotNode => ({ type: 'NOT', operand: null });
export const makeIf = (): IfNode => ({ type: 'IF', condition: null, then: null, else: null });
export const makeInList = (coef: string): InListNode => ({ type: 'IN_LIST', coef, byKey: null });
export const makeStartsWithAny = (coefKeys: string): StartsWithAnyNode => ({ type: 'STARTS_WITH_ANY', text: null, coefKeys });
export const makeContains = (): ContainsNode => ({ type: 'CONTAINS', text: null, substring: null });
export const makeArrayLen = (): ArrayLenNode => ({ type: 'ARRAY_LEN', array: null });
export const makeArrayContains = (): ArrayContainsNode => ({ type: 'ARRAY_CONTAINS', array: null, value: null });
export const makeIsNull = (): IsNullNode => ({ type: 'IS_NULL', operand: null });
export const makeCoalesce = (): CoalesceNode => ({ type: 'COALESCE', value: null, fallback: null });
export const makeRaw = (expr = ''): RawNode => ({ type: 'RAW', expr });
export const makeRef = (columnId: string): RefNode => ({ type: 'REF', columnId });

// ─── kind classification ────────────────────────────────────────────────────

const BOOL_TYPES: ReadonlySet<NodeType> = new Set<NodeType>([
  'BOOL',
  'GT', 'GE', 'LT', 'LE', 'EQ', 'NE', 'AND', 'OR', 'NOT',
  'IN_LIST', 'STARTS_WITH_ANY', 'CONTAINS', 'ARRAY_CONTAINS', 'IS_NULL',
]);

export const producesBool = (t: NodeType): boolean => BOOL_TYPES.has(t);

// ─── normalization (legacy {raw:"..."} → RAW) ─────────────────────────────────

export function normalizeAst(raw: Record<string, unknown> | null | undefined): FormulaNode | null {
  if (!raw || Object.keys(raw).length === 0) return null;
  if (typeof raw.type === 'string') {
    if (raw.type === 'EMPTY') return null;
    return raw as unknown as FormulaNode;
  }
  if (typeof raw.raw === 'string') return { type: 'RAW', expr: raw.raw };
  return null;
}

/** Marker sent to the backend to explicitly clear a previously-saved formula/condition/filter. */
export const EMPTY_AST: Record<string, unknown> = { type: 'EMPTY' };

// ─── completeness (gate the Save button) ──────────────────────────────────────

/** True when every required slot is filled and every required literal is non-blank. */
export function isComplete(node: Slot): boolean {
  if (node == null) return false;
  switch (node.type) {
    case 'NULL': return true;
    case 'BOOL': return true;
    case 'NUM': return node.value.trim() !== '' && !Number.isNaN(Number(node.value));
    case 'TEXT': return true;
    case 'COL': return !!node.key;
    case 'COEF':
    case 'TEXTCOEF': return !!node.key;
    case 'MAPVAL': return !!node.coef && !!node.field && isComplete(node.byKey);
    case 'ADD': case 'SUB': case 'MUL': case 'DIV': case 'AND': case 'OR':
      return node.operands.length >= 1 && node.operands.every(isComplete);
    case 'GT': case 'GE': case 'LT': case 'LE': case 'EQ': case 'NE':
      return isComplete(node.left) && isComplete(node.right);
    case 'NOT': return isComplete(node.operand);
    case 'IF': return isComplete(node.condition) && isComplete(node.then) && isComplete(node.else);
    case 'IN_LIST': return !!node.coef && isComplete(node.byKey);
    case 'STARTS_WITH_ANY': return !!node.coefKeys && isComplete(node.text);
    case 'CONTAINS': return isComplete(node.text) && isComplete(node.substring);
    case 'ARRAY_LEN': return isComplete(node.array);
    case 'ARRAY_CONTAINS': return isComplete(node.array) && isComplete(node.value);
    case 'IS_NULL': return isComplete(node.operand);
    case 'COALESCE': return isComplete(node.value) && isComplete(node.fallback);
    case 'RAW': return node.expr.trim() !== '';
    case 'REF': return !!node.columnId;
    default: return false;
  }
}

/** Serialize the root for the API: a real AST, or the EMPTY marker when nothing is built. */
export function toApiAst(node: Slot): Record<string, unknown> {
  return (node ?? EMPTY_AST) as Record<string, unknown>;
}
