import { accountIdentity } from '../../../../shared/accountIdentity.js';
import {POS_ENABLED} from '../../../../shared/operationsAvailability.js';
import OrderDocumentDialog from '../../components/admin/OrderDocumentDialog';
import { adminRecordPath, customerTypeLabel } from '../../../../shared/adminRecordRouting.js';
import { isAvailabilityEnquiry as isRequestEnquiry } from '../../../../shared/enquiryConversation.js';
import SendToBillingButton from '../../components/admin/SendToBillingButton';
import { allowedAdminStatusTransitions, ENQUIRY_STATUS_LABELS, canonicalEnquiryStatus } from '../../../../shared/enquiryStatuses.js';
import React, { useState, useEffect } from 'react';
import { canAdmin } from '../../../../shared/adminAccess.js';
import { Link, useOutletContext } from 'react-router-dom';
import adminService from '../../services/adminService';
import AdminPageHeader from '../../components/admin/AdminPageHeader';
import FilterBar from '../../components/admin/FilterBar';
import Table from '../../components/ui/Table';
import Pagination from '../../components/ui/Pagination';
import Button from '../../components/ui/Button';
import Select from '../../components/ui/Select';
import Badge, { StatusBadge } from '../../components/ui/Badge';
import Skeleton from '../../components/ui/Skeleton';
import EmptyState from '../../components/ui/EmptyState';
import ErrorState from '../../components/ui/ErrorState';
import Toast from '../../components/ui/Toast';
import { Inbox, Eye, FileSpreadsheet, MessageCircle, ChevronDown } from 'lucide-react';
import { buildEnquiryWhatsAppLink } from '../../lib/whatsapp';
import { groupEnquiryItems } from '../../lib/enquiryItems';



