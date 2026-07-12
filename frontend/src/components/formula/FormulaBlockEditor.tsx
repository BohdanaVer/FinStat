// Visual block editor for formulas — the "Скретч" half of the hybrid editor.
// Produces a FormulaNode AST (source of truth); the backend compiles it to SpEL.
// A hidden "Розширено" toggle drops to a raw SpEL textarea (RAW node) for expert edge cases.

import { useState, useRef, useEffect, Fragment } from 'react';
import { createPortal } from 'react-dom';
import type { CoefficientDefinitionDto } from '../../api/coefficients';
import {
  type FormulaNode, type Slot, type Kind,
  makeNum, makeText, makeNull, makeCol, makeCoef, makeTextCoef, makeMapVal,
  makeNary, makeCmp, makeNot, makeIf, makeInList, makeStartsWithAny, makeContains,
  makeArrayLen, makeArrayContains, makeIsNull, makeCoalesce, makeRaw, makeBool, makeRef,
  producesBool,
} from './ast';
import { CATEGORY_STYLE, CATEGORY_OF, OP_SYMBOL, type Category } from './BLOCK_LABELS';
import { buildLabels, type ColumnOption, type ReportColumnOption } from './labels';
import type { FormulaLabels } from './astToText';
import FormulaPreview from './FormulaPreview';

interface Ctx {
  columns: ColumnOption[];
  coeffs: CoefficientDefinitionDto[];
  reportColumns: ReportColumnOption[];
  labels: FormulaLabels;
}

interface FormulaBlockEditorProps {
  mode: 'numeric' | 'boolean';
  value: Slot;
  onChange: (next: Slot) => void;
  columns: ColumnOption[];
  coefficients: CoefficientDefinitionDto[];
  /** Other report columns referable via REF (only offered for calculated-column formulas). */
  reportColumns?: ReportColumnOption[];
  /** Shown as a hint when coefficients are still loading / none for the package. */
  coeffsLoading?: boolean;
}

// ─── wrap operation ───────────────────────────────────────────────────────────

interface WrapOption { label: string; run: () => void; }

function buildWrapOptions(node: FormulaNode, onChange: (n: Slot) => void): WrapOption[] {
  if (producesBool(node.type)) {
    return [
      { label: 'І (AND)',           run: () => onChange({ type: 'AND', operands: [node, null] }) },
      { label: 'АБО (OR)',          run: () => onChange({ type: 'OR',  operands: [node, null] }) },
      { label: 'НЕ (NOT)',          run: () => onChange({ type: 'NOT', operand: node }) },
      { label: 'ЯКЩО — як умова',   run: () => onChange({ type: 'IF', condition: node, then: null, else: null }) },
    ];
  }
  return [
    { label: 'Сума (+)',            run: () => onChange({ type: 'ADD', operands: [node, null] }) },
    { label: 'Різниця (−)',         run: () => onChange({ type: 'SUB', operands: [node, null] }) },
    { label: 'Добуток (×)',         run: () => onChange({ type: 'MUL', operands: [node, null] }) },
    { label: 'Частка (÷)',          run: () => onChange({ type: 'DIV', operands: [node, null] }) },
    { label: 'ЯКЩО — як результат', run: () => onChange({ type: 'IF', condition: null, then: node, else: null }) },
    { label: 'Перше непорожнє',     run: () => onChange({ type: 'COALESCE', value: node, fallback: null }) },
  ];
}

// ─── insert menu model ────────────────────────────────────────────────────────

interface MenuItem { label: string; hint?: string; make: () => FormulaNode; }
interface MenuSection { title: string; category: Category; items: MenuItem[]; }

function activeCoeffs(coeffs: CoefficientDefinitionDto[], type: CoefficientDefinitionDto['coeffType']) {
  return coeffs.filter(c => c.coeffType === type && !c.isDeleted);
}

