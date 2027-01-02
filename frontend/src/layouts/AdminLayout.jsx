import SidebarArrangement from '../components/admin/SidebarArrangement';
import '../styles/admin-surfaces.css';
import '../styles/admin-dark.css';
import '../styles/admin-responsive.css';
import {isPausedOperationsPath} from '../../../shared/operationsAvailability.js';
import ThemeToggle from '../components/ui/ThemeToggle';
import AdminPrivacyGuard, { useAdminPrivacy } from '../components/admin/AdminPrivacyGuard';
import AdminArrivalAlerts from '../components/admin/AdminArrivalAlerts';
import AdminSidebarNav from '../components/admin/AdminSidebarNav';
import Modal from '../components/ui/Modal';
import { visibleAdminNavigation } from '../../../shared/adminNavigation.js';
import { canAdmin, canVisitAdmin, sectionForAdminPath, isSuperAdmin } from '../../../shared/adminAccess.js';
import apiClient from '../api/axios';
import AdminLocationNotice from '../components/admin/AdminLocationNotice';
import { setAdminAccessState } from '../utils/adminAccessState';
import React, { Suspense, useState, useEffect, useRef } from 'react';
import RouteFallback from '../components/ui/RouteFallback';
import { Outlet, Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import useAuth from '../hooks/useAuth';
import useLogoutConfirmation from '../hooks/useLogoutConfirmation';
import Logo from '../components/ui/Logo';
import ErrorBoundary from '../components/ui/ErrorBoundary';
import { AdminNumberInputContext } from '../context/AdminNumberInputContext';
import { TableColumnsProvider } from '../context/TableColumnsContext';
import { LogOut, Menu, X, RefreshCw, PanelLeftClose, PanelLeftOpen, LayoutDashboard, LockKeyhole, MoreVertical } from 'lucide-react';

const AdminLayoutContent = () => {
  const privacy = useAdminPrivacy();
  const { user, adminUser } = useAuth();
  const confirmLogout = useLogoutConfirmation();
  const currentAdmin = adminUser || (user?.role === 'admin' ? user : null);
  const [access, setAccess] = useState(currentAdmin);
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try { const response = await apiClient.get('/admin/access/self', { skipGlobalLoader: true });
        if (active && response.data?.data?.access) { const next = { ...currentAdmin, ...response.data.data.access }; setAccess(next); setAdminAccessState(next); window.dispatchEvent(new CustomEvent('employee-work-window-updated', { detail: next.employeeWorkWindow })); }
      } catch { /* Server authorization still checks every request. */ }
    };
    setAccess(currentAdmin); setAdminAccessState(currentAdmin); refresh();
    const timer = setInterval(refresh, 60000); window.addEventListener('focus', refresh);
    return () => { active = false; clearInterval(timer); window.removeEventListener('focus', refresh); setAdminAccessState(null); };
  }, [currentAdmin]);
  const location = useLocation();
  // Each screen starts fresh, but a new theme's first save must not reopen its editor.
  const screenKey = location.pathname.replace(/^\/admin\/cms\/themes\/.+/, '/admin/cms/themes/editor');
  const navigate = useNavigate();
  useEffect(() => {
    const openPos = event => {
      if (event.key !== 'F8' || event.repeat || privacy?.locked || document.querySelector('dialog[open]')) return;
      if (!canVisitAdmin(access, '/admin/pos')) return;
      event.preventDefault();
      if (location.pathname !== '/admin/pos') navigate('/admin/pos');
      else window.dispatchEvent(new Event('pos-open-checkout'));
    };
    window.addEventListener('keydown', openPos);
    return () => window.removeEventListener('keydown', openPos);
  }, [access, privacy?.locked, location.pathname, navigate]);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const toolsRef = useRef(null);
  useEffect(() => {
    if (!toolsOpen && !mobileOpen) return;
    const close = event => {
      if (event.type === 'keydown' ? event.key !== 'Escape' : !toolsOpen || toolsRef.current?.contains(event.target)) return;
      setToolsOpen(false);
      if (event.type === 'keydown') setMobileOpen(false);
    };
    document.addEventListener('pointerdown', close); document.addEventListener('keydown', close);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close); };
  }, [toolsOpen, mobileOpen]);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try { return localStorage.getItem('vinexus_admin_sidebar_collapsed') === 'true'; } catch { return false; }
  });
  const toggleSidebar = () => setSidebarCollapsed(value => {
    const next = !value;
    try { localStorage.setItem('vinexus_admin_sidebar_collapsed', String(next)); } catch { /* Session preference still works. */ }
    return next;
  });
  const [attentionCounts, setAttentionCounts] = useState({});
  const [writeDenied, setWriteDenied] = useState(false);
  useEffect(() => {
    const denied = () => setWriteDenied(true);
    window.addEventListener('admin-write-denied', denied);
    return () => window.removeEventListener('admin-write-denied', denied);
  }, []);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefreshPanel = () => {
    setIsRefreshing(true);
    window.location.reload();
  };

  useEffect(() => {
    let cancelled = false;
    let requestVersion = 0;
    const fetchAttentionCounts = async () => {
      const version = ++requestVersion;
      try {
        let counts;
        const queues=[
          ['whatsapp-orders','/admin/whatsapp-orders','/admin/enquiries',{source:'whatsapp',status:'new'}],
          ['dealers','/admin/dealers','/admin/dealers',{status:'pending'}],
          ['enquiries','/admin/enquiries','/admin/enquiries',{status:'new'}],
          ['orders','/admin/orders','/admin/orders',{status:'new'}],
        ].filter(([section])=>canAdmin(access,section,'read'));
        const results=await Promise.allSettled(queues.map(async([,path,url,params])=>{
          const response=await apiClient.get(url,{params:{...params,limit:1},skipGlobalLoader:true});
          return [path,response.data.data?.pagination?.total || 0];
        }));
        counts=Object.fromEntries(results.flatMap(result=>result.status==='fulfilled'?[result.value]:[]));
        if (!cancelled && version === requestVersion) setAttentionCounts(counts);
      } catch {
        // Keep the last known counts through a temporary connection failure.
      }
    };
    fetchAttentionCounts();
    const refreshVisible = () => { if (!document.hidden) fetchAttentionCounts(); };
    const interval = setInterval(refreshVisible, 60000);
    window.addEventListener('focus', refreshVisible);
    document.addEventListener('visibilitychange', refreshVisible);
    window.addEventListener('admin-work-queue-updated', fetchAttentionCounts);
    return () => {
      cancelled = true;
      clearInterval(interval);
      window.removeEventListener('focus', refreshVisible);
      document.removeEventListener('visibilitychange', refreshVisible);
      window.removeEventListener('admin-work-queue-updated', fetchAttentionCounts);
    };
  }, [location.pathname, location.search, access]);

  const availableNav = visibleAdminNavigation(access).flatMap(group => group.items);

  return (
    <AdminNumberInputContext.Provider value={true}>
    <TableColumnsProvider accountId={currentAdmin?._id || currentAdmin?.id || 'admin'}>
    <div className="admin-panel h-dvh overflow-hidden bg-background text-foreground flex flex-col lg:flex-row font-sans relative">
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-foreground/50 backdrop-blur-sm z-40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        aria-label="Admin sidebar"
        data-collapsed={sidebarCollapsed}
        className={`admin-sidebar fixed lg:static inset-y-0 left-0 z-50 w-72 max-w-[86vw] lg:w-64 shrink-0 bg-card border-r border-border flex flex-col p-4 shadow-sm ${
          mobileOpen ? 'translate-x-0' : 'invisible -translate-x-full lg:visible lg:translate-x-0'
        }`}
      >
        <div className="flex items-center justify-between mb-4 pb-4 border-b border-border/60">
          <Link to="/admin/dashboard" className="admin-sidebar-brand flex-1 flex items-center justify-center py-1 group" aria-label="Admin Dashboard">
            <LayoutDashboard className="admin-sidebar-mark hidden h-6 w-6 shrink-0 text-primary" aria-hidden="true" />
            <Logo className="h-10 sm:h-11 w-auto max-w-[200px] object-contain mx-auto transition-transform group-hover:scale-105" />
          </Link>
          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden grid h-11 w-11 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer shrink-0 ml-2"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <AdminSidebarNav access={access} attentionCounts={attentionCounts} onNavigate={() => setMobileOpen(false)} />

        <div className="pt-4 border-t border-border flex flex-col gap-2">
          <button
            onClick={() => confirmLogout('admin')}
            aria-label="Admin Sign Out" title="Admin Sign Out"
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-bold text-rose-700 hover:bg-rose-50 border border-rose-200 transition-colors w-full text-left cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span className="admin-sidebar-label whitespace-nowrap">Admin Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        <header className="admin-header relative h-16 shrink-0 border-b border-border bg-card px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 shadow-xs">
          <div className="flex flex-1 items-center gap-2 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="admin-header-button lg:hidden"
              aria-label="Open sidebar"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="lg:hidden flex min-w-0 items-center">
              <Logo className="h-9 w-auto max-w-full object-contain sm:max-w-[160px]" />
            </div>
            <button type="button" onClick={toggleSidebar}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!sidebarCollapsed}
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden lg:inline-flex rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-primary cursor-pointer">
              {sidebarCollapsed ? <PanelLeftOpen className="h-5 w-5" /> : <PanelLeftClose className="h-5 w-5" />}
            </button>
            <div className="hidden 2xl:flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse"></span>
              <span className="text-xs font-semibold text-muted-foreground">System Status: Operational</span>
            </div>
          </div>
          <div className="admin-header-actions">
            {privacy && <button type="button" onClick={privacy.lock} title="Lock admin panel (F1)" aria-label="Lock admin panel (F1)" className="admin-header-button"><LockKeyhole size={17} /><span className="hidden xl:inline">Lock panel</span><kbd className="hidden rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] leading-none xl:inline">F1</kbd></button>}
            <AdminArrivalAlerts account={access} />
            <div className="admin-tools" ref={toolsRef}>
              <button type="button" className="admin-header-button md:hidden" aria-label="More admin controls" aria-expanded={toolsOpen} aria-controls="admin-tools-panel" onClick={() => setToolsOpen(value => !value)}><MoreVertical size={19} /></button>
              {/* A menu on phones; the same controls sit in the header on wider screens. */}
              <div id="admin-tools-panel" className="admin-tools-panel" data-open={toolsOpen}>
                <SidebarArrangement access={access} />
                <div className="admin-tools-row"><span className="md:hidden">Dark mode</span><ThemeToggle /></div>
                <button
                  type="button"
                  onClick={handleRefreshPanel}
                  disabled={isRefreshing}
                  title="Refresh admin panel"
                  aria-label="Refresh entire panel"
                  className="admin-header-button admin-tools-item"
                >
                  <RefreshCw size={17} className={`text-primary ${isRefreshing ? 'animate-spin' : ''}`} />
                  <span className="md:hidden xl:inline">Refresh</span>
                </button>
                <Link to="/admin/profile" onClick={() => setToolsOpen(false)} className="admin-tools-profile">
                  <span>{isSuperAdmin(access) ? 'Super admin' : access?.accessRoleName || 'Employee'}: </span><strong>{currentAdmin?.fullName || currentAdmin?.name || currentAdmin?.email || 'Administrator'}</strong>
                </Link>
              </div>
            </div>
          </div>
        </header>

        <main className={`flex-1 px-4 pb-4 sm:px-6 sm:pb-6 lg:px-8 lg:pb-8 overflow-y-auto bg-background ${(location.pathname === "/admin/pos" || location.pathname.startsWith("/admin/cms/themes")) ? "" : "pt-4 sm:pt-6 lg:pt-8"}`}>
          <Suspense fallback={<RouteFallback />}>
            <ErrorBoundary key={screenKey} pathname={location.pathname} embedded onBack={() => {
              if (window.history.length > 1) navigate(-1);
              else navigate('/admin/dashboard', { replace: true });
            }}>
              <AdminLocationNotice />
              {isPausedOperationsPath(location.pathname) ? <Navigate replace to={canVisitAdmin(access,'/admin/orders')?'/admin/orders':'/admin/bill-setup'} /> : canVisitAdmin(access, location.pathname) ? <>
                {access?.isEmployee && !canAdmin(access, sectionForAdminPath(location.pathname), 'write') && <p className="mb-4 rounded-lg bg-primary/5 p-3 text-sm text-primary">Read-only access · your role can view this section. Changes are disabled.</p>}
                {access?.isEmployee && !canAdmin(access, sectionForAdminPath(location.pathname), 'read') ? <div className="rounded-xl border bg-card p-6"><h2 className="font-bold">Write-only access</h2><p className="mt-2 text-sm text-muted-foreground">Your role can submit changes through authorized actions, but cannot browse existing records. Ask your super admin for read access to use this section’s management screens.</p></div> : <Outlet key={screenKey} context={{ adminAccess: access }} />}
              </> : location.pathname === '/admin/dashboard' && availableNav.some(item => canVisitAdmin(access, item.path) && item.path !== '/admin/dashboard') ? <Navigate replace to={availableNav.find(item => canVisitAdmin(access, item.path) && item.path !== '/admin/dashboard').path} /> : <div className="rounded-xl border bg-card p-6"><h2 className="text-lg font-bold">This section is outside your role</h2><p className="mt-2 text-sm text-muted-foreground">Choose an available section in the sidebar or ask your super admin to update your access.</p><Link to="/admin/profile" className="mt-4 inline-block font-semibold text-primary">Open my profile</Link></div>}
            </ErrorBoundary>
          </Suspense>
        </main>
      </div>
    </div>
      <Modal isOpen={writeDenied} onClose={() => setWriteDenied(false)} title="Write access required" description="You don't have write access to this section." size="sm"
        footer={<button type="button" className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground" onClick={() => setWriteDenied(false)}>Got it</button>}>
        <p className="text-sm text-muted-foreground">You can view the sections included in your role. Ask your super admin to grant write access before making changes here.</p>
      </Modal>
    </TableColumnsProvider>
    </AdminNumberInputContext.Provider>
  );
};

export default function AdminLayout() {
  const { user, adminUser } = useAuth();
  const admin = adminUser || (user?.role === 'admin' ? user : null);
  return <AdminPrivacyGuard admin={admin}><AdminLayoutContent /></AdminPrivacyGuard>;
}
