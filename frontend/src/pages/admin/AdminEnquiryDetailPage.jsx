import { accountIdentity } from '../../../../shared/accountIdentity.js';
import {POS_ENABLED} from '../../../../shared/operationsAvailability.js';
import OrderDocumentDialog from '../../components/admin/OrderDocumentDialog';
import { adminRecordSection, adminRecordPath } from '../../../../shared/adminRecordRouting.js';
import OrderPreferences from '../../components/checkout/OrderPreferences';
import { isAvailabilityEnquiry as isRequestEnquiry } from '../../../../shared/enquiryConversation.js';
import SendToBillingButton from '../../components/admin/SendToBillingButton';
import { allowedAdminStatusTransitions, ENQUIRY_STATUS_LABELS, canonicalEnquiryStatus } from '../../../../shared/enquiryStatuses.js';
import EnquiryConversation from '../../components/ui/EnquiryConversation';
import React, { useState, useEffect } from 'react';
import { canAdmin } from '../../../../shared/adminAccess.js';
import { useParams, Link, useOutletContext, useLocation, useNavigate } from 'react-router-dom';
import adminService from '../../services/adminService';
import AdminPageHeader from '../../components/admin/AdminPageHeader';
import Card from '../../components/ui/Card';
import Table from '../../components/ui/Table';
import Badge, { StatusBadge } from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Select from '../../components/ui/Select';
import Textarea from '../../components/ui/Textarea';
import FormField from '../../components/ui/FormField';
import FormError from '../../components/ui/FormError';
import Skeleton from '../../components/ui/Skeleton';
import ErrorState from '../../components/ui/ErrorState';
import Toast from '../../components/ui/Toast';
import Image from '../../components/ui/Image';
import { groupEnquiryItems } from '../../lib/enquiryItems';
import { buildEnquiryWhatsAppLink } from '../../lib/whatsapp';
import {
  ArrowLeft,
  Inbox,
  User,
  MapPin,
  MessageSquare,
  MessageCircle,
  FileSpreadsheet,
  CheckCircle2,
  UserCheck
} from 'lucide-react';



