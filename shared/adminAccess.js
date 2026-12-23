import { isPausedOperationsPath } from './operationsAvailability.js';
export const ADMIN_SECTIONS = [
  ['shipping', 'Shipping & couriers', 'Operations'],
  ['offers', 'Scheme & Offers', 'Marketing'],
  ['campaigns', 'Email & push campaigns', 'Marketing'],
  ['dashboard', 'Overview dashboard', 'Operations'], ['categories', 'Categories', 'Catalog'],
  ['products', 'Products & inventory', 'Catalog'], ['filters', 'Product filters', 'Catalog'], ['brands', 'Brands', 'Catalog'],
  ['pos', 'Offline POS billing', 'Operations'], ['ledger', 'Account ledger', 'Operations'], ['dealers', 'Dealer verification', 'People'], ['dealer-accounts', 'Dealer accounts', 'People'],
  ['customers', 'Customer accounts', 'People'], ['installers', 'Installer accounts', 'People'], ['enquiries', 'Enquiry', 'Operations'], ['orders', 'Orders', 'Operations'], ['enquiries-customers', 'Legacy customer activity', 'Legacy access'], ['enquiries-dealers', 'Legacy dealer activity', 'Legacy access'],
  ['whatsapp-orders', 'Order on WhatsApp', 'Operations'], ['quotations', 'User-created quotations', 'Operations'], ['customer-quotations', 'Admin-created quotations', 'Operations'],
  ['sessions', 'Customer & dealer sessions', 'People'], ['reports', 'Analytics reports', 'Operations'],
  ['top-line', 'Top line announcement', 'Website'], ['themes', 'Seasonal themes', 'Website'], ['website-settings', 'Website & SEO settings', 'Website'],
  ['banners', 'Homepage banners', 'Website'], ['promotional-banners', 'Promotional cards', 'Website'],
  ['pages', 'Static pages', 'Website'], ['footer-content', 'Footer content', 'Website'],
  ['trust-badges', 'Trust badges', 'Website'], ['uploads', 'Shared media uploads', 'Website'],
].map(([key, label, group]) => ({ key, label, group }));

export const isSuperAdmin = user => user?.role === 'admin' && user.isEmployee !== true;
export const sectionForAdminPath = path => {
  const clean = String(path).split('?')[0].replace(/^\/api/, '');
  if (clean === '/upload' || clean.startsWith('/upload/')) return 'uploads';
  if (/^\/products(?:\/|$)/.test(clean)) return 'products';
  if (/^\/categories(?:\/|$)/.test(clean)) return 'categories';
  if (!clean.startsWith('/admin/')) return null;
  if (clean === '/admin/access/self/sidebar') return 'access-self';
  if (clean === '/admin/bill-setup') return 'pos';
  const parts = clean.split('/');
  if (parts[2] === 'cms') return ({ 'banner-grid': 'banners', banners: 'banners', 'website-logo': 'website-settings' })[parts[3]] || parts[3];
  if (parts[2] === 'enquiries' && ['customers', 'dealers'].includes(parts[3])) return `enquiries-${parts[3]}`;
  if (parts[2] === 'upload') return 'uploads';
  return parts[2];
};
export const canAdmin = (user, section, action = 'read') => {
  if (isSuperAdmin(user)) return true;
  if (user?.role !== 'admin' || !user.isEmployee || user.accessRoleActive !== true) return false;
  if (section === 'profile' || section === 'access-self') return true;
  if (!ADMIN_SECTIONS.some(item => item.key === section)) return false;
  if (['orders','enquiries'].includes(section) && !Object.hasOwn(user.permissions || {},section)) return ['enquiries-customers','enquiries-dealers'].some(key=>user.permissions?.[key]?.[action]===true);
  return user.permissions?.[section]?.[action] === true;
};
export const canVisitAdmin = (user, path) => {
  if (isPausedOperationsPath(path)) return false; // Preserved systems are temporarily hidden, including direct links.
  const section = sectionForAdminPath(path);
  if (/^\/admin\/enquiries\/[a-f0-9]{24}$/i.test(path)) return ['orders','enquiries'].some(key=>canAdmin(user,key,'read')||canAdmin(user,key,'write'));
  return canAdmin(user, section, 'read') || canAdmin(user, section, 'write');
};
