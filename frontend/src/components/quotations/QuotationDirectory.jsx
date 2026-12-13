import { Link, useNavigate } from 'react-router-dom';
import AdminDirectoryTable from '../admin/AdminDirectoryTable';
import Table from '../ui/Table';
import { quoteMoney } from '../../../../shared/cctvQuote.js';
const date = value => value ? new Date(value).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' }) : '—';
const badge = 'inline-flex rounded-full bg-muted px-2.5 py-1 text-xs font-semibold capitalize';
export default function QuotationDirectory({ quotes, base, adminCreated = false }) {
  const navigate = useNavigate();
  return <AdminDirectoryTable><Table.Header><Table.Row>{['Quotation', adminCreated ? 'Assigned account' : 'Created by', 'Amount', 'Status', 'Created', 'Action'].map(label => <Table.Head key={label}>{label}</Table.Head>)}</Table.Row></Table.Header>
    <Table.Body>{quotes.map(quote => {
      const path = `${base}/${quote._id}`;
      return <Table.Row key={quote._id} className="cursor-pointer focus-visible:outline focus-visible:outline-primary" tabIndex={0} aria-label={`Open quotation ${quote.title || quote.quoteNumber}`} onClick={event => { if (!event.target.closest('a,button')) navigate(path); }} onKeyDown={event => { if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); navigate(path); } }}>
        <Table.Cell><Link to={path} className="break-words font-bold text-primary hover:underline">{quote.title || quote.quoteNumber}</Link>{quote.title && <p className="mt-1 text-xs text-muted-foreground">{quote.quoteNumber}</p>}<span className={`${badge} mt-2`}>{adminCreated ? 'Admin-created' : 'User-created'}</span>{!adminCreated && <p className="mt-1 text-xs text-muted-foreground">{quote.selection?.systemType} · {quote.pricing?.count || 0} cameras</p>}</Table.Cell>
        <Table.Cell><p className="font-semibold">{quote.customer?.name || 'Unassigned quotation'}</p><p className="mt-1 break-all text-xs text-muted-foreground">{quote.customer?.email || quote.customer?.phone || (adminCreated ? (quote.userId ? 'Contact not provided' : 'No account assigned') : '')}</p>{!adminCreated && <span className={`${badge} mt-2`}>{quote.creatorRole || 'User'}</span>}{adminCreated && <p className="mt-2 text-xs text-muted-foreground">{quote.sentAt ? 'Sent to account' : 'Not sent to account'}</p>}</Table.Cell>
        <Table.Cell><span className="xl:hidden text-xs text-muted-foreground">Amount: </span>{quote.pricing?.priced === false ? 'Price to confirm' : quoteMoney(quote.pricing?.total)}</Table.Cell>
        <Table.Cell><span className={`${badge} uppercase`}>{quote.status}</span></Table.Cell>
        <Table.Cell><span className="xl:hidden text-xs text-muted-foreground">Created: </span>{date(quote.createdAt)}</Table.Cell>
        <Table.Cell><Link to={path} className="inline-flex rounded-lg border border-border px-3 py-2 text-xs font-semibold hover:bg-muted">View</Link></Table.Cell>
      </Table.Row>;
    })}</Table.Body></AdminDirectoryTable>;
}
