import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import ledgerService from '../../services/ledgerService';
import { ledgerAccountLabel, ledgerMoney } from '../../../../shared/ledger.js';

export default function LedgerAccountSearch({ disabled = false }) {
  const [search, setSearch] = useState(''), [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(false), [error, setError] = useState('');
  const navigate = useNavigate();
  const query = search.trim();
  useEffect(() => {
    if (query.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true); setError('');
      try {
        const result = await ledgerService.accounts({ search: query, role: 'all', balance: 'all', sortBy: 'name', sortOrder: 'asc', page: 1, limit: 8 }, controller.signal);
        if (!controller.signal.aborted) setAccounts(result.accounts || []);
      } catch (err) { if (!controller.signal.aborted) { setAccounts([]); setError(err.response?.data?.message || 'Could not search users. Try again.'); } }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query]);
  return <section className="space-y-3 rounded-xl border border-border bg-card p-4" aria-label="Find another ledger user">
    <form onSubmit={event => { event.preventDefault(); if (query && !disabled) navigate(`/admin/ledger?search=${encodeURIComponent(query)}`); }} className="flex flex-wrap items-end gap-3">
      <label className="min-w-0 flex-1 text-xs font-semibold text-muted-foreground" htmlFor="ledger-user-search">Search ledger users
        <div className="relative mt-1"><Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4" /><input id="ledger-user-search" type="search" maxLength={150} placeholder="Search by name, firm, email or phone" value={search} disabled={disabled} onChange={event => { setSearch(event.target.value); setAccounts([]); setError(''); setLoading(event.target.value.trim().length >= 2); }} className="block w-full rounded-lg border border-border bg-background py-2 pl-9 pr-3 text-sm text-foreground" /></div>
      </label>
      <button type="submit" disabled={disabled || !query} className="rounded-lg border border-border px-3 py-2 text-sm font-semibold disabled:opacity-50">View matching accounts</button>
    </form>
    {query.length >= 2 && <div aria-live="polite">{loading ? <p className="text-sm text-muted-foreground">Searching users…</p> : error ? <p role="alert" className="text-sm text-rose-700">{error}</p> : accounts.length ? <ul aria-label="Matching ledger users" className="divide-y divide-border">{accounts.map(account => <li key={account._id}><Link className="flex flex-wrap justify-between gap-2 rounded-lg px-2 py-3 text-sm hover:bg-muted" to={`/admin/ledger/${account._id}`}><span><span className="font-semibold text-primary">{account.name}</span><span className="mt-1 block break-all text-xs text-muted-foreground">{ledgerAccountLabel(account.role)} · {account.phone || account.email}</span></span><span className="text-xs">{ledgerMoney(Math.abs(account.balance || 0))}{account.balance < 0 ? ' credit' : ' due'}</span></Link></li>)}</ul> : <p className="text-sm text-muted-foreground">No matching users. Try their name, email or phone.</p>}</div>}
  </section>;
}