function buildMenu(expected: Kind, ctx: Ctx): MenuSection[] {
  const { columns, coeffs, reportColumns } = ctx;
  if (expected === 'bool') {
    const sections: MenuSection[] = [];
    // Boolean data fields (напр. «Внесено до статистики») — used directly as a condition (= так).
    const boolCols = columns.filter(c => c.boolean);
    if (boolCols.length) {
      sections.push({ title: 'Так/Ні поля', category: 'data', items:
        boolCols.map(c => ({ label: c.label, hint: 'поле «так/ні» — означає «= так» (для «= ні» загорни в НЕ)', make: () => makeCol(c.key) })) });
    }
    sections.push(
      { title: 'Порівняння', category: 'compare', items: [
        { label: 'більше (>)', make: () => makeCmp('GT') },
        { label: 'більше або дорівнює (≥)', make: () => makeCmp('GE') },
        { label: 'менше (<)', make: () => makeCmp('LT') },
        { label: 'менше або дорівнює (≤)', make: () => makeCmp('LE') },
        { label: 'дорівнює (=)', make: () => makeCmp('EQ') },
        { label: 'не дорівнює (≠)', make: () => makeCmp('NE') },
      ] },
      { title: 'Логіка', category: 'logic', items: [
        { label: 'І', hint: 'істина, коли виконані всі умови', make: () => makeNary('AND') },
        { label: 'АБО', hint: 'істина, коли виконана хоча б одна умова', make: () => makeNary('OR') },
        { label: 'НЕ', hint: 'заперечення — істина, коли умова хибна', make: () => makeNot() },
      ] },
    );
    const lists = activeCoeffs(coeffs, 'LIST');
    const listsAndMaps = coeffs.filter(c => (c.coeffType === 'LIST' || c.coeffType === 'MAP') && !c.isDeleted);
    if (lists.length || listsAndMaps.length) {
      sections.push({ title: 'Списки', category: 'table', items: [
        ...lists.map(c => ({ label: `є у списку «${c.displayName}»`, hint: 'чи ключ (напр., код послуги) є в цьому списку-довіднику', make: () => makeInList(c.internalKey) })),
        ...listsAndMaps.map(c => ({ label: `починається з коду зі списку «${c.displayName}»`, hint: 'чи текст починається з будь-якого коду зі списку (напр., діагноз за префіксом)', make: () => makeStartsWithAny(c.internalKey) })),
      ] });
    }
    sections.push({ title: 'Перевірки', category: 'fn', items: [
      { label: 'містить текст', hint: 'чи текст містить заданий підрядок', make: () => makeContains() },
      { label: 'список містить значення', hint: 'чи колонка-список містить задане значення', make: () => makeArrayContains() },
      { label: 'значення порожнє', hint: 'чи значення відсутнє (немає у даних)', make: () => makeIsNull() },
    ] });
    sections.push({ title: 'Булеві літерали', category: 'literal', items: [
      { label: 'Так (true)', hint: 'завжди істина', make: () => makeBool(true) },
      { label: 'Ні (false)', hint: 'завжди хибність', make: () => makeBool(false) },
    ] });
    return sections;
  }

  // expected === 'value'
  const sections: MenuSection[] = [];
  if (columns.length) {
    sections.push({ title: 'Дані рядка', category: 'data', items:
      columns.map(c => ({ label: c.label, hint: c.source, make: () => makeCol(c.key) })) });
  }
  const scalars = activeCoeffs(coeffs, 'SCALAR');
  if (scalars.length) {
    sections.push({ title: 'Коефіцієнти', category: 'coef', items:
      scalars.map(c => ({ label: c.displayName, hint: 'число з довідника коефіцієнтів пакету', make: () => makeCoef(c.internalKey) })) });
  }
  const texts = activeCoeffs(coeffs, 'TEXT');
  if (texts.length) {
    sections.push({ title: 'Текстові коефіцієнти', category: 'coef', items:
      texts.map(c => ({ label: c.displayName, hint: 'текстове значення з довідника', make: () => makeTextCoef(c.internalKey) })) });
  }
  const maps = activeCoeffs(coeffs, 'MAP');
  const mapItems: MenuItem[] = [];
  maps.forEach(c => (c.mapValueLabels ?? []).forEach(field =>
    mapItems.push({ label: `${c.displayName}: ${field}`, hint: 'значення з таблиці за ключем (оберете ключ нижче)', make: () => makeMapVal(c.internalKey, field) })));
  if (mapItems.length) {
    sections.push({ title: 'Значення з таблиць', category: 'table', items: mapItems });
  }
  if (reportColumns.length) {
    sections.push({ title: 'Колонки звіту', category: 'ref', items:
      reportColumns.map(c => ({ label: c.displayName, hint: 'вже обраховане значення іншої колонки цього звіту', make: () => makeRef(c.id) })) });
  }
  sections.push({ title: 'Операції', category: 'op', items: [
    { label: 'сума (+)', hint: 'додати кілька значень', make: () => makeNary('ADD') },
    { label: 'різниця (−)', hint: 'відняти', make: () => makeNary('SUB') },
    { label: 'добуток (×)', hint: 'помножити', make: () => makeNary('MUL') },
    { label: 'частка (÷)', hint: 'поділити', make: () => makeNary('DIV') },
  ] });
  sections.push({ title: 'Умова', category: 'cond', items: [
    { label: 'ЯКЩО … ТО … ІНАКШЕ', hint: 'обрати одне значення, якщо умова виконується, або інше — якщо ні', make: () => makeIf() },
  ] });
  sections.push({ title: 'Так/Ні', category: 'literal', items: [
    { label: 'Так (true)', hint: 'булеве значення — напр. для порівняння «поле = Так»', make: () => makeBool(true) },
    { label: 'Ні (false)', hint: 'булеве значення', make: () => makeBool(false) },
  ] });
  sections.push({ title: 'Інше', category: 'fn', items: [
    { label: 'число', hint: 'постійне число, напр. 14 або 1', make: () => makeNum('') },
    { label: 'текст', hint: 'постійний текст у лапках, напр. «так» — для порівнянь', make: () => makeText('') },
    { label: 'перше непорожнє', hint: 'запасне значення, якщо основне порожнє (напр., «значення з таблиці … або 0»)', make: () => makeCoalesce() },
    { label: 'кількість елементів у списку', hint: 'скільки значень у колонці-списку, напр. кодів втручань', make: () => makeArrayLen() },
    { label: 'немає значення', hint: 'порожнє значення (спеціальний випадок)', make: () => makeNull() },
  ] });
  return sections;
}

