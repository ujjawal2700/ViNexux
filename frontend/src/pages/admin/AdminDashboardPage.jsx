import { useCallback, useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { canVisitAdmin, canAdmin } from '../../../../shared/adminAccess.js';
import { visibleAdminNavigation } from '../../../../shared/adminNavigation.js';
import adminService from '../../services/adminService';
import { StatusBadge } from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Skeleton from '../../components/ui/Skeleton';
import ErrorState from '../../components/ui/ErrorState';
import QuickStockUpdater from '../../components/admin/QuickStockUpdater';
import { ArrowRight, CheckCircle2, ChevronDown, FileText, Inbox, Package, PackagePlus, Receipt, Search, ShoppingBag, Users, UserCheck } from 'lucide-react';

const panel = 'min-w-0 rounded-2xl border border-border bg-card';
const focus = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';
function Shortcut({ to, icon: Icon, title, description }) {
  return <Link to={to} className={`group flex min-w-0 items-center gap-3 rounded-xl p-3 transition-colors hover:bg-muted/60 ${focus}`}>
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/5 text-primary"><Icon size={17} /></span>
    <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{title}</span><span className="mt-0.5 block text-xs text-muted-foreground">{description}</span></span>
    <ArrowRight size={15} className="shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
  </Link>;
}
function Metric({ title, value, description, to, icon: Icon, children, className = '' }) {
  const content = <><div className="flex items-center justify-between gap-2"><span className="text-xs font-medium text-muted-foreground">{title}</span><Icon size={16} className="text-muted-foreground" /></div><h2 className="mt-2 text-2xl font-bold tracking-tight tabular-nums">{value}</h2><p className="mt-1 text-xs text-muted-foreground">{description}</p>{children}</>;
  return to ? <Link to={to} className={`${panel} p-4 transition-colors hover:border-primary/40 ${className} ${focus}`}>{content}</Link> : <div role="group" aria-label={title} className={`${panel} p-4 ${className}`}>{content}</div>;
}

export default function AdminDashboardPage() {
  const { adminAccess } = useOutletContext() || {};
  const visit = path => canVisitAdmin(adminAccess, path);
  const canReadEnquiries = canAdmin(adminAccess, 'enquiries-customers', 'read') || canAdmin(adminAccess, 'enquiries-dealers', 'read');
  const canReadDealers = canAdmin(adminAccess, 'dealers', 'read');
  const showStock = canAdmin(adminAccess, 'products', 'read') && canAdmin(adminAccess, 'products', 'write');
  const [summary, setSummary] = useState(null), [recentEnquiries, setRecentEnquiries] = useState([]), [pendingDealers, setPendingDealers] = useState([]);
  const [loading, setLoading] = useState(true), [error, setError] = useState(''), [activityError, setActivityError] = useState({});
  const [activity, setActivity] = useState('enquiries'), [toolSearch, setToolSearch] = useState('');
  const fetchDashboardData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [overview, enquiries, dealers] = await Promise.allSettled([
        adminService.getDashboardSummary({ skipGlobalLoader: silent }),
        canReadEnquiries ? adminService.getEnquiries({ limit: 5 }, { skipGlobalLoader: true }) : Promise.resolve(null),
        canReadDealers ? adminService.getDealers({ status: 'pending', limit: 5 }, { skipGlobalLoader: true }) : Promise.resolve(null),
      ]);
      if (overview.status === 'rejected') throw overview.reason;
      setSummary(overview.value.data || overview.value); setError('');
      if (enquiries.status === 'fulfilled') setRecentEnquiries(enquiries.value?.data?.enquiries || []);
      if (dealers.status === 'fulfilled') setPendingDealers(dealers.value?.data?.dealers || []);
      setActivityError({ enquiries: enquiries.status === 'rejected', dealers: dealers.status === 'rejected' });
    } catch (err) { if (!silent) setError(err.response?.data?.message || 'Could not load your dashboard.'); }
    finally { setLoading(false); }
  }, [canReadEnquiries, canReadDealers]);
  useEffect(() => {
    fetchDashboardData();
    const refresh = () => fetchDashboardData(true);
    window.addEventListener('admin-arrival-received', refresh);
    return () => window.removeEventListener('admin-arrival-received', refresh);
  }, [fetchDashboardData]);

  const queues = [
    { title: 'B2B Enquiries', path: '/admin/enquiries/dealers', total: summary?.enquiries?.b2b?.total || 0, pending: summary?.enquiries?.b2b?.new || 0, description: `${summary?.enquiries?.b2b?.new || 0} New Dealer Leads`, icon: Inbox },
    { title: 'B2C Enquiries', path: '/admin/enquiries/customers', total: summary?.enquiries?.b2c?.total || 0, pending: summary?.enquiries?.b2c?.new || 0, description: `${summary?.enquiries?.b2c?.new || 0} New Customer Leads`, icon: Inbox },
    { title: 'Pending KYC Queue', path: '/admin/dealers?status=pending', total: summary?.dealers?.pending || 0, pending: summary?.dealers?.pending || 0, description: summary?.dealers?.pending > 0 ? 'Awaiting your review' : 'No applications waiting', icon: UserCheck },
  ].filter(item => visit(item.path));
  const quotationLinks = [
    { title: 'Admin-created quotations', to: '/admin/customer-quotations', icon: FileText, description: 'Manage saved estimates & PDFs' },
    { title: 'User-created quotations', to: '/admin/quotations', icon: Inbox, description: 'Review CCTV requests' },
    ...(canAdmin(adminAccess, 'customer-quotations', 'write') ? [{ title: 'New quotation', to: '/admin/customer-quotations?create=1', icon: FileText, description: 'Create with or without an account' }] : []),
  ].filter(item => visit(item.to));
  const tools = visibleAdminNavigation(adminAccess, toolSearch);
  const showingEnquiries = canReadEnquiries && (activity === 'enquiries' || !canReadDealers);
  const entries = showingEnquiries ? recentEnquiries : pendingDealers;
  const activityFailed = activityError[showingEnquiries ? 'enquiries' : 'dealers'];
  const enquiryPath = visit('/admin/enquiries/customers') ? '/admin/enquiries/customers' : '/admin/enquiries/dealers';

  return <div className="mx-auto w-full min-w-0 max-w-[1600px] space-y-5 pb-4">
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div><p className="mb-1 text-xs font-semibold text-primary">VI Nexus workspace</p><h1 className="text-2xl font-bold tracking-tight">Admin Dashboard</h1><p className="mt-1 text-sm text-muted-foreground">Your daily tasks, stock and customer follow-ups in one place.</p></div>
      <div className="flex flex-wrap gap-2">
        {showStock && <Button variant="outline" size="sm" onClick={() => document.getElementById('dashboard-stock-search')?.focus() }><PackagePlus size={16} />Update stock</Button>}
        {visit('/admin/pos') && <Link to="/admin/pos" aria-label="POS Billing" className={`inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground ${focus}`}><Receipt size={16} /><span>POS Billing</span><span aria-hidden="true" className="hidden rounded border border-white/25 px-1 text-[10px] sm:inline">F8</span></Link>}
      </div>
    </header>
    {loading ? <div aria-label="Loading dashboard" className="space-y-4"><div className="grid grid-cols-1 gap-3 sm:grid-cols-3">{[1, 2, 3].map(key => <Skeleton key={key} className="h-28 rounded-2xl" />)}</div><Skeleton className="h-52 rounded-2xl" /></div> : error ? <ErrorState title="Could not load dashboard" message={error} onRetry={() => fetchDashboardData()} /> : <>
      <section aria-label="Business overview" className="grid grid-cols-2 gap-3 xl:grid-cols-3">
        {(visit('/admin/whatsapp-orders') || visit('/admin/pos')) && <Metric className="col-span-2 xl:col-span-1" title="Orders" value={summary?.orders?.total || 0} description={`${summary?.orders?.new || 0} new WhatsApp order leads`} icon={ShoppingBag}><div className="mt-2 flex flex-wrap gap-x-3 text-xs font-semibold text-primary">{visit('/admin/whatsapp-orders') && <Link to="/admin/whatsapp-orders" className="hover:underline">WhatsApp ({summary?.orders?.whatsapp || 0})</Link>}{visit('/admin/pos') && <Link to="/admin/pos?tab=sales" className="hover:underline">POS ({summary?.orders?.pos || 0})</Link>}</div></Metric>}
        {visit('/admin/customers') && <Metric title="Customer Accounts" value={summary?.customers?.total || 0} description={`${summary?.dealers?.total || 0} Total B2B Dealer Accounts`} icon={Users} to="/admin/customers" />}
        {visit('/admin/products') && <Metric title="Product Catalog" value={summary?.products?.total || 0} description={`${summary?.products?.active || 0} Active / ${summary?.categories?.active || 0} Categories`} icon={Package} to="/admin/products" />}
      </section>

      {(showStock || queues.length > 0) && <div className={`grid items-start gap-4 ${showStock && queues.length ? 'xl:grid-cols-[minmax(0,1.2fr)_minmax(320px,1fr)]' : ''}`}>
        {showStock && <QuickStockUpdater />}
        {queues.length > 0 && <section className={`${panel} overflow-hidden`} aria-labelledby="follow-up-title">
          <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-4"><h2 id="follow-up-title" className="text-sm font-bold">Follow-ups</h2><span className={`rounded-full px-2 py-1 text-[11px] font-medium ${queues.some(item => item.pending) ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-800'}`}>{queues.reduce((sum, item) => sum + item.pending, 0)} waiting</span></div>
          <div className="divide-y divide-border px-2 pb-2">{queues.map(({ title, path, total, pending, description, icon: Icon }) => <Link key={path} to={path} className={`flex items-center gap-3 rounded-lg px-2 py-3 hover:bg-muted/50 ${focus}`}>
            <Icon size={17} className={pending ? 'shrink-0 text-primary' : 'shrink-0 text-muted-foreground'} /><div className="min-w-0 flex-1"><span className="block text-sm font-semibold">{title}</span><span className="mt-0.5 block text-xs text-muted-foreground">{description}</span></div><h3 className="text-lg font-bold tabular-nums">{total}</h3><ArrowRight size={14} className="shrink-0 text-muted-foreground" />
          </Link>)}</div>
        </section>}
      </div>}

      {quotationLinks.length > 0 && <section className={`${panel} p-3`} aria-label="Quotation shortcuts"><h2 className="px-3 pb-1 pt-1 text-sm font-bold">Quotations</h2><div className="grid gap-1 md:grid-cols-3">{quotationLinks.map(item => <Shortcut key={item.to} {...item} />)}</div></section>}

      {(canReadEnquiries || canReadDealers) && <section className={`${panel} overflow-hidden`} aria-labelledby="activity-title">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4"><div className="flex flex-wrap items-center gap-3"><h2 id="activity-title" className="text-sm font-bold">Latest activity</h2><div className="flex gap-1 rounded-lg bg-muted/60 p-1" role="group" aria-label="Activity views">
          {canReadEnquiries && <button type="button" aria-pressed={showingEnquiries} onClick={() => setActivity('enquiries')} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${showingEnquiries ? 'bg-card shadow-xs' : 'text-muted-foreground'}`}>Recent enquiries</button>}
          {canReadDealers && <button type="button" aria-pressed={!showingEnquiries} onClick={() => setActivity('dealers')} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${!showingEnquiries ? 'bg-card shadow-xs' : 'text-muted-foreground'}`}>Dealer verification</button>}
        </div></div><Link to={showingEnquiries ? enquiryPath : '/admin/dealers?status=pending'} className="flex items-center gap-1 text-xs font-semibold text-primary">{showingEnquiries ? 'View all enquiries' : 'View queue'}<ArrowRight size={14} /></Link></div>
        {activityFailed ? <div role="alert" className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm text-muted-foreground">Could not load this activity.<button type="button" className="font-semibold text-primary underline" onClick={() => fetchDashboardData(true)}>Retry</button></div> : !entries.length ? <div className="flex items-center gap-3 p-5 text-sm text-muted-foreground"><CheckCircle2 size={20} className="shrink-0 text-emerald-600" /><span>{showingEnquiries ? 'No recent enquiries. New customer requests will appear here.' : 'All caught up. No dealer applications waiting for verification.'}</span></div> : <ul className="divide-y divide-border">{entries.slice(0, 5).map(item => <li key={item._id}><Link to={showingEnquiries ? `/admin/enquiries/${item._id}` : `/admin/dealers/${item._id}`} className={`flex min-w-0 items-center gap-3 px-4 py-3 hover:bg-muted/40 ${focus}`}>
          <span className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground sm:flex">{showingEnquiries ? <Inbox size={15} /> : <UserCheck size={15} />}</span><span className="min-w-0 flex-1"><span className="block break-words text-sm font-semibold">{showingEnquiries ? item.contactName || 'Customer enquiry' : item.companyName || item.businessName || 'Dealer application'}</span><span className="mt-0.5 block break-words text-xs text-muted-foreground">{showingEnquiries ? `${item.enquiryNumber || ''} · ${item.userType || 'customer'}` : item.gstin || 'Documents awaiting review'}</span></span><StatusBadge status={item.status} /><ArrowRight size={15} className="shrink-0 text-muted-foreground" />
        </Link></li>)}</ul>}
      </section>}

      <details className={`${panel} group`}>
        <summary className={`flex cursor-pointer list-none items-center justify-between gap-3 p-4 ${focus}`}><span><span className="block text-sm font-bold">All admin tools</span><span className="mt-1 block text-xs text-muted-foreground">Accounts, ledger, catalog, website settings and more</span></span><ChevronDown size={18} className="shrink-0 transition-transform group-open:rotate-180" /></summary>
        <div className="space-y-4 border-t border-border p-4"><label className="relative block"><Search size={16} className="absolute left-3 top-3 text-muted-foreground" /><span className="sr-only">Find an admin tool</span><input type="search" value={toolSearch} onChange={event => setToolSearch(event.target.value)} placeholder="Search tools, e.g. installers or ledger" className="w-full rounded-lg border border-border bg-background py-2.5 pl-9 pr-3 text-sm" /></label><div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{tools.map(group => <div key={group.label}><h3 className="mb-2 text-xs font-semibold text-muted-foreground">{group.label}</h3><ul className="space-y-1">{group.items.map(item => <li key={item.path}><Link to={item.path} className={`block rounded-lg px-2 py-2 text-sm hover:bg-muted ${focus}`}>{item.label}</Link></li>)}</ul></div>)}</div>{!tools.length && <p className="text-sm text-muted-foreground">No matching tools. Try another name.</p>}</div>
      </details>
    </>}
  </div>;
}
