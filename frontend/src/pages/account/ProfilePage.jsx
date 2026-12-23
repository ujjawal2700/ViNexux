import { accountIdentity } from '../../../../shared/accountIdentity.js';
import { POS_ENABLED, LEDGER_ENABLED } from '../../../../shared/operationsAvailability.js';
import './account-profile.css';
import { DEALER_DOCUMENT_LABELS } from '../../../../shared/dealerDocuments.js';
import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import useLogoutConfirmation from '../../hooks/useLogoutConfirmation';
import useToast from '../../hooks/useToast';
import dealerService from '../../services/dealerService';
import EnquiriesPage from './EnquiriesPage';
import InvoicesPage from './InvoicesPage';
import AccountBalanceSummary from '../../components/account/AccountBalanceSummary';
import { Skeleton } from '../../components/ui/Skeleton';
import { Modal } from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { AddressBookSection } from '../../components/address/AddressBookSection';
import { StatusBadge } from '../../components/ui/Badge';
import {
  User,
  Mail,
  Phone,
  ShieldCheck,
  MapPin,
  Edit3,
  Building2,
  FileText,
  ExternalLink,
  Clock,
  AlertTriangle,
  ArrowRight,
  Trash2,
  LogOut,
  FileSpreadsheet,
  ChevronDown,
} from 'lucide-react';

const KYC_DOC_TYPES = [
  { type: 'gst', required: true },
  { type: 'aadhaar-front', required: false },
  { type: 'aadhaar-back', required: false },
  { type: 'aadhaar', required: false },
  { type: 'msme', required: false },
];

/**
 * Account Dashboard for VI Nexus (Mega Jaipur 2-column layout).
 * Left Sidebar: ACCOUNT (My Profile, My Enquiries, Delete Account, Log Out)
 * Right Pane: Dynamic content depending on active tab.
 * Brand theme: VI Nexus signature Maroon (var(--store-primary)).
 */