// ─── slot picker (portal dropdown) ────────────────────────────────────────────

function SlotPicker({ expected, ctx, onPick }: { expected: Kind; ctx: Ctx; onPick: (n: FormulaNode) => void }) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const dropRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<React.CSSProperties>({});

  const toggle = () => {
    if (!open && btnRef.current) {
      const r = btnRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - r.bottom;
      const openUp = spaceBelow < 280 && r.top > 280;
      setPos(openUp
        ? { bottom: window.innerHeight - r.top + 4, left: r.left }
        : { top: r.bottom + 4, left: r.left });
    }
    setOpen(o => !o);
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!btnRef.current?.contains(e.target as Node) && !dropRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const sections = buildMenu(expected, ctx);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={toggle}
        className={`inline-flex items-center justify-center min-w-6 h-6 px-1.5 rounded-md border border-dashed text-xs
          ${expected === 'bool' ? 'border-rose-300 text-rose-500 hover:bg-rose-50' : 'border-slate-300 text-slate-400 hover:bg-slate-50'}`}
        title={expected === 'bool' ? 'Додати умову' : 'Додати значення'}
      >
        ＋
      </button>
      {open && createPortal(
        <div
          ref={dropRef}
          className="bg-white border border-gray-200 rounded-lg shadow-xl w-72 max-h-80 overflow-y-auto py-1"
          style={{ position: 'fixed', ...pos, zIndex: 9999 }}
        >
          {sections.map(sec => (
            <div key={sec.title} className="py-0.5">
              <p className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-gray-400">{sec.title}</p>
              {sec.items.length === 0 && (
                <p className="px-3 py-1 text-xs text-gray-300 italic">—</p>
              )}
              {sec.items.map((item, i) => (
                <button
                  key={sec.title + i}
                  type="button"
                  onClick={() => { onPick(item.make()); setOpen(false); }}
                  className="w-full text-left px-3 py-1.5 text-xs hover:bg-slate-50 flex items-start gap-2"
                >
                  <span className={`w-2 h-2 rounded-full border shrink-0 mt-1 ${CATEGORY_STYLE[sec.category]}`} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{item.label}</span>
                    {item.hint && <span className="block text-[10px] text-gray-400 leading-tight">{item.hint}</span>}
                  </span>
                </button>
              ))}
            </div>
          ))}
        </div>,
        document.body
      )}
    </>
  );
}

