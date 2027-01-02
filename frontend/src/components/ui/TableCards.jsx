import { useEffect, useRef } from 'react';
import ColumnTable from './ColumnTable';

// On narrow admin screens each row is shown as a card (admin-responsive.css),
// so every cell needs the text of its column heading.
export function useTableCardLabels(enabled = true) {
  const wrapper = useRef(null);
  useEffect(() => {
    const table = wrapper.current?.querySelector(':scope > table');
    if (!enabled || !table?.tHead) return;
    const labels = [...(table.tHead.rows[0]?.cells || [])].map(cell => cell.textContent.trim());
    for (const body of table.tBodies) for (const row of body.rows) {
      if (row.cells.length === labels.length) [...row.cells].forEach((cell, index) => { if (labels[index]) cell.dataset.label = labels[index]; });
    }
  });
  return wrapper;
}

export default function TableCards({ className = '', tableClassName = '', children }) {
  return <ColumnTable wrapperRef={useTableCardLabels()} wrapperClassName={`admin-table-cards ${className}`} className={tableClassName}>{children}</ColumnTable>;
}
