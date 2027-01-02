import { Children, Fragment, cloneElement, createContext, isValidElement, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { ArrowDown, ArrowUp, Columns3, Minus, MoveHorizontal, Plus, RotateCcw } from 'lucide-react';
import { TableColumnsContext } from '../../context/TableColumnsContext';
import { DEFAULT_COLUMN_WIDTH, clampColumnWidth, columnKeys, moveColumn, orderColumns, tableLayoutId } from '../../utils/tableColumns';
import './column-table.css';

const RowContext = createContext(null);
// Widest a column becomes when fitted on its own, and when every column is fitted together.
const FIT_ONE = 760, FIT_ALL = 420;
const WIDTH_STEP = 24;

const flatCells = (children, prefix = '') => Children.toArray(children).flatMap(child =>
  isValidElement(child) && child.type === Fragment ? flatCells(child.props.children, `${prefix}${child.key}`)
    : prefix && isValidElement(child) ? cloneElement(child, { key: `${prefix}${child.key}` }) : child);
const textOf = node => typeof node === 'string' || typeof node === 'number' ? String(node)
  : Array.isArray(node) ? node.map(textOf).join('') : isValidElement(node) ? textOf(node.props.children) : '';
const isHeading = cell => cell.type === 'th' || Boolean(cell.type?.isHeading);

// The first row of the first section holds the headings, in the page's own order.
function headingLabels(children) {
  const head = flatCells(children).find(isValidElement);
  const row = head && flatCells(head.props.children).find(isValidElement);
  return row ? flatCells(row.props.children).map(cell => textOf(cell).trim()) : [];
}

// A table row whose cells follow the admin's column order. Rows that span columns are left alone.
export function ColumnRow({ children, ...props }) {
  const columns = useContext(RowContext);
  const cells = columns && flatCells(children);
  if (!cells || cells.length !== columns.length || cells.some(cell => !isValidElement(cell) || cell.props.colSpan > 1)) return <tr {...props}>{children}</tr>;
  return <tr {...props}>{columns.map(index => {
    const cell = cells[index];
    return isHeading(cell)
      ? cloneElement(cell, { 'data-column': index }, <>{cell.props.children}<span className="column-resize" aria-hidden="true" title="Drag to change the width. Double-click to fit." /></>)
      : cloneElement(cell, { 'data-column': index });
  })}</tr>;
}

export default function ColumnTable({ wrapperRef, wrapperClassName = '', className = '', children }) {
  const saved = useContext(TableColumnsContext);
  if (saved) return <AdjustableTable {...{ saved, wrapperRef, wrapperClassName, className }}>{children}</AdjustableTable>;
  return <div ref={wrapperRef} className={wrapperClassName}><table className={className}>{children}</table></div>;
}

function AdjustableTable({ saved, wrapperRef, wrapperClassName, className, children }) {
  const { pathname } = useLocation();
  const labels = headingLabels(children);
  const signature = JSON.stringify(labels);
  const keys = useMemo(() => columnKeys(JSON.parse(signature)), [signature]);
  const tableId = tableLayoutId(pathname, keys);
  const layout = saved.layouts[tableId];
  const order = useMemo(() => orderColumns(keys, layout?.order), [keys, layout]);
  const rowColumns = useMemo(() => order.map(key => keys.indexOf(key)), [order, keys]);
  const widths = layout?.widths || null;
  const table = useRef(null);
  const stopDrag = useRef(null);
  const [tabular, setTabular] = useState(true);
  const [drag, setDrag] = useState(null);

  // Small screens show rows as cards, where widths have no meaning.
  useLayoutEffect(() => {
    const node = table.current;
    const check = () => setTabular(Boolean(node.tHead?.offsetHeight));
    check();
    const observer = new ResizeObserver(check);
    observer.observe(node.parentElement);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // Widths go straight to the page, so dragging never re-renders the rows.
  // The last column has no width of its own and takes whatever space is left.
  const show = sizes => {
    const node = table.current;
    const columns = node.querySelectorAll(':scope > colgroup > col');
    node.toggleAttribute('data-sized', Boolean(sizes));
    if (sizes) node.style.setProperty('--columns-width', `${order.reduce((sum, key) => sum + (sizes[key] || DEFAULT_COLUMN_WIDTH), 0)}px`);
    else node.style.removeProperty('--columns-width');
    columns.forEach((column, index) => { column.style.width = sizes && index < order.length - 1 ? `${sizes[order[index]] || DEFAULT_COLUMN_WIDTH}px` : ''; });
  };
  useLayoutEffect(() => { show(tabular ? widths : null); });
  useEffect(() => () => stopDrag.current?.(), []);

  const headings = () => [...(table.current.tHead?.rows[0]?.cells || [])];
  const currentWidths = () => Object.fromEntries(headings().map((cell, index) => [order[index], Math.ceil(cell.getBoundingClientRect().width)]));
  const save = change => saved.save(tableId, { order: layout?.order, widths, ...change });
  const naturalWidths = limit => {
    const node = table.current;
    show(null);
    node.setAttribute('data-measure', '');
    const sizes = Object.fromEntries(Object.entries(currentWidths()).map(([key, width]) => [key, clampColumnWidth(Math.min(width + 2, limit))]));
    node.removeAttribute('data-measure');
    show(tabular ? widths : null);
    return sizes;
  };
  const fit = key => { const natural = naturalWidths(key ? FIT_ONE : FIT_ALL); save({ widths: key ? { ...currentWidths(), [key]: natural[key] } : natural }); };
  const resizeBy = (key, amount) => { const sizes = currentWidths(); save({ widths: { ...sizes, [key]: clampColumnWidth(sizes[key] + amount) } }); };

  // Follows one pointer until it is released; Escape or a cancelled touch puts everything back.
  const follow = (event, { move, drop, cancel }) => {
    const pointer = event.pointerId;
    const listeners = { pointermove: next => next.pointerId === pointer && move(next), pointerup: next => { if (next.pointerId === pointer) { stop(); drop(); } },
      pointercancel: next => { if (next.pointerId === pointer) { stop(); cancel(); } }, keydown: next => { if (next.key === 'Escape') { next.preventDefault(); next.stopPropagation(); stop(); cancel(); } } };
    const stop = () => { stopDrag.current = null; document.documentElement.removeAttribute('data-column-drag'); for (const [name, listener] of Object.entries(listeners)) window.removeEventListener(name, listener, true); };
    stopDrag.current?.();
    stopDrag.current = stop;
    for (const [name, listener] of Object.entries(listeners)) window.addEventListener(name, listener, true);
  };

  const startResize = (event, key) => {
    event.preventDefault();
    const start = event.clientX, sizes = currentWidths();
    let next = null;
    document.documentElement.setAttribute('data-column-drag', 'resize');
    follow(event, {
      move: pointer => {
        if (!next && Math.abs(pointer.clientX - start) < 3) return;
        next = { ...sizes, [key]: clampColumnWidth(sizes[key] + pointer.clientX - start) };
        show(next);
      },
      drop: () => { if (next) save({ widths: next }); },
      cancel: () => show(tabular ? widths : null),
    });
  };

  const startMove = (event, key) => {
    const start = { x: event.clientX, y: event.clientY };
    const wrapper = table.current.parentElement;
    let point = null, gap = null, frame = 0;
    const place = () => {
      const bounds = wrapper.getBoundingClientRect();
      const boxes = headings().map(cell => cell.getBoundingClientRect());
      const after = boxes.findIndex(box => box.left + box.width / 2 > point.x);
      gap = after < 0 ? boxes.length : after;
      const line = gap < boxes.length ? boxes[gap].left : boxes.at(-1).right;
      setDrag({ label: key, x: point.x, y: point.y, line: Math.min(bounds.right - 2, Math.max(bounds.left, line)), top: boxes[0].top, height: Math.min(bounds.bottom, table.current.getBoundingClientRect().bottom) - boxes[0].top });
    };
    const scroll = () => {
      const bounds = wrapper.getBoundingClientRect();
      const speed = point.x > bounds.right - 48 ? 12 : point.x < bounds.left + 48 ? -12 : 0;
      if (speed) { const before = wrapper.scrollLeft; wrapper.scrollLeft += speed; if (wrapper.scrollLeft !== before) place(); }
      frame = requestAnimationFrame(scroll);
    };
    const end = () => { cancelAnimationFrame(frame); setDrag(null); };
    follow(event, {
      move: pointer => {
        if (!point && Math.hypot(pointer.clientX - start.x, pointer.clientY - start.y) < 6) return;
        const first = !point;
        point = { x: pointer.clientX, y: pointer.clientY };
        if (first) { document.documentElement.setAttribute('data-column-drag', 'move'); frame = requestAnimationFrame(scroll); }
        place();
      },
      drop: () => { end(); if (point) { const next = moveColumn(order, key, gap); if (next.join('|') !== order.join('|')) save({ order: next }); } },
      cancel: end,
    });
    const stop = stopDrag.current;
    stopDrag.current = () => { cancelAnimationFrame(frame); stop(); };
  };

  const headingAt = target => {
    const cell = target.closest?.('th[data-column]');
    return cell && cell.closest('table') === table.current ? keys[Number(cell.dataset.column)] : null;
  };
  const onPointerDown = event => {
    const key = event.button === 0 && headingAt(event.target);
    if (!key) return;
    if (event.target.closest('.column-resize')) startResize(event, key);
    // By touch, a swipe on the headings scrolls the table; the Columns button moves them instead.
    else if (event.pointerType !== 'touch' && !event.target.closest('a,button,input,select,label')) startMove(event, key);
  };
  const onDoubleClick = event => { const key = event.target.closest?.('.column-resize') && headingAt(event.target); if (key) fit(key); };

  return <div className="admin-columns">
    {tabular && keys.length > 1 && <ColumnsMenu order={order} changed={Boolean(layout)}
      onMove={(key, offset) => { const from = order.indexOf(key); save({ order: moveColumn(order, key, offset > 0 ? from + 2 : from - 1) }); }}
      onResize={resizeBy} onFit={fit} onReset={() => saved.save(tableId, null)} />}
    <div ref={wrapperRef} className={wrapperClassName}>
      <table ref={table} className={className} onPointerDown={onPointerDown} onDoubleClick={onDoubleClick}>
        <colgroup>{order.map(key => <col key={key} />)}</colgroup>
        <RowContext.Provider value={rowColumns}>{children}</RowContext.Provider>
      </table>
    </div>
    {drag && createPortal(<div aria-hidden="true">
      <div className="column-drop-line" style={{ left: drag.line, top: drag.top, height: drag.height }} />
      <div className="column-drag-label" style={{ left: drag.x, top: drag.y }}>{drag.label}</div>
    </div>, document.body)}
  </div>;
}

// Every change is also possible without dragging, for keyboards and touch screens.
function ColumnsMenu({ order, changed, onMove, onResize, onFit, onReset }) {
  const id = useId();
  const panel = useRef(null);
  const refocus = useRef(null);
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  useLayoutEffect(() => {
    if (!refocus.current) return;
    const { key, action } = refocus.current;
    refocus.current = null;
    const row = [...panel.current.querySelectorAll('li')].find(item => item.dataset.key === key);
    (row?.querySelector(`[data-action="${action}"]:not(:disabled)`) || row?.querySelector('button:not(:disabled)'))?.focus();
  });
  const place = event => {
    const box = event.currentTarget.getBoundingClientRect(), style = panel.current.style;
    const below = window.innerHeight - box.bottom - 16, above = box.top - 16;
    style.right = `${Math.max(8, document.documentElement.clientWidth - box.right)}px`;
    style.top = below >= Math.min(360, above) ? `${box.bottom + 6}px` : 'auto';
    style.bottom = style.top === 'auto' ? `${window.innerHeight - box.top + 6}px` : 'auto';
    style.maxHeight = `${Math.max(below, above)}px`;
    setMessage('');
    setOpen(true);
  };
  const move = (key, offset) => {
    refocus.current = { key, action: offset < 0 ? 'earlier' : 'later' };
    setMessage(`${key} is now column ${order.indexOf(key) + offset + 1} of ${order.length}.`);
    onMove(key, offset);
  };
  return <div className="column-tools">
    <button type="button" className="column-tools-button" popoverTarget={id} aria-expanded={open} onClick={place}><Columns3 size={15} aria-hidden="true" />Columns</button>
    <div ref={panel} id={id} popover="auto" role="group" aria-label="Arrange columns" className="column-panel" onToggle={event => { if (event.target === panel.current) setOpen(event.newState === 'open'); }}>
      {open && <>
        <p className="column-panel-hint">Drag a heading to move its column, or drag a heading’s right edge to resize it. Double-click the edge to fit the content.</p>
        <ul>{order.map((key, index) => <li key={key} data-key={key}>
          <span>{key}</span>
          <button type="button" data-action="earlier" aria-label={`Move ${key} earlier`} title="Move earlier" disabled={index === 0} onClick={() => move(key, -1)}><ArrowUp size={15} /></button>
          <button type="button" data-action="later" aria-label={`Move ${key} later`} title="Move later" disabled={index === order.length - 1} onClick={() => move(key, 1)}><ArrowDown size={15} /></button>
          <button type="button" aria-label={`Make ${key} narrower`} title="Narrower" onClick={() => onResize(key, -WIDTH_STEP)}><Minus size={15} /></button>
          <button type="button" aria-label={`Make ${key} wider`} title="Wider" onClick={() => onResize(key, WIDTH_STEP)}><Plus size={15} /></button>
          <button type="button" aria-label={`Fit ${key} to its content`} title="Fit to content" onClick={() => onFit(key)}><MoveHorizontal size={15} /></button>
        </li>)}</ul>
        <div className="column-panel-footer">
          <button type="button" onClick={() => onFit()}><MoveHorizontal size={15} aria-hidden="true" />Fit all columns</button>
          <button type="button" disabled={!changed} onClick={onReset}><RotateCcw size={15} aria-hidden="true" />Reset columns</button>
        </div>
        <p role="status" className="sr-only">{message}</p>
      </>}
    </div>
  </div>;
}