// ─── block wrapper ────────────────────────────────────────────────────────────

function Block({ category, onDelete, wrapOptions, children }: {
  category: Category;
  onDelete?: () => void;
  wrapOptions?: WrapOption[];
  children: React.ReactNode;
}) {
  const [wrapOpen, setWrapOpen] = useState(false);
  const wrapBtnRef = useRef<HTMLButtonElement>(null);
  const dropRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<React.CSSProperties>({});

  useEffect(() => {
    if (!wrapOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!wrapBtnRef.current?.contains(e.target as Node) && !dropRef.current?.contains(e.target as Node))
        setWrapOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [wrapOpen]);

  const toggleWrap = () => {
    if (!wrapOpen && wrapBtnRef.current) {
      const r = wrapBtnRef.current.getBoundingClientRect();
      const openUp = window.innerHeight - r.bottom < 200 && r.top > 200;
      setPos(openUp ? { bottom: window.innerHeight - r.top + 4, left: r.left } : { top: r.bottom + 4, left: r.left });
    }
    setWrapOpen(o => !o);
  };

  return (
    <span className={`inline-flex flex-wrap items-center gap-1 rounded-md border px-1.5 py-0.5 align-middle ${CATEGORY_STYLE[category]}`}>
      {children}
      {wrapOptions && wrapOptions.length > 0 && (
        <>
          <button
            ref={wrapBtnRef}
            type="button"
            onClick={toggleWrap}
            className="opacity-40 hover:opacity-100 text-[11px] leading-none ml-0.5"
            title="Загорнути в…"
          >
            ⬆
          </button>
          {wrapOpen && createPortal(
            <div
              ref={dropRef}
              className="bg-white border border-gray-200 rounded-lg shadow-xl w-52 py-1"
              style={{ position: 'fixed', ...pos, zIndex: 9999 }}
            >
              <p className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-gray-400">Загорнути в…</p>
              {wrapOptions.map((opt, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => { opt.run(); setWrapOpen(false); }}
                  className="w-full text-left px-3 py-1.5 text-xs hover:bg-slate-50 text-gray-700"
                >
                  {opt.label}
                </button>
              ))}
            </div>,
            document.body
          )}
        </>
      )}
      {onDelete && (
        <button type="button" onClick={onDelete} className="opacity-40 hover:opacity-100 text-[11px] leading-none ml-0.5" title="Прибрати блок">
          ✕
        </button>
      )}
    </span>
  );
}

// A filled child or an empty "+" slot.
function SlotView({ node, expected, onChange, ctx }: { node: Slot; expected: Kind; onChange: (n: Slot) => void; ctx: Ctx }) {
  if (node == null) return <SlotPicker expected={expected} ctx={ctx} onPick={onChange} />;
  return <NodeView node={node} onChange={onChange} ctx={ctx} />;
}

