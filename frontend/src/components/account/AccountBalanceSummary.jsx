import { useEffect, useState } from 'react';
import api from '../../api/axios';
import useAuth from '../../hooks/useAuth';
import { ledgerMoney } from '../../../../shared/ledger.js';

export default function AccountBalanceSummary() {
  const { user } = useAuth();
  const [data, setData] = useState(null), [error, setError] = useState(''), [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const response = await api.get('/pos/my-balance', { portal: 'customer', skipGlobalLoader: true });
        if (active) { setData(response.data.data); setError(''); }
      } catch { if (active) setError('Could not load your balance. Please try again.'); }
    };
    refresh();
    window.addEventListener('focus', refresh); window.addEventListener('vinexus-push', refresh);
    const timer = setInterval(refresh, 30000);
    return () => { active = false; clearInterval(timer); window.removeEventListener('focus', refresh); window.removeEventListener('vinexus-push', refresh); };
  }, [user?._id, version]);
  return <section aria-label="Account balance summary" className="space-y-4 rounded-xl border border-gray-200 bg-white p-5 sm:p-7">
    <h2 className="text-base font-bold text-gray-900">Account balance</h2>
    {error ? <div role="alert" className="text-sm text-rose-700">{error} <button className="font-semibold underline" onClick={() => setVersion(value => value + 1)}>Retry</button></div> : !data ? <p role="status" className="text-sm text-gray-500">Loading balance…</p> : <>
      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[['Closing balance', Math.abs(data.closingBalance), data.closingBalance < 0 ? 'Credit in your favour' : data.closingBalance > 0 ? 'Payable by you' : 'Settled'], ['Amount due', data.outstanding], ['Overdue', data.overdue], ['Available credit', data.creditBalance]].map(([label, value, hint]) => <div key={label} className="rounded-lg bg-gray-50 p-4"><dt className="text-xs font-semibold text-gray-500">{label}</dt><dd className="mt-2 text-lg font-bold text-gray-900">{ledgerMoney(value)}</dd>{hint && <p className="mt-1 text-xs text-gray-500">{hint}</p>}</div>)}</dl>
      <p className="text-xs text-gray-500">Includes your invoice dues, payments, returns and account adjustments.</p>
    </>}
  </section>;
}
