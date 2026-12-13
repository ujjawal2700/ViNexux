import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import apiClient from '../../api/axios';
import Button from '../ui/Button';
import ConfirmDialog from '../ui/ConfirmDialog';

const accountDirectory = role => role === 'dealer' ? 'dealer-accounts' : role === 'installer' ? 'installers' : 'customers';

export default function AccountRoleAction({ role, id }) {
  const navigate = useNavigate();
  const [target, setTarget] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const save = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const response = await apiClient.put(`/admin/${accountDirectory(role)}/${id}/role`, { role: target });
      const user = response.data.data.user;
      navigate(`/admin/${accountDirectory(target)}/${user._id}`);
      setTarget('');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not change role.');
    } finally { setBusy(false); }
  };

  return <>
    <span className="inline-flex flex-wrap gap-2">
      {['customer', 'dealer', 'installer'].filter(value => value !== role).map(value =>
        <Button key={value} size="sm" variant="outline" onClick={() => { setError(''); setTarget(value); }}>Convert to {value}</Button>
      )}
    </span>
    <ConfirmDialog isOpen={!!target} onClose={() => !busy && setTarget('')} onConfirm={save}
      isLoading={busy} title={`Convert to ${target}`} confirmText="Change role"
      message="Change this account’s role without requiring documents or business details? Existing sessions will be signed out. Account status and historical orders remain unchanged.">
      {error && <p role="alert" className="mt-4 text-sm text-rose-700">{error}</p>}
    </ConfirmDialog>
  </>;
}
