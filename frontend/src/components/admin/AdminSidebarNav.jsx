import apiClient from '../../api/axios';
import './sidebar-order.css';
import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LayoutDashboard, BarChart3, FolderTree, Layers, Folder, GitBranch, Package, ListOrdered, SlidersHorizontal, Tags, Wallet, FileCog, Receipt, FileSpreadsheet, Truck, ShoppingBag, Inbox, MessageCircle, BadgeCheck, Building2, Wrench, UserCheck, Crown, Users, MonitorSmartphone, BookOpen, Sparkles, PanelTop, Settings2, Hexagon, Image, GalleryHorizontalEnd, FileText, LayoutList, Gift, Send, CircleUser, Boxes, ShoppingCart, UsersRound, Globe, Megaphone, CircleUserRound, Activity, ChevronDown, ChevronRight, Search, X } from 'lucide-react';
import { visibleAdminNavigation, arrangeAdminNavigation } from '../../../../shared/adminNavigation.js';

const icons = { LayoutDashboard, BarChart3, FolderTree, Layers, Folder, GitBranch, Package, ListOrdered, SlidersHorizontal, Tags, Wallet, FileCog, Receipt, FileSpreadsheet, Truck, ShoppingBag, Inbox, MessageCircle, BadgeCheck, Building2, Wrench, UserCheck, Crown, Users, MonitorSmartphone, BookOpen, Sparkles, PanelTop, Settings2, Hexagon, Image, GalleryHorizontalEnd, FileText, LayoutList, Gift, Send, CircleUser };
// Each section has its own icon and hue; the name and card carry the meaning.
const sections = {
  Overview: [Activity, '#2563eb'], 'Catalog & Inventory': [Boxes, '#c2570c'], 'Sales & Enquiries': [ShoppingCart, '#047857'],
  'People & Access': [UsersRound, '#7c3aed'], 'Website & Content': [Globe, '#0e7490'], Marketing: [Megaphone, '#be185d'], 'My Account': [CircleUserRound, '#475569'],
};
export default function AdminSidebarNav({ access, attentionCounts = {}, onNavigate }) {
  const { pathname } = useLocation();
  const [search, setSearch] = useState('');
  const [collapsed, setCollapsed] = useState({});
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [order,setOrder]=useState([]);
  useEffect(()=>{let active=true;apiClient.get('/admin/access/self/sidebar').then(response=>{if(active)setOrder(response.data.data.order||[]);}).catch(()=>{});const changed=event=>setOrder(event.detail);window.addEventListener('admin-sidebar-arranged',changed);return()=>{active=false;window.removeEventListener('admin-sidebar-arranged',changed);};},[access?._id]);
  const groups = arrangeAdminNavigation(visibleAdminNavigation(access,search),order);
  const renderLink = (item, nested = false) => {
    const Icon = icons[item.icon];
    const count = Number(attentionCounts[item.path]) || 0;
    const countLabel = item.path === '/admin/dealers' ? `${count} pending dealer verifications` : `${count} new ${item.path === '/admin/orders' || item.path === '/admin/whatsapp-orders' ? 'orders' : 'enquiries'}`;
    const active = [item.path, ...(item.alternatePaths || []), ...(item.label === 'Quotations' ? ['/admin/customer-quotations'] : [])].some(path => pathname === path || pathname.startsWith(`${path}/`)) || (!item.children?.length && !nested && pathname.startsWith(`${item.path}/`));
    return <Link key={item.path} to={item.path} onClick={onNavigate} aria-label={item.label} title={item.label} aria-current={active ? 'page' : undefined}
      className={`admin-nav-link flex min-w-0 items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs leading-5 font-semibold transition-colors ${active ? 'bg-primary/8 text-primary font-semibold' : 'text-gray-700 dark:text-gray-200 hover:bg-muted/60 hover:text-foreground'}`}>
      <Icon size={nested ? 14 : 16} className="shrink-0" /><span className="admin-sidebar-label min-w-0 flex-1 whitespace-nowrap">{item.label}</span>
      {count > 0 && <span aria-label={countLabel} title={countLabel} className="admin-sidebar-count inline-flex min-h-5 min-w-5 shrink-0 items-center justify-center whitespace-nowrap rounded-full bg-primary px-1.5 text-[10px] font-bold leading-5 tabular-nums text-primary-foreground">{count}{item.path !== '/admin/dealers' ? ' New' : ''}</span>}
    </Link>;
  };
  return <>
    <div className="admin-sidebar-search relative mb-4 shrink-0">
      <Search size={15} className="pointer-events-none absolute left-3 top-3 text-gray-700 dark:text-gray-200" />
      <input aria-label="Search sidebar sections" placeholder="Find a section…" value={search} onChange={e => setSearch(e.target.value)}
        className="h-10 w-full rounded-lg border border-border bg-muted/30 text-gray-900 dark:text-gray-100 placeholder:text-gray-600 dark:placeholder:text-gray-400 pl-9 pr-8 text-xs outline-none focus:border-primary focus:ring-2 focus:ring-primary/10" />
      {search && <button type="button" aria-label="Clear sidebar search" onClick={() => setSearch('')} className="absolute right-2 top-2 rounded p-1 text-gray-700 dark:text-gray-200 hover:text-primary"><X size={14} /></button>}
    </div>
    <nav aria-label="Admin sections" className="min-h-0 flex-1 space-y-2.5 overflow-y-auto pb-4 pr-1">
      {groups.map(group => {
        const open = !!search.trim() || !collapsed[group.label];
        const [GroupIcon, hue] = sections[group.label] || [Layers, '#475569'];
        return <section key={group.label} aria-label={group.label} className="admin-sidebar-section" data-open={open} style={{ '--section-hue': hue }}>
          <button type="button" aria-expanded={open} onClick={() => setCollapsed(state => ({ ...state, [group.label]: !state[group.label] }))}
            className="admin-sidebar-group">
            <span className="admin-sidebar-group-icon" aria-hidden="true"><GroupIcon size={15} /></span><span className="min-w-0 flex-1">{group.label}</span><ChevronDown size={15} className={`shrink-0 transition-transform ${open ? '' : '-rotate-90'}`} />
          </button>
          {open && <div className="admin-sidebar-items space-y-0.5">{group.items.map(item => item.children?.length ? <div key={item.path}>
            <div className="flex items-center"><div className="min-w-0 flex-1">{renderLink(item)}</div><button type="button" aria-label="Toggle category hierarchy sub-menu" aria-expanded={!!search.trim() || categoriesOpen} onClick={() => setCategoriesOpen(value => !value)} className="admin-sidebar-submenu-toggle rounded p-1.5 text-gray-700 dark:text-gray-200 hover:text-primary">{search.trim() || categoriesOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}</button></div>
            {(search.trim() || categoriesOpen) && <div className="admin-sidebar-submenu ml-4 border-l border-border pl-2">{item.children.map(child => renderLink(child, true))}</div>}
          </div> : renderLink(item))}</div>}
        </section>;
      })}
      {!groups.length && <div className="px-2 py-6 text-center text-xs leading-5 text-gray-700 dark:text-gray-200">{search.trim() ? 'No accessible sections match your search.' : 'No sections are available for this role.'}</div>}
    </nav>
  </>;
}
