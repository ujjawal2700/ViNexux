import { LEDGER_ENABLED, POS_ENABLED } from '../../../../shared/operationsAvailability.js';
import AccountQuotationsActions from '../../components/admin/AccountQuotationsActions';
import AccountRoleAction from '../../components/admin/AccountRoleAction';
import AccountManagementActions from '../../components/admin/AccountManagementActions';
import apiClient from '../../api/axios';
import AccountBalancePanel from '../../components/admin/AccountBalancePanel';
import useAuth from '../../hooks/useAuth';
import { isSuperAdmin } from '../../../../shared/adminAccess.js';
import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import adminService from '../../services/adminService';
import Badge, { StatusBadge } from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import Skeleton from '../../components/ui/Skeleton';
import ErrorState from '../../components/ui/ErrorState';
import Toast from '../../components/ui/Toast';
import {
  ArrowLeft,
  UserCheck,
  Mail,
  Phone,
  Calendar,
  FileText,
  Package,
  ExternalLink,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';

/**
 * Routed detail page for a single customer - mirrors AdminDealerDetailPage's
 * layout/pattern (list -> dedicated page), replacing the old "Customer
 * Details & Enquiry History" popup modal that used to live in
 * AdminCustomersPage.jsx.
 */
const AdminCustomerDetailPage = ({ role = 'customer' }) => {
  const installer = role === 'installer';
  const label = installer ? 'Installer' : 'Customer';
  const basePath = installer ? '/admin/installers' : '/admin/customers';
  const navigate = useNavigate();
  const { id } = useParams();
  const { adminUser } = useAuth();
  const [customer, setCustomer] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [enquiries, setEnquiries] = useState([]);
  const [enquiriesLoading, setEnquiriesLoading] = useState(false);
  const [enquiriesError, setEnquiriesError] = useState(null);
  const [enquiriesRetry, setEnquiriesRetry] = useState(0);

  const [statusTargetStatus, setStatusTargetStatus] = useState('');
  const [statusConfirmOpen, setStatusConfirmOpen] = useState(false);
  const [statusLoading, setStatusLoading] = useState(false);

  const [toast, setToast] = useState(null);

  const fetchCustomer = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = installer ? (await apiClient.get(`${basePath}/${id}`)).data : await adminService.getCustomerById(id);
      setCustomer(res.data?.[installer ? 'user' : 'customer'] || res.data);
    } catch (err) {
      console.error('Error fetching customer details:', err);
      setError(err.response?.data?.message || `Failed to load ${label.toLowerCase()} profile`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (id) fetchCustomer();
  }, [id, role]);

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();

    const fetchCustomerEnquiries = async () => {
      setEnquiriesLoading(true);
      setEnquiries([]);
      setEnquiriesError(null);
      try {
        const res = await adminService.getEnquiries({ userId: id, limit: 50 }, { signal: controller.signal });
        if (!controller.signal.aborted) setEnquiries(res.data?.enquiries || res.enquiries || []);
      } catch (err) {
        if (controller.signal.aborted) return;
        console.warn('Failed to load customer enquiries:', err);
        setEnquiries([]);
        setEnquiriesError(err.response?.data?.message || `Could not load this ${label.toLowerCase()}’s enquiry history.`);
      } finally {
        if (!controller.signal.aborted) setEnquiriesLoading(false);
      }
    };

    fetchCustomerEnquiries();
    return () => controller.abort();
  }, [id, enquiriesRetry, label]);

  const [pricingSaving, setPricingSaving] = useState(false);
  const toggleDealerPrices = async () => {
    const showDealerPrices = !customer.showDealerPrices;
    setPricingSaving(true);
    setCustomer(previous => ({ ...previous, showDealerPrices }));
    try {
      await apiClient.put(`/admin/customers/${id}/pricing`, { showDealerPrices });
      setToast({ message: 'Customer pricing updated', type: 'success' });
    } catch (err) {
      setCustomer(previous => ({ ...previous, showDealerPrices: !showDealerPrices }));
      setToast({ message: err.response?.data?.message || 'Could not update customer pricing', type: 'error' });
    } finally { setPricingSaving(false); }
  };

  const handleStatusConfirm = async () => {
    setStatusLoading(true);
    try {
      await apiClient.put(`${basePath}/${id}/status`, { accountStatus: statusTargetStatus });
      setToast({ message: `${label} account updated to '${statusTargetStatus}'`, type: 'success' });
      setStatusConfirmOpen(false);
      fetchCustomer();
    } catch (err) {
      console.error('Customer status update error:', err);
      setToast({ message: err.response?.data?.message || `Failed to update ${label.toLowerCase()} status`, type: 'error' });
    } finally {
      setStatusLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-48 bg-muted" />
        <Skeleton className="h-40 rounded-xl bg-muted" />
        <Skeleton className="h-64 rounded-xl bg-muted" />
      </div>
    );
  }

  if (error || !customer) {
    return (
      <div className="space-y-6">
        <Link to={basePath}>
          <Button variant="outline" size="sm">
            <ArrowLeft className="w-4 h-4 mr-1.5" /> Back to {label} Accounts
          </Button>
        </Link>
        <ErrorState title={`${label} Not Found`} message={error || `${label} record unavailable`} onRetry={fetchCustomer} />
      </div>
    );
  }

  const nameStr = customer.fullName || customer.name || `Unnamed ${label}`;
  const statusVal = customer.accountStatus || customer.status || 'active';
  const isBlocked = statusVal === 'blocked';

  return (
    <div className="space-y-6">
      {isSuperAdmin(adminUser) && <>{!installer && <section className="rounded-xl border border-border bg-card p-4 text-sm"><strong>Customer discount: {customer.customerDiscountPercent || 0}%</strong><p className="mt-1 text-xs text-muted-foreground">Use Edit to change the discount on this customer’s storefront prices and orders.</p></section>}{LEDGER_ENABLED && <AccountBalancePanel userId={customer._id} />}</>}
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      {!installer && <section className="rounded-xl border border-border bg-card p-4">
        <label className="flex items-center justify-between gap-4 text-sm font-semibold">Show dealer prices
          <input type="checkbox" role="switch" aria-label="Show dealer prices" checked={customer.showDealerPrices === true} disabled={pricingSaving} onChange={toggleDealerPrices} className="h-5 w-5 accent-primary" />
        </label>
        <p className="mt-2 text-xs text-muted-foreground">When enabled, this customer receives dealer prices in the storefront. Their account and bills remain B2C. Existing orders and invoices keep their saved prices.</p>
      </section>}
      {/* Header & Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <Link to={basePath} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors mb-2">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to {label} Accounts
          </Link>
          <div className="flex items-center gap-3">
            <h1 className="text-xl md:text-2xl font-extrabold text-foreground">{nameStr}</h1>
            <StatusBadge status={statusVal} />
          </div>
          <p className="text-[11px] text-muted-foreground font-mono mt-1">ID: {customer._id}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <AccountManagementActions role={role} record={customer} onSaved={fetchCustomer} showDelete={installer} onDeleted={() => navigate(basePath)} />
          <AccountQuotationsActions userId={customer._id} /><AccountRoleAction role={role} id={customer._id} />
          {POS_ENABLED && <Link to={`/admin/pos?customer=${encodeURIComponent(customer.phone || nameStr)}`} className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-xs font-semibold hover:bg-muted">
            <FileText className="h-4 w-4" />View {label.toLowerCase()} invoices
          </Link>}
          {isBlocked ? (
            <Button
              variant="success"
              size="sm"
              onClick={() => { setStatusTargetStatus('active'); setStatusConfirmOpen(true); }}
            >
              <ShieldCheck className="w-4 h-4 mr-1.5" /> Unblock Account
            </Button>
          ) : (
            <Button
              variant="danger"
              size="sm"
              onClick={() => { setStatusTargetStatus('blocked'); setStatusConfirmOpen(true); }}
            >
              <ShieldAlert className="w-4 h-4 mr-1.5" /> Block Account
            </Button>
          )}
        </div>
      </div>

      {/* Basic Account Details */}
      <div className="space-y-3">
        <h4 className="text-xs font-extrabold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
          <UserCheck className="w-3.5 h-3.5 text-primary" /> Basic Account Details
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="p-4 rounded-xl bg-card border border-border space-y-1">
            <div className="text-[10px] text-muted-foreground font-semibold uppercase flex items-center gap-1">
              <Mail className="w-3 h-3 text-primary" /> Email Address
            </div>
            <div className="text-xs font-mono font-bold text-foreground truncate">{customer.email || 'N/A'}</div>
          </div>
          <div className="p-4 rounded-xl bg-card border border-border space-y-1">
            <div className="text-[10px] text-muted-foreground font-semibold uppercase flex items-center gap-1">
              <Phone className="w-3 h-3 text-emerald-600" /> Phone Number
            </div>
            <div className="text-xs font-mono font-bold text-foreground">{customer.phone || 'N/A'}</div>
          </div>
          <div className="p-4 rounded-xl bg-card border border-border space-y-1">
            <div className="text-[10px] text-muted-foreground font-semibold uppercase flex items-center gap-1">
              <Calendar className="w-3 h-3 text-blue-600" /> Registration Date
            </div>
            <div className="text-xs font-bold text-foreground">
              {customer.createdAt ? new Date(customer.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Not recorded'}
            </div>
          </div>
        </div>
      </div>

      {installer && <>
        <section className="space-y-3 pt-3 border-t border-border">
          <h4 className="text-xs font-extrabold text-muted-foreground uppercase tracking-wider">Address</h4>
          <p className="rounded-xl border border-border bg-card p-4 text-sm">{customer.address || 'Not provided'}</p>
        </section>
        <section className="space-y-3 pt-3 border-t border-border" aria-label="Installer documents">
          <h4 className="text-xs font-extrabold text-muted-foreground uppercase tracking-wider">Aadhaar documents</h4>
          <div className="grid gap-3 sm:grid-cols-2">{[['aadhaar-front', 'Aadhaar front'], ['aadhaar-back', 'Aadhaar back']].map(([type, title]) => {
            const document = customer.installerDocuments?.find(item => item.type === type);
            return <div key={type} className="space-y-2 rounded-xl border border-border bg-card p-4">
              <p className="text-xs font-semibold uppercase text-muted-foreground">{title}</p>
              {document?.url ? <a href={document.url} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-primary underline">View {title.toLowerCase()}</a> : <p className="text-xs text-muted-foreground">Not uploaded (optional)</p>}
            </div>;
          })}</div>
          <p className="text-xs text-muted-foreground">Use Edit to add or replace optional Aadhaar documents.</p>
        </section>
      </>}
      {/* Enquiry History */}
      {POS_ENABLED && customer.posBillingProfile && <div className="space-y-3 pt-3 border-t border-border">
        <h4 className="text-xs font-extrabold text-muted-foreground uppercase tracking-wider">Saved POS billing details</h4>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{[
          ['WhatsApp', customer.posBillingProfile.whatsappNumber], ['Billing address', customer.posBillingProfile.address],
          ['City', customer.posBillingProfile.city], ['State', customer.posBillingProfile.state],
          ['PIN code', customer.posBillingProfile.pincode], ['GST state code', customer.posBillingProfile.stateCode], ['GSTIN', customer.posBillingProfile.gstin],
        ].map(([label, value]) => <div key={label} className="rounded-xl border border-border bg-card p-4"><p className="text-[10px] font-semibold uppercase text-muted-foreground">{label}</p><p className="mt-1 text-xs font-medium">{value || 'Not provided'}</p></div>)}</div>
      </div>}
      <div className="space-y-3 pt-3 border-t border-border">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-extrabold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-primary" /> {label} Enquiry History
          </h4>
          <Badge variant="secondary" className="text-[10px] font-bold">
            {enquiries.length} Enquir{enquiries.length === 1 ? 'y' : 'ies'} Found
          </Badge>
        </div>

        {enquiriesLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-20 w-full rounded-xl" />
            <Skeleton className="h-20 w-full rounded-xl" />
          </div>
        ) : enquiriesError ? (
          <ErrorState title="Unable to load enquiry history" description={enquiriesError} onRetry={() => setEnquiriesRetry(value => value + 1)} />
        ) : enquiries.length === 0 ? (
          <div className="p-6 rounded-2xl bg-card border border-border text-center space-y-2">
            <Package className="w-8 h-8 text-muted-foreground mx-auto opacity-50" />
            <p className="text-xs font-semibold text-muted-foreground">
              No product enquiries submitted by this {label.toLowerCase()} yet.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {enquiries.map((enq) => {
              const itemCount = enq.items?.reduce((sum, item) => sum + (item.quantity || 1), 0) || 0;
              const totalVal = enq.items?.reduce((sum, item) => sum + (item.priceShown || 0) * (item.quantity || 1), 0) || 0;

              return (
                <div key={enq._id} className="p-4 rounded-xl bg-card border border-border space-y-3 hover:border-primary/40 transition-colors">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-xs text-primary">{enq.enquiryNumber}</span>
                      <span className="text-[10px] text-muted-foreground font-mono">
                        ({new Date(enq.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })})
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={enq.status} />
                      <Link
                        to={`/admin/enquiries/${enq._id}`}
                        className="text-[11px] font-bold text-primary hover:underline flex items-center gap-0.5"
                      >
                        Inspect <ExternalLink className="w-3 h-3 ml-0.5" />
                      </Link>
                    </div>
                  </div>

                  {Array.isArray(enq.items) && enq.items.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[10px] font-bold text-muted-foreground uppercase">Items Requested:</div>
                      <div className="space-y-1 bg-muted/30 p-2 rounded-lg border border-border/50">
                        {enq.items.map((it, idx) => (
                          <div key={idx} className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-foreground truncate max-w-[250px]">
                              {it.productName || it.productId?.name || 'Product Item'}
                            </span>
                            <div className="font-mono text-muted-foreground shrink-0">
                              Qty: <strong className="text-foreground">{it.quantity}</strong> × ₹{(it.priceShown || 0).toLocaleString('en-IN')}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {enq.message && (
                    <div className="text-[11px] text-muted-foreground bg-muted/20 p-2 rounded-lg border border-border/40 italic">
                      "{enq.message}"
                    </div>
                  )}

                  <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1">
                    <span>Total Items: <strong className="text-foreground">{itemCount}</strong></span>
                    <span>Estimated Value: <strong className="text-foreground font-mono">₹{totalVal.toLocaleString('en-IN')}</strong></span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmDialog
        isOpen={statusConfirmOpen}
        onClose={() => setStatusConfirmOpen(false)}
        onConfirm={handleStatusConfirm}
        title={`${statusTargetStatus === 'blocked' ? 'Block' : 'Activate'} ${label} Account`}
        message={`Are you sure you want to change account status for "${nameStr}" to '${statusTargetStatus}'?`}
        confirmText={statusTargetStatus === 'blocked' ? `Block ${label}` : `Activate ${label}`}
        isLoading={statusLoading}
        variant={statusTargetStatus === 'blocked' ? 'danger' : 'primary'}
      />
    </div>
  );
};

export default AdminCustomerDetailPage;
