import { createContext, useCallback, useMemo, useState } from 'react';
import { readTableLayouts, saveTableLayout } from '../utils/tableColumns';

// Present only inside the admin panel. Shared tables elsewhere stay plain.
export const TableColumnsContext = createContext(null);

export function TableColumnsProvider({ accountId = 'admin', children }) {
  const [state, setState] = useState(() => ({ accountId, layouts: readTableLayouts(accountId) }));
  if (state.accountId !== accountId) setState({ accountId, layouts: readTableLayouts(accountId) });
  const save = useCallback((tableId, layout) => setState({ accountId, layouts: saveTableLayout(accountId, tableId, layout) }), [accountId]);
  const value = useMemo(() => ({ layouts: state.layouts, save }), [state.layouts, save]);
  return <TableColumnsContext.Provider value={value}>{children}</TableColumnsContext.Provider>;
}
