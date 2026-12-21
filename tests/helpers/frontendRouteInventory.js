import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ROUTES_FILE = path.join(ROOT, 'frontend/src/routes/AppRoutes.jsx');

export const declaredFrontendRoutes = () => {
  const source = fs.readFileSync(ROUTES_FILE, 'utf8');
  return [...source.matchAll(/<Route\s+path=["']([^"']+)["']/g)].map((match) => match[1]);
};

export const discoverFrontendRoutes = () => [...new Set(declaredFrontendRoutes())];

const SAMPLES = {
  '/account/orders/:id': '/account/orders/507f1f77bcf86cd799439011',
  '/offers/:id': '/offers/507f1f77bcf86cd799439011',
  '/admin/customer-quotations/:id': '/admin/customer-quotations/507f1f77bcf86cd799439011',
  '/account/received-quotations/:id': '/account/received-quotations/507f1f77bcf86cd799439011',
  '/admin/installers/:id': '/admin/installers/507f1f77bcf86cd799439011',
  '/admin/ledger/:id': '/admin/ledger/507f1f77bcf86cd799439011',
  '/admin/super-admins/:id': '/admin/super-admins/507f1f77bcf86cd799439011',
  '/admin/access/employees/:id': '/admin/access/employees/507f1f77bcf86cd799439011',
  '/invoices/:token': `/invoices/${'a'.repeat(64)}`,
  '/admin/cms/themes/:id': '/admin/cms/themes/507f1f77bcf86cd799439011',
  '/products/:id': '/products/507f1f77bcf86cd799439011',
  '/content/pages/:slug': '/content/pages/about-us',
  '/account/quotations/:id': '/account/quotations/507f1f77bcf86cd799439011',
  '/admin/quotations/:id': '/admin/quotations/507f1f77bcf86cd799439011',
  '/admin/whatsapp-orders/:id': '/admin/whatsapp-orders/507f1f77bcf86cd799439011',
  '/account/enquiries/:id': '/account/enquiries/507f1f77bcf86cd799439011',
  '/customer/enquiries/:id': '/customer/enquiries/507f1f77bcf86cd799439011',
  '/brands/:brandSlug': '/brands/acme',
  '/brands/:brandSlug/:id': '/brands/acme/507f1f77bcf86cd799439011',
  '/:headerSlug/:param2/:param3/:id': '/electronics/computers/laptops/507f1f77bcf86cd799439011',
  '/:headerSlug/:param2/:param3': '/electronics/computers/laptops',
  '/:headerSlug/:param2': '/electronics/computers',
  '/:headerSlug': '/electronics',
  '/admin/products/:id': '/admin/products/507f1f77bcf86cd799439011',
  '/admin/dealer-accounts/:id': '/admin/dealer-accounts/507f1f77bcf86cd799439011',
  '/admin/dealers/:id': '/admin/dealers/507f1f77bcf86cd799439011',
  '/admin/customers/:id': '/admin/customers/507f1f77bcf86cd799439011',
  '/admin/orders/:id': '/admin/orders/507f1f77bcf86cd799439011',
  '/admin/enquiries/:id': '/admin/enquiries/507f1f77bcf86cd799439011',
  '*': '/this-page-does-not-exist',
};

export const materializeFrontendPath = (pattern) => SAMPLES[pattern] || pattern;

export const frontendRouteSection = (pattern) => {
  if (pattern.startsWith('/admin/')) return pattern.includes('login') || pattern.includes('password') || pattern.includes('verify') ? 'admin-auth' : 'admin';
  if (pattern.startsWith('/account/')) return 'account';
  if (pattern.startsWith('/customer/') || pattern.startsWith('/dealer/') || pattern === '/signup' || pattern === '/categories') return 'legacy-redirect';
  if (['/login', '/register', '/verify-otp', '/forgot-password', '/reset-password'].includes(pattern)) return 'customer-auth';
  return 'storefront';
};

export const frontendRouteCases = () => discoverFrontendRoutes().map((pattern) => ({
  pattern,
  path: materializeFrontendPath(pattern),
  section: frontendRouteSection(pattern),
}));
