import { expect, test } from '@jest/globals';
import { visibleAdminNavigation } from '../../shared/adminNavigation.js';

const posEmployee = { role: 'admin', isEmployee: true, accessRoleActive: true, permissions: { pos: { read: true, write: true } } };
test('sidebar omits unauthorized items and empty category headings', () => {
  const groups = visibleAdminNavigation(posEmployee);
  expect(groups.map(group => group.label)).toEqual(['Sales & Enquiries', 'My Account']);
  expect(groups[0].items.map(item => item.path)).toEqual(['/admin/bill-setup']);
  expect(visibleAdminNavigation(posEmployee, 'cms')).toEqual([]);
  expect(visibleAdminNavigation(posEmployee, 'bill')[0].items[0].path).toBe('/admin/bill-setup');
});
test('search matches labels, aliases, groups and nested category sections', () => {
  const owner = { role: 'admin' };
  expect(visibleAdminNavigation(owner, 'employee')[0].items[0].path).toBe('/admin/access');
  expect(visibleAdminNavigation(owner, 'inventory').flatMap(group => group.items).some(item => item.path === '/admin/products')).toBe(true);
  const category = visibleAdminNavigation(owner, 'main category')[0].items[0];
  expect(category.path).toBe('/admin/categories');
  expect(category.children.map(child => child.path)).toEqual(['/admin/categories/main']);
  expect(visibleAdminNavigation(owner, 'does-not-exist')).toEqual([]);
});

test('super admin management is separate from employee permissions', () => {
  const paths = user => visibleAdminNavigation(user).flatMap(group => group.items.map(item => item.path));
  expect(paths({ role: 'admin', isEmployee: false })).toContain('/admin/super-admins');
  expect(paths(posEmployee)).not.toContain('/admin/super-admins');
});


test('one quotation entry is visible with either quotation permission', () => {
  for (const section of ['quotations', 'customer-quotations']) {
    const employee = { role: 'admin', isEmployee: true, accessRoleActive: true, permissions: { [section]: { read: true } } };
    const items = visibleAdminNavigation(employee).flatMap(group => group.items).filter(item => item.label === 'Quotations');
    expect(items).toHaveLength(1);
    expect(items[0].path).toBe(`/admin/${section}`);
  }
  expect(visibleAdminNavigation({ role: 'admin' }).flatMap(group => group.items).filter(item => /Quotations/.test(item.label))).toHaveLength(1);
});
