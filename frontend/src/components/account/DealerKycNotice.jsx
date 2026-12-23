import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import Modal from '../ui/Modal';
import { DEALER_KYC_REMINDER_MS, isDealerKycRevoked } from '../../../../shared/dealerKyc.js';

function RevokedNotice({ user }) {
  const storageKey = `dealer-kyc-reminder:${user._id || user.id}:${user.kycReviewedAt || ''}:${user.kycRejectionReason || ''}`;
  const [reminder, setReminder] = useState(() => {
    let lastDismissed = 0;
    try { lastDismissed = Number(sessionStorage.getItem(storageKey)) || 0; } catch { /* Storage is optional. */ }
    return { lastDismissed, open: Date.now() - lastDismissed >= DEALER_KYC_REMINDER_MS };
  });
  const reason = user.kycRejectionReason || 'Please contact the VI Nexus team for the revocation reason.';
  const dismiss = () => {
    const lastDismissed = Date.now(); setReminder({ lastDismissed, open: false });
    try { sessionStorage.setItem(storageKey, String(lastDismissed)); } catch { /* Keep the in-memory reminder. */ }
  };
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden && !document.querySelector('[role="dialog"]')) {
        setReminder(current => current.open || Date.now() - current.lastDismissed < DEALER_KYC_REMINDER_MS ? current : { ...current, open: true });
      }
    }, 15000);
    return () => clearInterval(timer);
  }, []);
  return <>
    <div role="status" aria-label="Dealer KYC revoked" className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-center text-xs font-medium text-amber-950">
      Your KYC was revoked by the admin. Reason: <strong className="break-words">{reason}</strong> <Link className="font-bold underline" to="/account/kyc">Reapply for KYC</Link>
    </div>
    <Modal isOpen={reminder.open} onClose={dismiss} title="Your dealer KYC has been revoked" size="md" footer={<><Link to="/account/kyc" onClick={dismiss} className="rounded-lg border px-4 py-2 text-sm font-semibold">Reapply for KYC</Link><button type="button" onClick={dismiss} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white">Understood</button></>}>
      <p className="break-words text-sm">Your KYC was revoked by the admin. Reason: <strong>{reason}</strong></p>
    </Modal>
  </>;
}

export default function DealerKycNotice() {
  const { user, refreshUser } = useAuth();
  useEffect(() => {
    if (user?.role !== 'dealer') return undefined;
    const refresh = () => { if (!document.hidden) refreshUser().catch(() => {}); };
    const timer = setInterval(refresh, 60000);
    window.addEventListener('vinexus-push', refresh);
    return () => { clearInterval(timer); window.removeEventListener('vinexus-push', refresh); };
  }, [user?.role, refreshUser]);
  return isDealerKycRevoked(user) ? <RevokedNotice key={`${user._id || user.id}:${user.kycReviewedAt || ''}:${user.kycRejectionReason || ''}`} user={user} /> : null;
}
