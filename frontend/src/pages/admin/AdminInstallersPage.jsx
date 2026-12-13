import { lazy } from 'react';
import { useParams } from 'react-router-dom';
const AdminCustomersPage = lazy(() => import('./AdminCustomersPage'));
const AdminCustomerDetailPage = lazy(() => import('./AdminCustomerDetailPage'));

// Installer accounts share the same directory, profile and account controls.
export default function AdminInstallersPage() {
  const { id } = useParams();
  return id ? <AdminCustomerDetailPage role="installer" /> : <AdminCustomersPage role="installer" />;
}