const AdminEnquiriesPage = ({ forcedUserType, source = 'storefront', recordKind = 'availability' }) => {
  const { adminAccess } = useOutletContext() || {};
  const canSendToBilling = POS_ENABLED ? canAdmin(adminAccess,'pos','read') && canAdmin(adminAccess,'pos','write') : canAdmin(adminAccess, 'orders', 'write') || canAdmin(adminAccess, 'whatsapp-orders', 'write');
  const [documentOrder,setDocumentOrder]=useState(null);
  const [enquiries, setEnquiries] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters & Search
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 350);
    return () => clearTimeout(handler);
  }, [search]);
  const [statusFilter, setStatusFilter] = useState('');
  const [userTypeFilter, setUserTypeFilter] = useState(forcedUserType || '');
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');

  // Trigger loading states per enquiry id
  const [syncingId, setSyncingId] = useState(null);

  // Toast State
  const [toast, setToast] = useState(null);

  const fetchEnquiries = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {
        page,
        source,
        recordKind,
        limit: 20,
        sortBy,
        sortOrder,
      };
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
      if (statusFilter) params.status = statusFilter;
      if (userTypeFilter) params.userType = userTypeFilter;

      const res = await adminService.getEnquiries(params);
      setEnquiries((res.data?.enquiries || []).map((enquiry) => ({ ...enquiry, status: canonicalEnquiryStatus(enquiry.status) })));
      const p = res.data?.pagination || {};
      const total = p.total ?? p.totalItems ?? p.totalCount ?? 0;
      setPagination({
        page: p.currentPage || p.page || page,
        limit: p.limit || 20,
        totalPages: p.totalPages || Math.ceil(total / (p.limit || 20)) || 1,
        total,
        totalItems: total,
      });
    } catch (err) {
      console.error('Error fetching enquiries list:', err);
      setError(err.response?.data?.message || 'Failed to load enquiries list');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEnquiries();
  }, [page, statusFilter, userTypeFilter, sortBy, sortOrder, debouncedSearch, recordKind, source]);

  const handleStatusChange = async (enquiryId, currentStatus, newStatus) => {
    if (currentStatus === newStatus) return;
    const order=enquiries.find(value=>value._id===enquiryId);
    if (!POS_ENABLED && !isRequestEnquiry(order) && newStatus !== 'spam') {setDocumentOrder({order,targetStatus:newStatus});return;}

    try {
      await adminService.updateEnquiryStatus(enquiryId, { status: newStatus });
      setToast({ message: newStatus === 'completed' ? (isRequestEnquiry(enquiries.find(value => value._id === enquiryId)) ? 'Availability enquiry completed.' : 'Enquiry completed. Product stock updated.') : `Enquiry status updated to ${ENQUIRY_STATUS_LABELS[newStatus]}.`, type: 'success' });
      fetchEnquiries();
    } catch (err) {
      console.error('Status update error:', err);
      setToast({ message: err.response?.data?.message || 'Failed to update enquiry status', type: 'error' });
    }
  };

  const handleSyncGoogleSheet = async (enquiryId) => {
    setSyncingId(enquiryId);
    try {
      const res = await adminService.syncGoogleSheet(enquiryId);
      setToast({ message: res.message || 'Synced to Google Sheets successfully!', type: 'success' });
    } catch (err) {
      console.error('Google sheet sync error:', err);
      setToast({ message: err.response?.data?.message || 'Google Sheets sync failed', type: 'error' });
    } finally {
      setSyncingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {documentOrder && <OrderDocumentDialog {...documentOrder} onClose={()=>setDocumentOrder(null)} onSaved={()=>{setDocumentOrder(null);fetchEnquiries();}} />}
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <AdminPageHeader
        title={
          source === 'whatsapp' ? 'Order on WhatsApp' : recordKind === 'order' ? 'Orders' : 'Enquiry'
        }
        subtitle={source === 'whatsapp' ? 'Saved before WhatsApp opens. Follow up with customers and manage their orders here. Sending a WhatsApp message is not confirmed by this lead.' : recordKind === 'order' ? 'Checkout orders from customers, dealers and installers.' : 'Out-of-stock and on-demand product availability requests.'}
        badge={`${pagination.total} ${source === 'whatsapp' ? 'Leads' : recordKind === 'order' ? 'Orders' : 'Enquiries'}`}
      />

      {/* Filter Bar */}
      <FilterBar
        search={search}
        onSearchChange={(e) => setSearch(e.target.value)}
        onSearchSubmit={() => {
          setDebouncedSearch(search);
          setPage(1);
        }}
        searchPlaceholder="Search lead #, contact name, email, or message..."
        filters={[
          {
            value: statusFilter,
            onChange: (val) => {
              setStatusFilter(val);
              setPage(1);
            },
            options: [
              { value: '', label: 'All Lead Statuses' },
              { value: 'new', label: 'New' },
              { value: 'in-progress', label: 'In Progress' },
              { value: 'completed', label: 'Completed' },
              { value: 'closed', label: 'Closed' },
              { value: 'spam', label: 'Spam' },
            ],
          },
          ...(forcedUserType
            ? []
            : [
                {
                  value: userTypeFilter,
                  onChange: (val) => {
                    setUserTypeFilter(val);
                    setPage(1);
                  },
                  options: [
                    { value: '', label: 'All User Types' },
                    { value: 'customer', label: 'Retail Customers' },
                    { value: 'dealer', label: 'B2B Wholesale Dealers' },
                    { value:'installer', label:'Installers' },
                  ],
                },
              ]),
        ]}
        sortOptions={[
          { value: 'createdAt', label: 'Sort by Submission Date' },
          { value: 'enquiryNumber', label: 'Sort by Lead Number' },
          { value: 'status', label: 'Sort by Status' },
        ]}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSortChange={(field, order) => {
          setSortBy(field);
          setSortOrder(order);
        }}
        onReset={() => {
          setSearch('');
          setDebouncedSearch('');
          setStatusFilter('');
          setUserTypeFilter(forcedUserType || '');
          setPage(1);
          setSortBy('createdAt');
          setSortOrder('desc');
        }}
      />

      {/* Table Content */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((n) => (
            <Skeleton key={n} className="h-16 rounded-lg bg-muted" />
          ))}
        </div>
      ) : error ? (
        <ErrorState title="Failed to load enquiries list" message={error} onRetry={fetchEnquiries} />
      ) : enquiries.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title={recordKind === 'order' && source !== 'whatsapp' ? 'No orders found' : 'No enquiries found'}
          description="There are no lead records matching your current filter selection or search term."
        />
      ) : (
        <div className="space-y-4">
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.Head>{source === 'whatsapp' ? 'Lead Number' : recordKind === 'order' ? 'Order Number' : 'Enquiry Number'}</Table.Head>
                <Table.Head>Contact</Table.Head>
                <Table.Head>Type</Table.Head>
                <Table.Head>Items / Price</Table.Head>
                <Table.Head>Workflow Status</Table.Head>
                <Table.Head className="text-right">Actions & Triggers</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {enquiries.map((enq) => {
                const allowedNext = allowedAdminStatusTransitions(enq);
                const statusOptions = [
                  { value: enq.status, label: ENQUIRY_STATUS_LABELS[enq.status] || enq.status },
                  ...allowedNext
                    .filter((s) => s !== enq.status)
                    .map((s) => ({ value: s, label: ENQUIRY_STATUS_LABELS[s] || s })),
                ];

                const totalItemsCount = enq.items ? enq.items.reduce((acc, item) => acc + (item.quantity || 1), 0) : 0;
                const uniqueProductCount = groupEnquiryItems(enq.items).length;
                const enquiryTotal = (enq.items || []).reduce((sum, item) => sum + (item.priceShown || 0) * (item.quantity || 1), 0);

                return (
                  <Table.Row key={enq._id}>
                    <Table.Cell>
                      <div className="font-mono text-xs font-bold text-foreground">{enq.enquiryNumber}</div>
                      {enq.source === 'whatsapp' && <span className="mt-1 inline-block rounded bg-green-100 px-2 py-1 text-[10px] font-bold text-green-800">WhatsApp lead · Message unconfirmed</span>}
                      {isRequestEnquiry(enq) && <span className="mt-1 inline-block rounded bg-orange-100 px-2 py-1 text-[10px] font-bold text-orange-800">{enq.enquiryType === 'on-demand' ? 'On demand' : 'Out of stock'}</span>}
                      {isRequestEnquiry(enq) && <p className="mt-1 max-w-56 line-clamp-2 break-words text-xs text-muted-foreground">{enq.message}</p>}
                      {enq.customerMessages?.length > 0 && <p className="mt-1 text-xs font-semibold text-blue-700">Customer follow-ups: {enq.customerMessages.length}</p>}
                      <div className="text-[10px] text-muted-foreground">
                        {new Date(enq.createdAt).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </div>
                    </Table.Cell>
                    <Table.Cell>
                      <div className="text-xs font-bold text-foreground">{accountIdentity(enq).label}</div>
                      <div className="text-[10px] text-muted-foreground">{enq.userId?.email || enq.userId?.phone || enq.contactEmail || enq.contactPhone}</div>
                    </Table.Cell>
                    <Table.Cell>
                      <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                        enq.userType === 'dealer'
                          ? 'bg-purple-50 text-purple-800 border-purple-200'
                          : 'bg-blue-50 text-blue-800 border-blue-200'
                      }`}>
                        {customerTypeLabel(enq.userType)}
                      </span>
                    </Table.Cell>
                    <Table.Cell>
                      <div className="text-xs font-semibold text-foreground">{uniqueProductCount} product(s) · Qty {totalItemsCount}</div>
                      <div className="text-[11px] font-extrabold text-emerald-700">
                        {isRequestEnquiry(enq) ? 'Availability enquiry' : `₹${Number(enquiryTotal).toLocaleString('en-IN')}`}
                      </div>
                    </Table.Cell>
                    <Table.Cell className="min-w-[155px]">
                      <div className="relative inline-block w-full max-w-[155px]">
                        <select
                          value={enq.status}
                          onChange={(e) => handleStatusChange(enq._id, enq.status, e.target.value)}
                          className={`w-full appearance-none text-[11px] font-bold uppercase tracking-wider rounded-lg pl-3 pr-7 py-2 border cursor-pointer transition-all shadow-xs focus:outline-none focus:ring-2 focus:ring-primary/20 ${
                            enq.status === 'completed'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                              : enq.status === 'in-progress'
                              ? 'bg-blue-50 text-blue-800 border-blue-300 hover:bg-blue-100'
                              : enq.status === 'closed'
                              ? 'bg-purple-50 text-purple-800 border-purple-300 hover:bg-purple-100'
                              : enq.status === 'spam'
                              ? 'bg-rose-50 text-rose-800 border-rose-300 hover:bg-rose-100'
                              : 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
                          }`}
                        >
                          {statusOptions.map((opt) => (
                            <option
                              key={opt.value}
                              value={opt.value}
                              className="bg-card text-foreground font-semibold py-1"
                            >
                              {opt.label}
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 pointer-events-none opacity-60" />
                      </div>
                    </Table.Cell>
                    <Table.Cell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        {!isRequestEnquiry(enq) && canSendToBilling && <SendToBillingButton order={enq} className="h-8 px-2 text-xs" />}
                        <Link to={adminRecordPath(enq)}>
                          <Button variant="ghost" size="sm" className="h-8 px-2 text-xs" title="Inspect Full Enquiry">
                            <Eye className="w-3.5 h-3.5 mr-1" /> Inspect
                          </Button>
                        </Link>

                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleSyncGoogleSheet(enq._id)}
                          isLoading={syncingId === enq._id}
                          className="h-8 w-8 p-0 text-emerald-700 hover:text-emerald-800 hover:bg-emerald-50"
                          title="Sync to Google Sheet"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                        </Button>

                        {(() => {
                          const waLink = buildEnquiryWhatsAppLink(enq);
                          const btn = (
                            <Button
                              variant="ghost"
                              size="sm"
                              isDisabled={!waLink}
                              className="h-8 w-8 p-0 text-green-700 hover:text-green-800 hover:bg-green-50"
                              title={waLink ? 'Message on WhatsApp' : 'No WhatsApp number on file for this enquiry'}
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </Button>
                          );
                          return waLink ? (
                            <a href={waLink} target="_blank" rel="noopener noreferrer">
                              {btn}
                            </a>
                          ) : (
                            btn
                          );
                        })()}
                      </div>
                    </Table.Cell>
                  </Table.Row>
                );
              })}
            </Table.Body>
          </Table>

          {pagination.total > 0 && (
            <Pagination
              currentPage={page}
              totalPages={pagination.totalPages}
              totalItems={pagination.total}
              pageSize={pagination.limit || 20}
              onPageChange={(newPage) => setPage(newPage)}
            />
          )}
        </div>
      )}
    </div>
  );
};

export default AdminEnquiriesPage;
