import { LEDGER_ENABLED } from '../../../../shared/operationsAvailability.js';
import AccountQuotationsActions from '../../components/admin/AccountQuotationsActions';
import AccountRoleAction from '../../components/admin/AccountRoleAction';
import DealerDiscountHelp from '../../components/admin/DealerDiscountHelp';
import { DEALER_DOCUMENT_LABELS } from '../../../../shared/dealerDocuments.js';
import AccountBalancePanel from '../../components/admin/AccountBalancePanel';
import useAuth from '../../hooks/useAuth';
import { isSuperAdmin, canAdmin } from '../../../../shared/adminAccess.js';
import AccountManagementActions from '../../components/admin/AccountManagementActions';
import apiClient from '../../api/axios';
import DealerReviewAttribution from '../../components/admin/DealerReviewAttribution';
import React, { useState, useEffect } from 'react';
import { useParams, Link, useOutletContext } from 'react-router-dom';
import adminService from '../../services/adminService';
import DocumentViewerModal from '../../components/admin/DocumentViewerModal';
import Card from '../../components/ui/Card';
import { StatusBadge } from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import Textarea from '../../components/ui/Textarea';
import FormField from '../../components/ui/FormField';
import FormError from '../../components/ui/FormError';
import Skeleton from '../../components/ui/Skeleton';
import ErrorState from '../../components/ui/ErrorState';
import Toast from '../../components/ui/Toast';
import { 
  ArrowLeft, 
  Building2, 
  FileText, 
  UserCheck, 
  CheckCircle2, 
  XCircle, 
  RotateCcw, 
  ExternalLink, 
  MapPin, 
  ShieldAlert 
} from 'lucide-react';