// ─── recursive node renderer ──────────────────────────────────────────────────

function NodeView({ node, onChange, ctx }: { node: FormulaNode; onChange: (n: Slot) => void; ctx: Ctx }) {
  const cat = CATEGORY_OF[node.type];
  const del = () => onChange(null);
  const wrapOpts = buildWrapOptions(node, onChange);

  switch (node.type) {
    case 'NUM':
      return (
        <Block category={cat} onDelete={del} wrapOptions={wrapOpts}>
          <input
            value={node.value}
            onChange={e => onChange({ ...node, value: e.target.value })}
            inputMode="decimal"
            placeholder="0"
            className="w-14 bg-transparent text-xs text-center outline-none border-b border-amber-300 focus:border-amber-500"
          />
        </Block>
      );
    case 'TEXT':
      return (
        <Block category={cat} onDelete={del} wrapOptions={wrapOpts}>
          <span className="opacity-60">«</span>
          <input
            value={node.value}
            onChange={e => onChange({ ...node, value: e.target.value })}
            className="w-24 bg-transparent text-xs outline-none border-b border-amber-300 focus:border-amber-500"
          />
          <span className="opacity-60">»</span>
        </Block>
      );
    case 'NULL':
      return <Block category={cat} onDelete={del} wrapOptions={wrapOpts}><span className="text-xs">нічого</span></Block>;
    case 'BOOL':
      return (
        <Block category={cat} onDelete={del} wrapOptions={wrapOpts}>
          <select
            value={node.value ? 'true' : 'false'}
            onChange={e => onChange({ ...node, value: e.target.value === 'true' })}
            className="bg-transparent text-xs outline-none"
          >
            <option value="true">Так</option>
            <option value="false">Ні</option>
          </select>
        </Block>
      );
    case 'COL':
      return <Block category={cat} onDelete={del} wrapOptions={wrapOpts}><span className="text-xs font-medium">{ctx.labels.column(node.key)}</span></Block>;
    case 'COEF':
    case 'TEXTCOEF':
      return <Block category={cat} onDelete={del} wrapOptions={wrapOpts}><span className="text-xs font-medium">{ctx.labels.coefficient(node.key)}</span></Block>;
    case 'MAPVAL':
      return (
        <Block category={cat} onDelete={del} wrapOptions={wrapOpts}>
          <span className="text-xs font-medium">{ctx.labels.mapValue(node.coef, node.field)}</span>
          <span className="text-xs opacity-60">за</span>
          <SlotView node={node.byKey} expected="value" ctx={ctx} onChange={n => onChange({ ...node, byKey: n })} />
        </Block>
      );

    case 'ADD': case 'SUB': case 'MUL': case 'DIV': case 'AND': case 'OR': {
      const childKind: Kind = (node.type === 'AND' || node.type === 'OR') ? 'bool' : 'value';
      const sym = OP_SYMBOL[node.type];
      const setOperand = (i: number, n: Slot) =>
        onChange({ ...node, operands: node.operands.map((o, idx) => (idx === i ? n : o)) });
      const addOperand = () => onChange({ ...node, operands: [...node.operands, null] });
      const removeOperand = (i: number) => onChange({ ...node, operands: node.operands.filter((_, idx) => idx !== i) });
      return (
        <Block category={cat} onDelete={del} wrapOptions={wrapOpts}>
          {node.operands.map((op, i) => (
            <Fragment key={i}>
              {i > 0 && <span className="text-xs font-semibold px-0.5">{sym}</span>}
              <span className="inline-flex items-center">
                <SlotView node={op} expected={childKind} ctx={ctx} onChange={n => setOperand(i, n)} />
                {node.operands.length > 2 && (
                  <button type="button" onClick={() => removeOperand(i)} className="opacity-30 hover:opacity-100 text-[10px] ml-0.5" title="Прибрати доданок">−</button>
                )}
              </span>
            </Fragment>
          ))}
          <button type="button" onClick={addOperand} className="text-[11px] opacity-50 hover:opacity-100 ml-0.5" title="Додати ще">＋{sym}</button>
        </Block>
      );
    }

    case 'GT': case 'GE': case 'LT': case 'LE': case 'EQ': case 'NE':
      return (
        <Block category={cat} onDelete={del} wrapOptions={wrapOpts}>
          <SlotView node={node.left} expected="value" ctx={ctx} onChange={n => onChange({ ...node, left: n })} />
          <span className="text-xs font-semibold px-0.5">{OP_SYMBOL[node.type]}</span>
          <SlotView node={node.right} expected="value" ctx={ctx} onChange={n => onChange({ ...node, right: n })} />
        </Block>
      );

    case 'NOT':
      return (
        <Block category={cat} onDelete={del} wrapOptions={wrapOpts}>
          <span className="text-xs font-semibold">НЕ</span>
          <SlotView node={node.operand} expected="bool" ctx={ctx} onChange={n => onChange({ ...node, operand: n })} />
        </Block>
      );

    case 'IF':
      return (
        <Block category={cat} onDelete={del} wrapOptions={wrapOpts}>
          <span className="inline-flex flex-col gap-1 py-0.5">
            <span className="inline-flex items-center gap-1 flex-wrap">
              <span className="text-xs font-bold">ЯКЩО</span>
              <SlotView node={node.condition} expected="bool" ctx={ctx} onChange={n => onChange({ ...node, condition: n })} />
            </span>
            <span className="inline-flex items-center gap-1 flex-wrap">
              <span className="text-xs font-bold">ТО</span>
              <SlotView node={node.then} expected="value" ctx={ctx} onChange={n => onChange({ ...node, then: n })} />
            </span>
            <span className="inline-flex items-center gap-1 flex-wrap">
              <span className="text-xs font-bold">ІНАКШЕ</span>
              <SlotView node={node.else} expected="value" ctx={ctx} onChange={n => onChange({ ...node, else: n })} />
            </span>
          </span>
        </Block>
      );

    case 'IN_LIST':
      return (
        <Block category={cat} onDelete={del} wrapOptions={wrapOpts}>
          <SlotView node={node.byKey} expected="value" ctx={ctx} onChange={n => onChange({ ...node, byKey: n })} />
          <span className="text-xs">є у списку «{ctx.labels.coefficient(node.coef)}»</span>
        </Block>
      );
    case 'STARTS_WITH_ANY':
      return (
        <Block category={cat} onDelete={del} wrapOptions={wrapOpts}>
          <SlotView node={node.text} expected="value" ctx={ctx} onChange={n => onChange({ ...node, text: n })} />
          <span className="text-xs">починається з коду зі списку «{ctx.labels.coefficient(node.coefKeys)}»</span>
        </Block>
      );
    case 'CONTAINS':
      return (
        <Block category={cat} onDelete={del} wrapOptions={wrapOpts}>
          <SlotView node={node.text} expected="value" ctx={ctx} onChange={n => onChange({ ...node, text: n })} />
          <span className="text-xs">містить</span>
          <SlotView node={node.substring} expected="value" ctx={ctx} onChange={n => onChange({ ...node, substring: n })} />
        </Block>
      );
    case 'ARRAY_LEN':
      return (
        <Block category={cat} onDelete={del} wrapOptions={wrapOpts}>
          <span className="text-xs">кількість елементів у</span>
          <SlotView node={node.array} expected="value" ctx={ctx} onChange={n => onChange({ ...node, array: n })} />
        </Block>
      );
    case 'ARRAY_CONTAINS':
      return (
        <Block category={cat} onDelete={del} wrapOptions={wrapOpts}>
          <SlotView node={node.array} expected="value" ctx={ctx} onChange={n => onChange({ ...node, array: n })} />
          <span className="text-xs">містить</span>
          <SlotView node={node.value} expected="value" ctx={ctx} onChange={n => onChange({ ...node, value: n })} />
        </Block>
      );
    case 'IS_NULL':
      return (
        <Block category={cat} onDelete={del} wrapOptions={wrapOpts}>
          <SlotView node={node.operand} expected="value" ctx={ctx} onChange={n => onChange({ ...node, operand: n })} />
          <span className="text-xs">— порожнє</span>
        </Block>
      );
    case 'COALESCE':
      return (
        <Block category={cat} onDelete={del} wrapOptions={wrapOpts}>
          <SlotView node={node.value} expected="value" ctx={ctx} onChange={n => onChange({ ...node, value: n })} />
          <span className="text-xs opacity-60">або</span>
          <SlotView node={node.fallback} expected="value" ctx={ctx} onChange={n => onChange({ ...node, fallback: n })} />
        </Block>
      );
    case 'RAW':
      return (
        <Block category={cat} onDelete={del} wrapOptions={wrapOpts}>
          <span className="text-xs italic">розширений вираз</span>
        </Block>
      );
    case 'REF':
      return (
        <Block category={cat} onDelete={del} wrapOptions={wrapOpts}>
          <span className="text-xs font-medium">[{ctx.labels.reportColumn(node.columnId)}]</span>
        </Block>
      );
    default:
      return null;
  }
}

