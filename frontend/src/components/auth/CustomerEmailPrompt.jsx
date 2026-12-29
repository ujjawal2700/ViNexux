import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import authService from '../../services/authService';
import Modal from '../ui/Modal';
import Button from '../ui/Button';

function EmailForm() {
  const { verifyCustomerEmail, logout } = useAuth();
  const [email, setEmail] = useState('');
  const [sentEmail, setSentEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [mockOtp, setMockOtp] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown(value => Math.max(0, value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);
  const send = async event => {
    event?.preventDefault();
    if (pending.current || cooldown > 0) return;
    pending.current = true; setBusy(true); setError('');
    try {
      const normalized = email.trim().toLowerCase();
      const response = await authService.sendCustomerEmailOtp(normalized);
      setSentEmail(normalized); setOtp('');
      setCooldown(response.data.resendAvailableInSeconds || 0);
      setMockOtp(response.data.mockOtpEnabled ? response.data.mockOtp || '' : '');
    } catch (failure) { setError(failure.response?.data?.message || 'Could not send the email code. Please try again.'); }
    finally { pending.current = false; setBusy(false); }
  };
  const verify = async event => {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true; setBusy(true); setError('');
    try { await verifyCustomerEmail(sentEmail, otp); }
    catch (failure) { setError(failure.response?.data?.message || 'Could not verify the code. Please try again.'); }
    finally { pending.current = false; setBusy(false); }
  };
  return <Modal isOpen title="Add and verify your email" description="Your account needs an email address. Verify it to finish signing in." closeOnOutsideClick={false} showCloseButton={false} size="sm">
    <form onSubmit={sentEmail ? verify : send} className="space-y-4">
      {!sentEmail ? <label className="block text-sm font-medium">Email address
        <input type="email" autoComplete="email" autoFocus required maxLength={254} value={email} disabled={busy} onChange={event => setEmail(event.target.value)} className="mt-1 block w-full rounded-lg border border-gray-300 p-3" />
      </label> : <>
        <p role="status" className="text-sm text-gray-600">Enter the 6-digit code sent to <strong>{sentEmail}</strong>.</p>
        <p className="text-xs leading-relaxed text-gray-500">Haven’t received the OTP? Check your Spam or Junk folder, then try resending the code.</p>
        <label className="block text-sm font-medium">Email verification code
          <input autoFocus autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" required maxLength={6} value={otp} disabled={busy} onChange={event => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))} className="mt-1 block w-full rounded-lg border border-gray-300 p-3 tracking-widest" />
        </label>
        {mockOtp && <p className="text-xs text-amber-700">Test email code: {mockOtp} (mock delivery is enabled).</p>}
      </>}
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      <Button type="submit" className="w-full" disabled={busy || (sentEmail ? otp.length !== 6 : cooldown > 0)}>{busy ? 'Please wait…' : sentEmail ? 'Verify email & continue' : cooldown > 0 ? `Send code in ${cooldown}s` : 'Send email code'}</Button>
      {sentEmail && <div className="flex justify-between gap-3 text-sm">
        <button type="button" disabled={busy || cooldown > 0} onClick={send} className="text-primary disabled:text-gray-400">{cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend email code'}</button>
        <button type="button" disabled={busy} onClick={() => { setSentEmail(''); setOtp(''); setMockOtp(''); setError(''); }} className="text-primary">Change email</button>
      </div>}
      <button type="button" disabled={busy} onClick={() => logout('customer')} className="block w-full py-2 text-sm text-gray-600">Sign out</button>
    </form>
  </Modal>;
}

export default function CustomerEmailPrompt() {
  const { user, accessToken, isLoading } = useAuth();
  const { pathname } = useLocation();
  if (isLoading || !accessToken || user?.role !== 'customer' || user.email?.trim() || pathname.startsWith('/admin')) return null;
  // Linking an email needs a proven number; without one this window could not be completed.
  if (user.isPhoneVerified === false) return null;
  return <EmailForm key={user._id || user.id} />;
}
