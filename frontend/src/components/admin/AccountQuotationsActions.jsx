import { Link } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import { canAdmin } from '../../../../shared/adminAccess.js';
import { getAdminAccessState } from '../../utils/adminAccessState';
export default function AccountQuotationsActions({ userId }) {
  const { adminUser } = useAuth();
  const access = getAdminAccessState() || adminUser;
  if (!userId || !canAdmin(access, 'customer-quotations', 'read')) return null;
  const base = `/admin/customer-quotations?customer=${encodeURIComponent(userId)}`;
  const style = 'rounded-lg border px-3 py-2 text-xs font-semibold hover:bg-muted';
  return <><Link to={base} className={style}>View quotations</Link>{canAdmin(access, 'customer-quotations', 'write') && <Link to={`${base}&create=1`} className={style}>Create quotation</Link>}</>;
}