// ─── top-level editor ─────────────────────────────────────────────────────────

export default function FormulaBlockEditor({ mode, value, onChange, columns, coefficients, reportColumns = [], coeffsLoading }: FormulaBlockEditorProps) {
  const ctx: Ctx = { columns, coeffs: coefficients, reportColumns, labels: buildLabels(columns, coefficients, reportColumns) };
  const rootExpected: Kind = mode === 'boolean' ? 'bool' : 'value';
  const advanced = value?.type === 'RAW';

  const toggleAdvanced = () => {
    if (advanced) {
      onChange(null);
    } else {
      onChange(makeRaw(''));
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-xs text-gray-400">
          {mode === 'boolean' ? 'Умова (відповідь «так/ні»)' : 'Формула (результат — число)'}
        </span>
        <button
          type="button"
          onClick={toggleAdvanced}
          className={`text-[11px] px-2 py-0.5 rounded border ${advanced ? 'border-gray-400 text-gray-600 bg-gray-50' : 'border-gray-200 text-gray-400 hover:bg-gray-50'}`}
          title="Ручне редагування виразу (для складних випадків)"
        >
          {advanced ? '← до блоків' : 'Розширено'}
        </button>
      </div>

      {advanced ? (
        <div className="flex flex-col gap-1">
          <textarea
            value={value && value.type === 'RAW' ? value.expr : ''}
            onChange={e => onChange(makeRaw(e.target.value))}
            placeholder="Складний вираз (SpEL) — напр.: #treatment_duration >= 14 ? ... : ..."
            className="border border-gray-300 rounded-md px-2 py-1 text-xs font-mono w-full h-20 resize-none focus:outline-none focus:ring-1 focus:ring-gray-400"
          />
          <p className="text-[11px] text-gray-400">
            Розширений режим для складних формул. У звичайному режимі формула збирається з блоків.
          </p>
        </div>
      ) : (
        <>
          <div className="min-h-9 flex flex-wrap items-center gap-1 p-2 bg-white border border-gray-200 rounded-lg">
            <SlotView node={value} expected={rootExpected} ctx={ctx} onChange={onChange} />
          </div>
          {coeffsLoading && <p className="text-[11px] text-gray-400">Завантаження коефіцієнтів пакету…</p>}
          <FormulaPreview node={value} columns={columns} coefficients={coefficients} reportColumns={reportColumns} />
        </>
      )}
    </div>
  );
}