const AdminDealerDetailPage = ({ mode = 'verification' }) => {
  const { adminUser } = useAuth();
  const { adminAccess } = useOutletContext() || {};
  const canReview = canAdmin(adminAccess || adminUser, 'dealers', 'write');
  const canSetDiscount = isSuperAdmin(adminUser);
  const [discountPercent, setDiscountPercent] = useState('0');
  const accounts = mode === 'accounts';
  const basePath = accounts ? '/admin/dealer-accounts' : '/admin/dealers';
  const [statusSaving, setStatusSaving] = useState(false);
  const { id } = useParams();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Document Viewer Modal State
  const [selectedDoc, setSelectedDoc] = useState(null);

  // Approve / Reject / Revoke Modal States
  const [isApproveOpen, setIsApproveOpen] = useState(false);
  const [approveLoading, setApproveLoading] = useState(false);

  const [isRejectOpen, setIsRejectOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [rejectError, setRejectError] = useState('');
  const [rejectLoading, setRejectLoading] = useState(false);

  const [isRevokeOpen, setIsRevokeOpen] = useState(false);
  const [revokeReason, setRevokeReason] = useState('');
  const [revokeLoading, setRevokeLoading] = useState(false);

  // Toast Notifications
  const [toast, setToast] = useState(null);

  const fetchProfile = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = accounts ? (await apiClient.get(`${basePath}/${id}`)).data : await adminService.getDealerById(id);
      const next = res.data?.profile || res.profile;
      setProfile(next);
      setDiscountPercent(String(next?.dealerDiscountPercent || 0));
    } catch (err) {
      console.error('Error fetching dealer details:', err);
      setError(err.response?.data?.message || 'Failed to load dealer profile');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (id) fetchProfile();
  }, [id]);

  const handleApproveConfirm = async () => {
    setApproveLoading(true);
    try {
      await adminService.approveDealerKyc(id, canSetDiscount ? { dealerDiscountPercent: Number(discountPercent) } : {});
      setToast({ message: 'Dealer KYC approved successfully!', type: 'success' });
      setIsApproveOpen(false);
      fetchProfile();
    } catch (err) {
      console.error('Approve error:', err);
      setToast({ message: err.response?.data?.message || 'Failed to approve dealer', type: 'error' });
    } finally {
      setApproveLoading(false);
    }
  };

  const handleRejectSubmit = async (e) => {
    e.preventDefault();
    if (!rejectionReason.trim()) {
      setRejectError('Rejection reason is required');
      return;
    }

    setRejectLoading(true);
    setRejectError('');
    try {
      await adminService.rejectDealerKyc(id, rejectionReason.trim());
      setToast({ message: 'Dealer KYC rejected', type: 'success' });
      setIsRejectOpen(false);
      setRejectionReason('');
      fetchProfile();
    } catch (err) {
      console.error('Reject error:', err);
      setRejectError(err.response?.data?.message || 'Failed to reject KYC');
    } finally {
      setRejectLoading(false);
    }
  };

  const handleRevokeConfirm = async () => {
    setRevokeLoading(true);
    try {
      await apiClient.put(`${basePath}/${id}/revoke`, { reason: revokeReason.trim() });
      setToast({ message: 'Dealer wholesale access revoked', type: 'success' });
      setIsRevokeOpen(false);
      setRevokeReason('');
      fetchProfile();
    } catch (err) {
      console.error('Revoke error:', err);
      setToast({ message: err.response?.data?.message || 'Failed to revoke dealer', type: 'error' });
    } finally {
      setRevokeLoading(false);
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

  if (error || !profile) {
    return (
      <div className="space-y-6">
        <Link to={basePath}>
          <Button variant="outline" size="sm">
            <ArrowLeft className="w-4 h-4 mr-1.5" /> Back to {accounts ? 'Dealer Accounts' : 'Dealer Verification'}
          </Button>
        </Link>
        <ErrorState title="Dealer Profile Not Found" message={error || 'Profile record unavailable'} onRetry={fetchProfile} />
      </div>
    );
  }

  const userObj = profile.userId || {};
  const canReverify = canReview && profile.status === 'rejected' && profile.kycReviewAction === 'revoked' && userObj.role === 'dealer';
  const kycDocs = profile.kycDocuments || [];
  const addressStr = [profile.address, profile.city, profile.state, profile.pincode].filter(Boolean).join(', ');

  return (
    <div className="space-y-6">
      {LEDGER_ENABLED && canSetDiscount && <AccountBalancePanel userId={userObj._id} />}
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

<div className="rounded-xl border border-border bg-card p-4"><DealerReviewAttribution profile={profile} /></div>

      {canSetDiscount && <div className="rounded-xl border border-border bg-card p-4 text-sm"><strong>Extra global dealer discount: {profile.dealerDiscountPercent || 0}%</strong><p className="mt-1 text-xs text-muted-foreground">Visible only to super admins. Use Edit on this profile to change it. Dealers see only their final prices.</p></div>}

      {/* Header & Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <Link to={basePath} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors mb-2">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to {accounts ? 'Dealer Accounts' : 'Dealer Verification'}
          </Link>
          <div className="flex items-center gap-3">
            <h1 className="text-xl md:text-2xl font-extrabold text-foreground">{profile.companyName}</h1>
            <StatusBadge status={profile.status} />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {profile.userId?.role === 'dealer' && <><AccountQuotationsActions userId={profile.userId?._id} /><AccountRoleAction role="dealer" id={id} /><AccountManagementActions role="dealer" record={profile} onSaved={fetchProfile} showDelete={false} /></>}
          {accounts && <Button variant={profile.userId?.accountStatus === 'blocked' ? 'primary' : 'danger'} size="sm" isLoading={statusSaving} onClick={async () => {
            setStatusSaving(true);
            try { await apiClient.put(`${basePath}/${id}/status`, { accountStatus: profile.userId?.accountStatus === 'blocked' ? 'active' : 'blocked' }); await fetchProfile(); }
            catch (error) { setToast({ message: error.response?.data?.message || 'Unable to update account status.', type: 'error' }); }
            finally { setStatusSaving(false); }
          }}>{profile.userId?.accountStatus === 'blocked' ? 'Unblock Account' : 'Block Account'}</Button>}

          {!accounts && profile.status === 'pending' && (
            <>
              <Button variant="primary" size="sm" onClick={() => setIsApproveOpen(true)}>
                <CheckCircle2 className="w-4 h-4 mr-1.5" /> Approve KYC
              </Button>
              <Button variant="danger" size="sm" onClick={() => { setIsRejectOpen(true); setRejectionReason(''); setRejectError(''); }}>
                <XCircle className="w-4 h-4 mr-1.5" /> Reject KYC
              </Button>
            </>
          )}

          {canReverify && <Button variant="primary" size="sm" isDisabled={userObj.accountStatus === 'blocked'} onClick={() => setIsApproveOpen(true)}><CheckCircle2 className="mr-1.5 h-4 w-4" />Verify KYC again</Button>}
          {accounts && profile.status === 'approved' && (
            <Button variant="outline" size="sm" onClick={() => { setIsRevokeOpen(true); setRevokeReason(''); }} className="text-rose-700 border-rose-200 hover:bg-rose-50">
              <RotateCcw className="w-4 h-4 mr-1.5" /> Revoke Access
            </Button>
          )}
        </div>
      </div>

      {/* Rejection Alert if present */}
      {profile.status === 'rejected' && profile.rejectionReason && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
          <div>
            <h4 className="text-xs font-bold text-rose-800 uppercase tracking-wider">KYC Verification Rejected</h4>
            <p className="text-xs text-rose-900 mt-1">{profile.rejectionReason}</p>
          </div>
        </div>
      )}

      {/* Information Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Company Profile Card */}
        <Card className="space-y-4">
          <h3 className="text-xs font-extrabold text-foreground uppercase tracking-wider flex items-center gap-2 pb-2 border-b border-border">
            <Building2 className="w-4 h-4 text-primary" />
            Company Information
          </h3>

          <div className="space-y-2.5 text-xs">
            <div className="flex justify-between py-1 border-b border-border">
              <span className="text-muted-foreground">Company Name</span>
              <span className="font-bold text-foreground">{profile.companyName}</span>
            </div>

            <div className="flex justify-between py-1 border-b border-border">
              <span className="text-muted-foreground">Organisation Type</span>
              <span className="font-bold text-foreground text-right">{profile.organisationType || 'Not Provided'}</span>
            </div>

            <div className="flex justify-between py-1 border-b border-border">
              <span className="text-muted-foreground">GSTIN Number</span>
              <span className="font-mono font-bold text-foreground">{profile.gstin || 'Not Provided'}</span>
            </div>

            <div className="flex justify-between py-1 border-b border-border">
              <span className="text-muted-foreground">PAN Number</span>
              <span className="font-mono font-bold text-foreground">{profile.pan || 'Not Provided'}</span>
            </div>

            <div className="flex justify-between py-1 border-b border-border">
              <span className="text-muted-foreground">MSME / Udyam Number</span>
              <span className="font-mono font-bold text-foreground">{profile.msmeNumber || 'Not Provided'}</span>
            </div>

            <div className="flex justify-between py-1">
              <span className="text-muted-foreground">Business Address</span>
              <span className="text-right text-foreground max-w-xs">{addressStr || 'Not Provided'}</span>
            </div>

            {profile.officeLocation?.latitude != null && profile.officeLocation?.longitude != null && (
              <a href={`https://www.google.com/maps?q=${profile.officeLocation.latitude},${profile.officeLocation.longitude}`} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between rounded-lg bg-primary/5 px-3 py-2 text-primary hover:bg-primary/10">
                <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" /> Office Map Location</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        </Card>

        {/* User Account Info Card */}
        <Card className="space-y-4">
          <h3 className="text-xs font-extrabold text-foreground uppercase tracking-wider flex items-center gap-2 pb-2 border-b border-border">
            <UserCheck className="w-4 h-4 text-emerald-700" />
            Applicant Account Details
          </h3>

          <div className="space-y-2.5 text-xs">
            <div className="flex justify-between py-1 border-b border-border">
              <span className="text-muted-foreground">Applicant Name</span>
              <span className="font-bold text-foreground">{userObj.name || userObj.fullName || 'N/A'}</span>
            </div>

            <div className="flex justify-between py-1 border-b border-border">
              <span className="text-muted-foreground">Email Address</span>
              <span className="font-mono text-foreground">{userObj.email || 'N/A'}</span>
            </div>

            <div className="flex justify-between py-1 border-b border-border">
              <span className="text-muted-foreground">Phone Number</span>
              <span className="font-mono text-foreground">{userObj.phone || 'N/A'}</span>
            </div>

            <div className="flex justify-between py-1 border-b border-border">
              <span className="text-muted-foreground">WhatsApp Number</span>
              <span className="font-mono text-foreground">{profile.whatsappNumber || 'Not Provided'}</span>
            </div>

            <div className="flex justify-between py-1">
              <span className="text-muted-foreground">Account Status</span>
              <StatusBadge status={userObj.accountStatus || 'active'} />
            </div>
          </div>
        </Card>
      </div>

      {/* Submitted KYC Documents Gallery */}
      <Card className="space-y-4">
        <h3 className="text-xs font-extrabold text-foreground uppercase tracking-wider flex items-center gap-2 pb-2 border-b border-border">
          <FileText className="w-4 h-4 text-blue-700" />
          Submitted KYC Verification Documents ({kycDocs.length})
        </h3>

        {kycDocs.length === 0 ? (
          <p className="text-xs text-muted-foreground py-6 text-center">No verification files uploaded by dealer yet.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {kycDocs.map((doc, idx) => (
              <div key={idx} className="p-4 rounded-xl bg-card border border-border space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-foreground uppercase tracking-wider">
                    {doc.type || 'Document'}
                  </span>
                  <span className="text-[10px] text-muted-foreground font-mono">FILE</span>
                </div>

                <div className="h-32 bg-background rounded-lg border border-border overflow-hidden flex items-center justify-center relative">
                  {doc.url?.toLowerCase().endsWith('.pdf') ? (
                    <FileText className="w-10 h-10 text-rose-400" />
                  ) : (
                    <img src={doc.url} alt={doc.type} className="w-full h-full object-cover" />
                  )}
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedDoc(doc)}
                  className="w-full text-xs"
                >
                  <ExternalLink className="w-3.5 h-3.5 mr-1.5" /> Inspect Document
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Document Inspection Modal */}
      <DocumentViewerModal
        isOpen={!!selectedDoc}
        onClose={() => setSelectedDoc(null)}
        title={`KYC Document: ${DEALER_DOCUMENT_LABELS[selectedDoc?.type] || selectedDoc?.type || ''}`}
        documentUrl={selectedDoc?.url}
        documentType={selectedDoc?.type}
      />

      {/* Approve Confirmation Modal */}
      <Modal isOpen={isApproveOpen} onClose={approveLoading ? undefined : () => setIsApproveOpen(false)} title={canReverify ? 'Verify Dealer KYC Again' : 'Approve Dealer KYC'} size="sm">
        <form className="space-y-4" onSubmit={event => { event.preventDefault(); handleApproveConfirm(); }}>
          <p className="text-sm text-muted-foreground">Approve KYC for {profile.companyName} and unlock dealer pricing?</p>
          {canSetDiscount && <label className="block space-y-2 text-sm font-semibold">Extra global dealer discount (%) <DealerDiscountHelp />
            <input aria-label="Extra global dealer discount (%)" type="number" min="-100" max="100" step="0.01" required value={discountPercent} disabled={approveLoading} onChange={event => setDiscountPercent(event.target.value)} className="block w-full rounded-lg border bg-background p-2" />
            <span className="block text-xs font-normal text-muted-foreground">Private to super admins. Applied to this dealer’s prices across all products. Use 0 for ordinary dealer pricing; edit it later from the dealer profile.</span>
          </label>}
          <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={approveLoading} onClick={() => setIsApproveOpen(false)}>Cancel</Button><Button type="submit" isLoading={approveLoading}>{canReverify ? 'Verify KYC again' : 'Approve KYC'}</Button></div>
        </form>
      </Modal>

      {/* Reject Modal */}
      <Modal
        isOpen={isRejectOpen}
        onClose={() => setIsRejectOpen(false)}
        title={`Reject Dealer KYC: ${profile.companyName}`}
      >
        <form onSubmit={handleRejectSubmit} className="space-y-4">
          <FormError message={rejectError} />
          <FormField label="Rejection Reason" required hint="Max 500 characters">
            <Textarea
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="Specify exact reason for rejecting this document..."
              rows={4}
              required
            />
          </FormField>

          <div className="flex justify-end gap-3 pt-4 border-t border-border">
            <Button variant="outline" type="button" onClick={() => setIsRejectOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" type="submit" isLoading={rejectLoading}>
              Reject Application
            </Button>
          </div>
        </form>
      </Modal>

      {/* Revoke Modal */}
      <Modal
        isOpen={isRevokeOpen}
        onClose={() => setIsRevokeOpen(false)}
        title={`Revoke Dealer Access: ${profile.companyName}`}
      >
        <div className="space-y-4">
          <FormField label="Revocation Reason (Optional)">
            <Textarea
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
              placeholder="Reason for revoking dealer access..."
              rows={3}
            />
          </FormField>

          <div className="flex justify-end gap-3 pt-4 border-t border-border">
            <Button variant="outline" onClick={() => setIsRevokeOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={handleRevokeConfirm} isLoading={revokeLoading}>
              Revoke Access
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default AdminDealerDetailPage;
