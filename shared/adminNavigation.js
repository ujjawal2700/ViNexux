import { canVisitAdmin } from './adminAccess.js';

export const ADMIN_NAV_GROUPS = [
  { label: 'Overview', items: [
    { label: 'Overview Dashboard', path: '/admin/dashboard', icon: 'LayoutDashboard' },
    { label: 'Analytics Reports', path: '/admin/reports', icon: 'BarChart3' },
  ] },
  { label: 'Catalog & Inventory', items: [
    { label: 'Category Management', path: '/admin/categories', icon: 'FolderTree', children: [
      { label: 'Header Category', path: '/admin/categories/header', icon: 'Layers' },
      { label: 'Main Category', path: '/admin/categories/main', icon: 'Folder' },
      { label: 'Sub Category', path: '/admin/categories/sub', icon: 'GitBranch' },
    ] },
    { label: 'Product Catalog', path: '/admin/products', icon: 'Package', keywords: 'stock inventory import positioning', children: [
      { label: 'Product Positioning', path: '/admin/products/positioning', icon: 'ListOrdered' },
    ] },
    { label: 'Filters', path: '/admin/filters', icon: 'SlidersHorizontal', keywords: 'capacity options checkbox product filters' },
    { label: 'Brand Management', path: '/admin/brands', icon: 'Tags' },
  ] },
  { label: 'Sales & Enquiries', items: [
    { label: 'Account Ledger', path: '/admin/ledger', icon: 'Wallet', keywords: 'outstanding dues credit balance payments opening balance statement' },
    { label: 'Bill setup', path: '/admin/bill-setup', icon: 'FileCog', keywords: 'invoice business identity bank settings' },
    { label: 'Offline POS Billing', path: '/admin/pos', icon: 'Receipt', keywords: 'invoice sale payment' },
    { label: 'Quotations', path: '/admin/customer-quotations', alternatePaths: ['/admin/quotations'], icon: 'FileSpreadsheet', keywords: 'customer admin user installer dealer quick quote cctv estimate pdf' },
    { label: 'Shipping & couriers', path: '/admin/shipping', icon: 'Truck', keywords: 'tracking delivery state rates courier partners' },
    { label: 'Orders', path: '/admin/orders', icon: 'ShoppingBag', keywords: 'checkout customer dealer installer purchase' },
    { label: 'Enquiry', path: '/admin/enquiries', icon: 'Inbox', keywords: 'out of stock availability customer dealer installer' },
    { label: 'Order on WhatsApp', path: '/admin/whatsapp-orders', icon: 'MessageCircle', keywords: 'whatsapp orders leads follow up' },
  ] },
  { label: 'People & Access', items: [
    { label: 'Dealer Verification', path: '/admin/dealers', icon: 'BadgeCheck', keywords: 'kyc approval' },
    { label: 'Dealer Accounts', path: '/admin/dealer-accounts', icon: 'Building2', keywords: 'dealer account wholesale status' },
    { label: 'Installer Accounts', path: '/admin/installers', icon: 'Wrench', keywords: 'installer aadhaar' },
    { label: 'Customer Accounts', path: '/admin/customers', icon: 'UserCheck' },
    { label: 'Super Admins', path: '/admin/super-admins', icon: 'Crown', keywords: 'owner full access administrator' },
    { label: 'Team & Access', path: '/admin/access', icon: 'Users', keywords: 'employee role permission' },
    { label: 'Active User Sessions', path: '/admin/sessions', icon: 'MonitorSmartphone', keywords: 'login devices' },
    { label: 'Super Admin Logbook', path: '/admin/logbook', icon: 'BookOpen', keywords: 'audit history changes' },
  ] },
  { label: 'Website & Content', items: [
    { label: 'Seasonal Themes', path: '/admin/cms/themes', icon: 'Sparkles', keywords: 'cms festival' },
    { label: 'Top Line', path: '/admin/cms/top-line', icon: 'PanelTop', keywords: 'announcement text scrolling animation marquee top bar' },
    { label: 'Website Logo', path: '/admin/cms/website-logo', icon: 'Hexagon', keywords: 'cms brand image header change upload' },
    { label: 'Website / SEO Settings', path: '/admin/cms/website-settings', icon: 'Settings2', keywords: 'cms' },
    { label: 'Homepage Banners', path: '/admin/cms/banners', icon: 'Image', keywords: 'cms slides' },
    { label: 'Promotional Cards', path: '/admin/cms/promotional-banners', icon: 'GalleryHorizontalEnd', keywords: 'cms promotions' },
    { label: 'CMS Static Pages', path: '/admin/cms/pages', icon: 'FileText' },
    { label: 'Footer Content', path: '/admin/cms/footer-content', icon: 'LayoutList', keywords: 'cms' },
  ] },
  { label: 'Marketing', items: [{ label: 'Scheme & Offers', path: '/admin/offers', icon: 'Gift', keywords: 'campaign free gift reward poster' }, { label: 'Email & Push Campaigns', path: '/admin/campaigns', icon: 'Send', keywords: 'notifications firebase promotions marketing mail' }] },
  { label: 'My Account', items: [{ label: 'My Admin Profile', path: '/admin/profile', icon: 'CircleUser' }] },
];

export const visibleAdminNavigation = (user, search = '') => {
  const terms = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = text => terms.every(term => text.toLowerCase().includes(term));
  return ADMIN_NAV_GROUPS.flatMap(group => {
    const items = group.items.filter(item => [item.path, ...(item.alternatePaths || [])].some(path => canVisitAdmin(user, path))).flatMap(original => {
      const item = { ...original, path: [original.path, ...(original.alternatePaths || [])].find(path => canVisitAdmin(user, path)) };
      const children = (item.children || []).filter(child => canVisitAdmin(user, child.path));
      if (matches(`${group.label} ${item.label} ${item.keywords || ''}`)) return [{ ...item, children }];
      const matchingChildren = children.filter(child => matches(`${group.label} ${child.label}`));
      return matchingChildren.length ? [{ ...item, children: matchingChildren }] : [];
    });
    return items.length ? [{ ...group, items }] : [];
  });
};

// Saved ordering is only applied AFTER access filtering. Unknown/stale entries
// cannot add permissions, and newly introduced sections retain sensible defaults.
export function arrangeAdminNavigation(groups, preference = []) {
 const rank=(keys,key)=>{const index=keys.indexOf(key);return index<0?keys.length:index;};
 const labels=preference.map(group=>group.label);
 return [...groups].sort((a,b)=>rank(labels,a.label)-rank(labels,b.label)).map(group=>{
  const paths=preference.find(row=>row.label===group.label)?.paths||[];
  return {...group,items:[...group.items].sort((a,b)=>rank(paths,a.path)-rank(paths,b.path))};
 });
}