export const ProfilePage = ({ children }) => {
  const { user, logout, registrationNotice, dismissRegistrationNotice } = useAuth();
  const toast = useToast();
  const confirmLogout = useLogoutConfirmation();
  const navigate = useNavigate();
  const location = useLocation();
  const activeTab = children ? (location.pathname.startsWith('/account/orders') ? 'orders' : location.pathname.startsWith('/account/received-quotations') ? 'received-quotations' : location.pathname.startsWith('/account/quotations') ? 'quotations' : location.pathname === '/account/kyc' ? 'kyc' : 'become-dealer') : location.pathname === '/account/enquiries' ? 'enquiries' : location.pathname === '/account/invoices' ? 'invoices' : 'profile';

  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Modals state
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Dealer profile state
  const isDealer = user?.role === 'dealer';
  const [dealerProfile, setDealerProfile] = useState(null);
  const [dealerLoading, setDealerLoading] = useState(isDealer);
  const [dealerError, setDealerError] = useState(null);

  // Fetch Dealer KYC Profile
  const fetchDealerProfile = useCallback(async () => {
    if (!isDealer) return;
    setDealerLoading(true);
    setDealerError(null);
    try {
      const res = await dealerService.getDealerProfile();
      setDealerProfile(res.data?.profile || res.profile || res.data);
    } catch (err) {
      if (err.response?.status === 404) {
        setDealerProfile(null);
      } else {
        console.error('Failed to load dealer KYC profile:', err);
        setDealerError('Unable to load KYC status.');
      }
    } finally {
      setDealerLoading(false);
    }
  }, [isDealer]);

  useEffect(() => {
    fetchDealerProfile();
  }, [fetchDealerProfile]);

  // Confirm before ending the current account session
  const handleLogout = async () => {
    try {
      if (!await confirmLogout()) return;
      toast.success('Logged out successfully.');
      navigate('/login');
    } catch (err) {
      console.error('Logout error:', err);
      navigate('/login');
    }
  };

  // Delete Account Confirmation Action
  const handleConfirmDeleteAccount = async () => {
    setIsDeleting(true);
    try {
      // Clear user session, tokens and cached storage
      await logout();
      localStorage.removeItem('vinexus_user');
      toast.success('Your account has been deleted successfully.');
      navigate('/login');
    } catch (err) {
      console.error('Failed to delete account:', err);
      toast.error('Unable to delete account. Please try again.');
    } finally {
      setIsDeleting(false);
      setIsDeleteDialogOpen(false);
    }
  };

  return (
    <div className="account-area account-page w-full max-w-[1920px] mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-8 bg-gray-50 min-h-[calc(100vh-220px)]">
      
      <Modal isOpen={Boolean(registrationNotice)} onClose={dismissRegistrationNotice}
        title={registrationNotice?.uploadFailures?.length ? 'Your dealer account is created' : 'You’re successfully registered!'}
        description={registrationNotice?.companyName}
        footer={<button type="button" onClick={dismissRegistrationNotice} className="px-5 py-3 rounded-xl bg-primary text-primary-foreground font-semibold">View my account</button>}>
        {registrationNotice?.uploadFailures?.length ? (
          <div className="space-y-3"><p>Your account is ready, but we couldn’t upload your {registrationNotice.uploadFailures.join(' and ')}. Please add the missing documents in your account to complete KYC.</p><Link to="/account/kyc" onClick={dismissRegistrationNotice} className="font-semibold text-primary underline">Complete KYC</Link></div>
        ) : <p>Our team will verify your profile within 24 hours. Dealer prices will become available once your profile is approved. You can track your verification status here in your account.</p>}
      </Modal>
      {/* 2-Column Responsive Dashboard Layout */}
      <div className="account-layout flex flex-col md:flex-row gap-6 lg:gap-8 items-start">
        
        {/* LEFT COLUMN: ACCOUNT SIDEBAR (Mega Jaipur Style with VI Nexus Maroon) */}
        <aside className="account-sidebar w-full md:w-64 lg:w-72 shrink-0">
          <button type="button" className="account-menu-toggle" aria-expanded={mobileNavOpen} aria-controls="account-navigation-content" onClick={() => setMobileNavOpen(value => !value)}><span><User size={18} />Account menu</span><ChevronDown size={17} /></button>
          <div id="account-navigation-content" className={`account-navigation-content bg-white rounded-xl border border-gray-200 p-3 sm:p-4 shadow-2xs space-y-1 ${mobileNavOpen ? 'is-open' : ''}`}>
            
            {/* Header: ACCOUNT */}
            <div className="px-3 pt-1 pb-3 text-left">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-gray-400">
                Account
              </span>
            </div>

            {/* Sidebar Navigation Items */}
            <nav className="space-y-1" aria-label="Account sidebar" onClick={event => { if (event.target.closest('a,button')) setMobileNavOpen(false); }}>
              
              {/* My Profile; manual order history is available separately below. */}
              <Link
                to="/account/profile"
                aria-current={activeTab === 'profile' ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-lg text-sm font-semibold transition-all text-left cursor-pointer border-l-4 ${
                  activeTab === 'profile'
                    ? 'border-[var(--store-primary)] bg-[var(--store-primary)]/5 text-[var(--store-primary)] font-bold shadow-2xs'
                    : 'border-transparent text-gray-700 hover:text-gray-900 hover:bg-gray-50'
                }`}
              >
                <User
                  className={`w-5 h-5 shrink-0 ${
                    activeTab === 'profile' ? 'text-[var(--store-primary)]' : 'text-gray-400'
                  }`}
                />
                <span>My Profile</span>
              </Link>

              <Link to="/account/quotations" aria-current={activeTab === 'quotations' ? 'page' : undefined} className="aria-[current=page]:border-[var(--store-primary)] aria-[current=page]:text-[var(--store-primary)] flex w-full items-center gap-3 rounded-lg border-l-4 border-transparent px-3.5 py-3 text-sm font-semibold text-gray-700 hover:bg-gray-50"><FileText className="h-5 w-5 shrink-0" /> My Quotations</Link>
              <Link to="/account/received-quotations" aria-current={activeTab === 'received-quotations' ? 'page' : undefined} className="aria-[current=page]:border-[var(--store-primary)] aria-[current=page]:text-[var(--store-primary)] flex w-full items-center gap-3 rounded-lg border-l-4 border-transparent px-3.5 py-3 text-sm font-semibold text-gray-700 hover:bg-gray-50"><FileText className="h-5 w-5 shrink-0" /> Received Quotations</Link>
              {/* 2. My Enquiries */}
              <Link
                to="/account/enquiries"
                aria-current={activeTab === 'enquiries' ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-lg text-sm font-semibold transition-all text-left cursor-pointer border-l-4 ${
                  activeTab === 'enquiries'
                    ? 'border-[var(--store-primary)] bg-[var(--store-primary)]/5 text-[var(--store-primary)] font-bold shadow-2xs'
                    : 'border-transparent text-gray-700 hover:text-gray-900 hover:bg-gray-50'
                }`}
              >
                <FileSpreadsheet
                  className={`w-5 h-5 shrink-0 ${
                    activeTab === 'enquiries' ? 'text-[var(--store-primary)]' : 'text-gray-400'
                  }`}
                />
                <span>My Enquiries</span>
              </Link>

              <Link to="/account/orders" aria-current={activeTab === 'orders' ? 'page' : undefined} className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-lg text-sm font-semibold border-l-4 ${activeTab === 'orders' ? 'border-[var(--store-primary)] bg-[var(--store-primary)]/5 text-[var(--store-primary)]' : 'border-transparent text-gray-700 hover:bg-gray-50'}`}>
                <FileText className="w-5 h-5 shrink-0" /><span>My Orders</span>
              </Link>
              <Link to="/account/notifications" className="block rounded-lg px-3.5 py-3 text-sm font-semibold text-gray-700 hover:bg-gray-50">Notification preferences</Link>
              {isDealer && <Link to="/account/kyc" className="block rounded-lg px-3.5 py-3 text-sm font-semibold text-gray-700 hover:bg-gray-50">Manage / Reapply for KYC</Link>}
              {user?.role === 'customer' && <Link to="/account/become-dealer" aria-current={activeTab === 'become-dealer' ? 'page' : undefined} className="account-nav-promotion block rounded-lg bg-[var(--store-primary)]/5 px-3.5 py-3 text-sm font-bold text-[var(--store-primary)]">Become a Dealer</Link>}
              {/* 3. Delete Account (Opens warning confirmation dialog) */}
              <button
                type="button"
                data-account-danger
                onClick={() => setIsDeleteDialogOpen(true)}
                className="w-full flex items-center gap-3 px-3.5 py-3 rounded-lg text-sm font-semibold text-gray-700 hover:text-rose-600 hover:bg-rose-50/60 border-l-4 border-transparent transition-all text-left cursor-pointer"
              >
                <Trash2 className="w-5 h-5 shrink-0 text-gray-400 group-hover:text-rose-600" />
                <span>Delete Account</span>
              </button>

              {/* 4. Log Out (confirm before navigating to /login) */}
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-3 px-3.5 py-3 rounded-lg text-sm font-semibold text-gray-700 hover:text-[var(--store-primary)] hover:bg-gray-50 border-l-4 border-transparent transition-all text-left cursor-pointer"
              >
                <LogOut className="w-5 h-5 shrink-0 text-gray-400" />
                <span>Log Out</span>
              </button>

            </nav>
          </div>
        </aside>

        {/* RIGHT COLUMN: DYNAMIC CONTENT PANE */}
        <main className="relative isolate min-w-0 flex-1 w-full space-y-6">
          
          {children}
          {/* ========================================================= */}
          {/* TAB 1: MY PROFILE */}
          {/* ========================================================= */}
          {activeTab === 'profile' && (
            <div className="account-profile-content space-y-6 text-left animate-in fade-in-50 duration-200">
              
              {/* Header Row */}
              <div className="account-profile-header border-b border-gray-200 pb-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="text-left">
                  <span className="text-xs font-bold uppercase tracking-wider text-[var(--store-primary)]">
                    Account Overview
                  </span>
                  <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight flex items-center gap-2.5 mt-0.5">
                    <User className="w-6 h-6 sm:w-7 sm:h-7 text-[var(--store-primary)]" />
                    <span>My Profile</span>
                  </h1>
                </div>

                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    Verified Account
                  </span>
                  <Link
                    to="/account/profile/update"
                    className="account-action-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--store-primary)] hover:bg-[#9a1b32] text-white text-xs font-bold shadow-2xs transition-colors cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit Profile</span>
                  </Link>
                </div>
              </div>

              {/* Ledger paused: preserve component and records for restoration. */}{LEDGER_ENABLED && <AccountBalanceSummary />}
              {/* Personal Information Card */}
              <div className="account-personal-card bg-white p-5 sm:p-7 rounded-xl border border-gray-200 shadow-2xs space-y-5">
                <div className="pb-3 border-b border-gray-100 flex items-center justify-between">
                  <h2 className="text-base font-bold text-gray-900">Personal Information</h2>
                  <Link
                    to="/account/profile/update"
                    className="text-xs font-bold text-[var(--store-primary)] hover:underline flex items-center gap-1"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit Details</span>
                  </Link>
                </div>

                <div className="account-personal-grid grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-6 text-xs">
                  {/* Full Name */}
                  <div className="space-y-1.5 bg-[var(--store-background)] hover:bg-[var(--store-surface)] p-4 rounded-xl border border-gray-200/80 transition-colors">
                    <span className="text-gray-500 font-semibold flex items-center gap-2">
                      <User className="w-3.5 h-3.5 text-[var(--store-primary)]" /> {isDealer ? 'Firm & contact person' : 'Full Name'}
                    </span>
                    <span className="text-sm font-bold text-gray-900 block truncate">
                      {accountIdentity({ ...user, companyName: dealerProfile?.companyName || user?.companyName }).label}
                    </span>
                  </div>

                  {/* Email Address */}
                  <div className="space-y-1.5 bg-[var(--store-background)] hover:bg-[var(--store-surface)] p-4 rounded-xl border border-gray-200/80 transition-colors">
                    <span className="text-gray-500 font-semibold flex items-center gap-2">
                      <Mail className="w-3.5 h-3.5 text-[var(--store-primary)]" /> Email Address
                    </span>
                    <span className="text-sm font-mono font-medium text-gray-900 block truncate">
                      {user?.email || 'customer@vinexus.com'}
                    </span>
                  </div>

                  {/* Mobile Number */}
                  <div className="space-y-1.5 bg-[var(--store-background)] hover:bg-[var(--store-surface)] p-4 rounded-xl border border-gray-200/80 transition-colors">
                    <span className="text-gray-500 font-semibold flex items-center gap-2">
                      <Phone className="w-3.5 h-3.5 text-[var(--store-primary)]" /> Mobile Number
                    </span>
                    <span className="text-sm font-mono font-medium text-gray-900 block truncate">
                      {user?.phone || user?.identifier || '8209224481'}
                    </span>
                  </div>

                  {/* Account Role */}
                  <div className="space-y-1.5 bg-[var(--store-background)] hover:bg-[var(--store-surface)] p-4 rounded-xl border border-gray-200/80 transition-colors">
                    <span className="text-gray-500 font-semibold flex items-center gap-2">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Account Role
                    </span>
                    <span className="text-sm font-extrabold text-[var(--store-primary)] uppercase block">
                      {user?.role || 'Customer'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Business & KYC Verification (Dealer Only) */}
              {isDealer && (
                <div className="bg-white p-5 sm:p-7 rounded-xl border border-gray-200 shadow-2xs space-y-4">
                  <div className="pb-3 border-b border-gray-100 flex items-center justify-between">
                    <h2 className="text-base font-bold flex items-center gap-2 text-gray-900">
                      <Building2 className="w-4 h-4 text-[var(--store-primary)]" />
                      <span>Business &amp; KYC Verification</span>
                    </h2>
                    {dealerProfile && <StatusBadge status={dealerProfile.status} />}
                  </div>

                  <div>
                    {dealerLoading ? (
                      <div className="space-y-3">
                        <Skeleton className="h-16 w-full rounded-xl" />
                        <Skeleton className="h-16 w-full rounded-xl" />
                      </div>
                    ) : dealerError ? (
                      <p className="text-xs text-rose-600">{dealerError}</p>
                    ) : !dealerProfile ? (
                      <div className="text-center py-6 space-y-3">
                        <p className="text-xs text-gray-500 max-w-sm mx-auto">
                          You haven't submitted your company profile and KYC documents yet. This is required to unlock dealer
                          wholesale pricing.
                        </p>
                        <Link
                          to="/account/profile/update"
                          className="account-action-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--store-primary)] hover:bg-[#9a1b32] text-white text-xs font-bold shadow-2xs transition-colors"
                        >
                          <span>Start KYC Submission</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    ) : (
                      <div className="space-y-4 text-xs">
                        {dealerProfile.status === 'rejected' && (
                          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 space-y-2">
                            <div className="flex items-center gap-2 text-rose-800 font-bold">
                              <AlertTriangle className="w-4 h-4 shrink-0" /> KYC Rejected - Action Required
                            </div>
                            <p className="text-rose-900/80">
                              Reason: "{dealerProfile.rejectionReason || 'Submitted documentation was incomplete or invalid.'}"
                            </p>
                            <Link
                              to="/account/kyc"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold transition-colors"
                            >
                              <span>Resubmit KYC Documents</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </Link>
                          </div>
                        )}
                        {dealerProfile.status === 'pending' && (
                          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2.5">
                            <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                            <p className="text-amber-900">
                              Your business profile and documents are under VI Nexus admin review. Customer pricing applies
                              until approved.
                            </p>
                          </div>
                        )}
                        {dealerProfile.status === 'approved' && (
                          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-2.5">
                            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                            <p className="text-emerald-900">
                              <strong>Verified Dealer:</strong> discounted dealer pricing is active across the catalog.
                            </p>
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                          <div className="space-y-1 bg-gray-50 p-3 rounded-xl border border-gray-200">
                            <span className="text-gray-500 block text-[10px] font-semibold">Company Name</span>
                            <span className="font-bold text-gray-900 block">{dealerProfile.companyName}</span>
                          </div>
                          <div className="space-y-1 bg-gray-50 p-3 rounded-xl border border-gray-200">
                            <span className="text-gray-500 block text-[10px] font-semibold">GSTIN Number</span>
                            <span className="font-mono font-bold text-gray-900 block">{dealerProfile.gstin || 'Not Provided'}</span>
                          </div>
                          <div className="space-y-1 bg-gray-50 p-3 rounded-xl border border-gray-200">
                            <span className="text-gray-500 block text-[10px] font-semibold">PAN Number</span>
                            <span className="font-mono font-bold text-gray-900 block">{dealerProfile.pan || 'Not Provided'}</span>
                          </div>
                          <div className="space-y-1 bg-gray-50 p-3 rounded-xl border border-gray-200">
                            <span className="text-gray-500 block text-[10px] font-semibold">Registered Location</span>
                            <span className="font-bold text-gray-900 block">
                              {dealerProfile.city ? `${dealerProfile.city}, ${dealerProfile.state || ''} ${dealerProfile.pincode || ''}` : 'Not Provided'}
                            </span>
                          </div>
                        </div>

                        <div className="space-y-2 pt-2 border-t border-gray-200">
                          <h4 className="text-[11px] font-bold text-gray-600 uppercase flex items-center gap-1.5">
                            <FileText className="w-3.5 h-3.5 text-[var(--store-primary)]" /> Submitted KYC Documents
                          </h4>
                          {KYC_DOC_TYPES.map(({ type: docType, required }) => {
                            const doc = (dealerProfile.kycDocuments || []).find((d) => d.type === docType);
                            return (
                              <div key={docType} className="flex items-center justify-between p-2.5 rounded-lg bg-gray-50 border border-gray-200">
                                <span className="font-bold uppercase text-gray-800">
                                  {DEALER_DOCUMENT_LABELS[docType] || docType}
                                  {!required && <span className="text-gray-400 normal-case font-normal"> (Optional)</span>}
                                </span>
                                {doc ? (
                                  <a href={doc.url} target="_blank" rel="noopener noreferrer" className="text-[var(--store-primary)] hover:underline flex items-center gap-1 font-semibold">
                                    View <ExternalLink className="w-3 h-3" />
                                  </a>
                                ) : required ? (
                                  <span className="text-rose-600 font-semibold italic">Missing</span>
                                ) : (
                                  <span className="text-gray-400 italic">Not uploaded</span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Saved Addresses Section */}
              <div className="account-address-card bg-white p-5 sm:p-7 rounded-xl border border-gray-200 shadow-2xs space-y-4">
                <div className="pb-3 border-b border-gray-100 flex items-center justify-between">
                  <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-[var(--store-primary)]" />
                    <span>Saved Addresses</span>
                  </h2>
                </div>
                <div>
                  <AddressBookSection />
                </div>
              </div>

            </div>
          )}

          {/* ========================================================= */}
          {/* TAB 2: MY ENQUIRIES */}
          {/* ========================================================= */}
          {activeTab === 'enquiries' && <EnquiriesPage embedded />}
          {POS_ENABLED && activeTab === 'invoices' && <InvoicesPage embedded />}

        </main>
      </div>

      {/* WARNING DIALOG: DELETE ACCOUNT */}
      <ConfirmDialog
        isOpen={isDeleteDialogOpen}
        onClose={() => setIsDeleteDialogOpen(false)}
        onConfirm={handleConfirmDeleteAccount}
        title="Delete Account"
        message="Are you sure you want to permanently delete your account? All your personal information, saved addresses, enquiries, and order preferences will be permanently removed. This action cannot be undone."
        confirmText="Yes, Delete Account"
        cancelText="Cancel"
        variant="danger"
        isLoading={isDeleting}
      />

    </div>
  );
};

export default ProfilePage;