const AdminEnquiryDetailPage = () => {
  const location=useLocation(),navigate=useNavigate();
  const { id } = useParams();
  const { adminAccess } = useOutletContext() || {};
  const canSendToBilling = POS_ENABLED ? canAdmin(adminAccess,'pos','read') && canAdmin(adminAccess,'pos','write') : canAdmin(adminAccess, 'orders', 'write') || canAdmin(adminAccess, 'whatsapp-orders', 'write');
  const [documentOpen,setDocumentOpen]=useState(false);
  const [documentStatus,setDocumentStatus]=useState(null);
  const [enquiry, setEnquiry] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Status & Note Submission State
  const [selectedStatus, setSelectedStatus] = useState('');
  const [newNoteText, setNewNoteText] = useState('');
  const [customerReplyText, setCustomerReplyText] = useState('');
  const [noteSubmitting, setNoteSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Triggers loading
  const [syncing, setSyncing] = useState(false);

  // Toast Notifications
  const [toast, setToast] = useState(null);

  const fetchEnquiryDetails = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminService.getEnquiryById(id);
      const enqObj = res.data?.enquiry || res.enquiry;
      if (enqObj) enqObj.status = canonicalEnquiryStatus(enqObj.status);
      setEnquiry(enqObj);
      if(enqObj && location.pathname !== adminRecordPath(enqObj)) navigate(adminRecordPath(enqObj),{replace:true});
      if (enqObj) setSelectedStatus(enqObj.status);
    } catch (err) {
      console.error('Error fetching enquiry details:', err);
      setError(err.response?.data?.message || 'Failed to load enquiry details');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (id) fetchEnquiryDetails();
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    const refresh = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const response = await adminService.getEnquiryById(id, { skipGlobalLoader: true });
        const value = response.data?.enquiry || response.enquiry;
        if (value && !cancelled) setEnquiry({ ...value, status: canonicalEnquiryStatus(value.status) });
      } catch { /* Retain the last loaded conversation during temporary failures. */ }
    };
    const timer = window.setInterval(refresh, 5000);
    window.addEventListener('focus', refresh);
    return () => { cancelled = true; window.clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, [id]);

  useEffect(()=>{if(!loading && enquiry?._id && location.hash === '#order-documents'){const frame=requestAnimationFrame(()=>document.getElementById('order-documents')?.scrollIntoView({block:'start'}));return()=>cancelAnimationFrame(frame);}},[loading,enquiry?._id,location.hash]);

  const handleUpdateStatus = async (targetStatus) => {
    if (!POS_ENABLED && !isRequestEnquiry(enquiry) && targetStatus !== 'spam' && targetStatus !== enquiry.status) {setDocumentStatus(targetStatus);setDocumentOpen(true);return;}
    try {
      await adminService.updateEnquiryStatus(id, { status: targetStatus });
      setToast({ message: targetStatus === 'completed' ? (isRequestEnquiry(enquiry) ? 'Availability enquiry completed.' : 'Enquiry completed. Product stock updated.') : `Enquiry status updated to ${ENQUIRY_STATUS_LABELS[targetStatus]}.`, type: 'success' });
      setSelectedStatus(targetStatus);
      fetchEnquiryDetails();
    } catch (err) {
      console.error('Status update error:', err);
      setToast({ message: err.response?.data?.message || 'Failed to update status', type: 'error' });
    }
  };

  const handleAddInternalNote = async (e) => {
    e.preventDefault();
    if (!newNoteText.trim()) return;

    setNoteSubmitting(true);
    setFormError('');
    try {
      await adminService.updateEnquiryStatus(id, { note: newNoteText.trim() });
      setToast({ message: 'Internal admin note added!', type: 'success' });
      setNewNoteText('');
      fetchEnquiryDetails();
    } catch (err) {
      console.error('Add note error:', err);
      setFormError(err.response?.data?.message || 'Failed to add admin note');
    } finally {
      setNoteSubmitting(false);
    }
  };

  const handleSendCustomerReply = async (e) => {
    e.preventDefault();
    if (!customerReplyText.trim()) return;
    setNoteSubmitting(true);
    setFormError('');
    try {
      await adminService.updateEnquiryStatus(id, { customerReply: customerReplyText.trim() });
      setToast({ message: 'Reply sent to the customer/dealer.', type: 'success' });
      setCustomerReplyText('');
      fetchEnquiryDetails();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to send customer reply');
    } finally {
      setNoteSubmitting(false);
    }
  };

  const handleSyncGoogleSheet = async () => {
    setSyncing(true);
    try {
      const res = await adminService.syncGoogleSheet(id);
      setToast({ message: res.message || 'Enquiry synced to Google Sheet successfully!', type: 'success' });
    } catch (err) {
      console.error('Google Sheet sync error:', err);
      setToast({ message: err.response?.data?.message || 'Google Sheets sync failed', type: 'error' });
    } finally {
      setSyncing(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-48 bg-muted" />
        <Skeleton className="h-64 rounded-xl bg-muted" />
        <Skeleton className="h-48 rounded-xl bg-muted" />
      </div>
    );
  }

  if (error || !enquiry) {
    return (
      <div className="space-y-6">
        <Link to="/admin/enquiries">
          <Button variant="outline" size="sm">
            <ArrowLeft className="w-4 h-4 mr-1.5" /> Back to {enquiry && !isRequestEnquiry(enquiry) && enquiry.source !== 'whatsapp' ? 'Orders' : 'Enquiries'}
          </Button>
        </Link>
        <ErrorState title="Enquiry Record Not Found" message={error || 'Enquiry record unavailable'} onRetry={fetchEnquiryDetails} />
      </div>
    );
  }

  const items = groupEnquiryItems(enquiry.items || []);
  const enquiryTotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
  const profile = enquiry.userId && typeof enquiry.userId === 'object' ? enquiry.userId : null;
  const address = enquiry.deliveryAddress || {};
  const addressStr = [address.line1, address.line2, address.city, address.state, address.pincode].filter(Boolean).join(', ');
  const notes = enquiry.notes || [];
  const customerReplies = enquiry.customerReplies || [];
  // Always return to the scoped B2C/B2B list matching this enquiry's own
  // userType - correct regardless of which list the admin navigated from.
  const backToListPath = `/admin/${adminRecordSection(enquiry)}`;
  const waLink = buildEnquiryWhatsAppLink(enquiry);

  const allowedNext = allowedAdminStatusTransitions(enquiry);
  const statusOptions = [
    { value: enquiry.status, label: ENQUIRY_STATUS_LABELS[enquiry.status] || enquiry.status },
    ...allowedNext
      .filter((s) => s !== enquiry.status)
      .map((s) => ({ value: s, label: ENQUIRY_STATUS_LABELS[s] || s })),
  ];

  return (
    <div className="space-y-6">
      {enquiry.source === 'whatsapp' && <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm font-semibold text-green-800">WhatsApp order lead · Saved before opening WhatsApp. Message sending is unconfirmed; follow up with the customer.</div>}
      {isRequestEnquiry(enquiry) && <div className="rounded-lg border border-orange-200 bg-orange-50 p-4 text-sm font-semibold text-orange-800">{enquiry.enquiryType === 'on-demand' ? 'On-demand delivery enquiry' : 'Out-of-stock product enquiry'} · Availability request</div>}
      {documentOpen && <OrderDocumentDialog order={enquiry} targetStatus={documentStatus} onClose={()=>{setDocumentOpen(false);setDocumentStatus(null);}} onSaved={()=>{setDocumentOpen(false);setDocumentStatus(null);fetchEnquiryDetails();}} readOnly={!canAdmin(adminAccess,adminRecordSection(enquiry),'write')} />}
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      {/* Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <Link to={backToListPath} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors mb-2">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to {enquiry && !isRequestEnquiry(enquiry) && enquiry.source !== 'whatsapp' ? 'Orders' : 'Enquiries'}
          </Link>
          <div className="flex items-center gap-3">
            <h1 className="text-xl md:text-2xl font-extrabold text-foreground font-mono">{enquiry.enquiryNumber}</h1>
            <StatusBadge status={enquiry.status} />
            <span className="text-xs text-purple-800 bg-purple-50 px-2 py-0.5 rounded-full border border-purple-200 uppercase font-bold">
              {enquiry.userType || 'customer'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canSendToBilling && !isRequestEnquiry(enquiry) && <SendToBillingButton order={enquiry} />}
          <Button variant="outline" size="sm" onClick={handleSyncGoogleSheet} isLoading={syncing} className="text-emerald-700 border-emerald-200">
            <FileSpreadsheet className="w-4 h-4 mr-1.5" /> Sync Sheet
          </Button>
          {waLink ? (
            <a href={waLink} target="_blank" rel="noopener noreferrer">
              <Button variant="outline" size="sm" className="text-green-700 border-green-200">
                <MessageCircle className="w-4 h-4 mr-1.5" /> Message on WhatsApp
              </Button>
            </a>
          ) : (
            <Button variant="outline" size="sm" isDisabled className="text-green-700 border-green-200" title="No WhatsApp number on file for this enquiry">
              <MessageCircle className="w-4 h-4 mr-1.5" /> Message on WhatsApp
            </Button>
          )}
        </div>
      </div>

      {!isRequestEnquiry(enquiry) && <section id="order-documents" className="scroll-mt-24 space-y-3 rounded-xl border border-border bg-card p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold">Invoice & builty</h2><p className="mt-1 text-sm text-muted-foreground">{enquiry.orderDocuments?.length||0} document(s) · Invoice required to close the order. Builty optional.</p></div><Button variant="outline" onClick={()=>{setDocumentStatus(null);setDocumentOpen(true);}}>Manage order documents</Button></div><div className="flex flex-wrap items-center gap-4 text-base"><p>{enquiry.dispatch?.courier||'Courier not assigned'} · AWB / docket: {enquiry.dispatch?.docketNumber||'Not entered'}</p>{enquiry.dispatch?.invoiceNumber&&<p>Invoice {enquiry.dispatch.invoiceNumber}</p>}{enquiry.dispatch?.basePrice!=null&&<p>Base price: ₹{enquiry.dispatch.basePrice}{enquiry.dispatch.rateState?` · ${enquiry.dispatch.rateState}`:''}</p>}{enquiry.dispatch?.trackingUrl&&/^https?:\/\//i.test(enquiry.dispatch.trackingUrl)&&<a className="font-semibold text-primary underline" href={enquiry.dispatch.trackingUrl} target="_blank" rel="noopener noreferrer">Track Parcel ↗</a>}</div></section>}
      {/* Two Column Layout: Customer Details & Lead Workflow */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Contact & Address Information */}
        <div className="space-y-6 lg:col-span-2">
          {/* Contact Details Card */}
          <Card className="space-y-4">
            <h3 className="text-xs font-extrabold text-foreground uppercase tracking-wider flex items-center gap-2 pb-2 border-b border-border">
              <User className="w-4 h-4 text-primary" />
              Contact & Delivery Information
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="space-y-2">
                <div className="flex justify-between py-1 border-b border-border">
                  <span className="text-muted-foreground">Contact Name:</span>
                  <span className="font-bold text-foreground">{accountIdentity(enquiry).label}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-border">
                  <span className="text-muted-foreground">Email Address:</span>
                  <span className="font-mono text-foreground">{profile?.email || enquiry.contactEmail || 'N/A'}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-border">
                  <span className="text-muted-foreground">Phone Number:</span>
                  <span className="font-mono text-foreground">{profile?.phone || enquiry.contactPhone || 'N/A'}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-muted-foreground flex items-center gap-1"><MessageCircle className="w-3 h-3 text-green-600" /> WhatsApp Number:</span>
                  <span className="font-mono text-foreground">{enquiry.whatsappNumber || 'N/A'}</span>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between py-1 border-b border-border">
                  <span className="text-muted-foreground">User Account Role:</span>
                  <span className="font-bold text-purple-800 uppercase">{enquiry.userType || 'customer'}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-border">
                  <span className="text-muted-foreground">Submission Date:</span>
                  <span className="text-foreground">
                    {new Date(enquiry.createdAt).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </div>

            {addressStr && (
              <div className="pt-2 border-t border-border">
                <span className="text-xs font-bold text-muted-foreground flex items-center gap-1.5 mb-1">
                  <MapPin className="w-3.5 h-3.5 text-primary" /> Delivery Address:
                </span>
                <p className="text-xs text-foreground bg-card p-2.5 rounded-lg border border-border">
                  {addressStr}
                </p>
              </div>
            )}

              <OrderPreferences order={enquiry} />
            {enquiry.message && (
              <div className="pt-2 border-t border-border">
                <span className="text-xs font-bold text-muted-foreground flex items-center gap-1.5 mb-1">
                  <MessageSquare className="w-3.5 h-3.5 text-blue-700" /> Customer Message / Instructions:
                </span>
                <p className="text-xs text-foreground bg-background p-2.5 rounded-lg border border-border italic">
                  "{enquiry.message}"
                </p>
              </div>
            )}
          </Card>

          {/* Itemized Price Snapshot Table */}
          <Card className="space-y-4">
            <h3 className="text-xs font-extrabold text-foreground uppercase tracking-wider flex items-center gap-2 pb-2 border-b border-border">
              <Inbox className="w-4 h-4 text-emerald-700" />
              Itemized Order & Price Snapshot ({items.length} Unique Items)
            </h3>

            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.Head>Product</Table.Head>
                  <Table.Head>SKU</Table.Head>
                  <Table.Head className="text-center">Qty</Table.Head>
                  <Table.Head className="text-right">Price Shown</Table.Head>
                  <Table.Head className="text-right">Subtotal</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {items.map((item, idx) => {
                  const prod = item.productId || {};
                  const productName = item.productName || prod.name || 'Product';
                  const price = item.priceShown || 0;
                  const qty = item.quantity || 1;

                  return (
                    <Table.Row key={idx}>
                      <Table.Cell className="font-bold text-foreground text-xs">
                        <div className="flex items-center gap-2 min-w-[180px]">
                          <Image src={item.imageUrl} alt={productName} aspectRatio="aspect-square" objectFit="object-contain" className="w-12 h-12 shrink-0 rounded-lg border border-border bg-white" />
                          <span>{productName}</span>
                        </div>
                      </Table.Cell>
                      <Table.Cell className="font-mono text-[11px] text-muted-foreground">
                        {item.sku || prod.sku || 'N/A'}
                      </Table.Cell>
                      <Table.Cell className="text-center font-mono text-xs font-bold text-foreground">
                        {qty}
                      </Table.Cell>
                      <Table.Cell className="text-right font-mono text-xs text-foreground">
                        ₹{Number(price).toLocaleString('en-IN')}
                      </Table.Cell>
                      <Table.Cell className="text-right font-mono text-xs font-extrabold text-emerald-700">
                        ₹{Number(item.lineTotal).toLocaleString('en-IN')}
                      </Table.Cell>
                    </Table.Row>
                  );
                })}
              </Table.Body>
            </Table>

            <div className="flex justify-end pt-3 border-t border-border">
              <div className="text-right">
                <span className="text-xs text-muted-foreground">Grand Total Amount:</span>
                <h4 className="text-xl font-extrabold text-emerald-700 mt-0.5">
                  ₹{Number(enquiryTotal).toLocaleString('en-IN')}
                </h4>
              </div>
            </div>
          </Card>
        </div>

        {/* Right Column: Internal Admin Control Panel & Notes Timeline */}
        <div className="space-y-6">
          {/* Status Control Card */}
          <Card className="space-y-4">
            <h3 className="text-xs font-extrabold text-foreground uppercase tracking-wider pb-2 border-b border-border">
              Lead Workflow Control
            </h3>

            <p className="text-xs text-muted-foreground">{isRequestEnquiry(enquiry) ? 'Completing this availability enquiry does not deduct stock.' : 'Stock is deducted once when the enquiry is marked Completed. Closed and Spam do not deduct stock.'}</p>
            {enquiry.stockDeductedAt && <p className="text-xs text-emerald-700">Stock deducted on {new Date(enquiry.stockDeductedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}.</p>}

            <FormField label="Change Status">
              <Select
                aria-label="Change Status"
                value={selectedStatus}
                onChange={(e) => handleUpdateStatus(e.target.value)}
                options={statusOptions}
              />
            </FormField>
          </Card>

          {/* Internal Admin Notes Feed */}
          <Card className="space-y-4">
            <h3 className="text-xs font-extrabold text-foreground uppercase tracking-wider flex items-center justify-between pb-2 border-b border-border">
              <span>Internal Admin Notes ({notes.length})</span>
              <span className="text-[10px] text-muted-foreground font-normal">Private Timeline</span>
            </h3>

            {/* Note History List */}
            {notes.length === 0 ? (
              <p className="text-xs text-muted-foreground py-3 text-center">No internal admin notes added yet.</p>
            ) : (
              <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                {notes.map((n, idx) => (
                  <div key={idx} className="p-3 rounded-lg bg-background border border-border space-y-1">
                    <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                      <span className="font-bold text-primary">
                        {n.adminId?.fullName || n.adminId?.email || 'Admin'}
                      </span>
                      <span>{new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                    <p className="text-xs text-foreground whitespace-pre-wrap">{n.note}</p>
                  </div>
                ))}
              </div>
            )}

            {/* Add Note Form */}
            <form onSubmit={handleAddInternalNote} className="space-y-3 pt-2 border-t border-border">
              <FormError message={formError} />
              <FormField label="Append Internal Note">
                <Textarea
                  value={newNoteText}
                  onChange={(e) => setNewNoteText(e.target.value)}
                  placeholder="e.g. Spoke on call. Quoted ₹45,000 bulk price for 10 camera units."
                  rows={3}
                />
              </FormField>
              <Button variant="primary" size="sm" type="submit" isLoading={noteSubmitting} disabled={!newNoteText.trim()} className="w-full text-xs">
                Add Note
              </Button>
            </form>
          </Card>

          <Card className="space-y-4">
            <h3 className="text-xs font-extrabold text-foreground uppercase tracking-wider pb-2 border-b border-border">
              Enquiry conversation ({customerReplies.length + (enquiry.customerMessages?.length || 0)})
            </h3>
            <EnquiryConversation enquiry={enquiry} admin />
            <form onSubmit={handleSendCustomerReply} className="space-y-3 pt-2 border-t border-border">
              <FormError message={formError} />
              <FormField label="Send a reply visible to the customer/dealer">
                <Textarea value={customerReplyText} onChange={(e) => setCustomerReplyText(e.target.value)} placeholder="Write an update or response for the enquiry owner..." rows={3} />
              </FormField>
              <Button variant="primary" size="sm" type="submit" isLoading={noteSubmitting} disabled={!customerReplyText.trim()} className="w-full text-xs">
                Send Reply
              </Button>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default AdminEnquiryDetailPage;
