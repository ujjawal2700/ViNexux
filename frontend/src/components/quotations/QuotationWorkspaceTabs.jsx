import { NavLink } from 'react-router-dom';
import { canVisitAdmin } from '../../../../shared/adminAccess.js';
export default function QuotationWorkspaceTabs({ access }) {
  return <nav aria-label="Quotation sections" className="flex flex-wrap gap-2 rounded-xl border border-border bg-card p-2">
    {[['Admin-created', '/admin/customer-quotations'], ['User-created', '/admin/quotations']].filter(([, path]) => canVisitAdmin(access, path)).map(([label, path]) => <NavLink key={path} to={path} className={({ isActive }) => `rounded-lg px-4 py-2 text-sm font-semibold ${isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}`}>{label}</NavLink>)}
  </nav>;
}
