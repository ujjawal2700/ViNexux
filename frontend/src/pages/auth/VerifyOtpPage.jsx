import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import AuthShell from '../../components/auth/AuthShell';
import useToast from '../../hooks/useToast';
import { ArrowLeft, ArrowRight, ShieldAlert, MessageSquare, Mail } from 'lucide-react';
import { ROLES } from '../../constants';
import { clearLastCustomerPhone, setLastCustomerPhone } from '../../utils/tokenStorage';

export const VerifyOtpPage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();

  const identifier = location.state?.identifier || '';
  const portal = location.state?.portal || (location.pathname.startsWith('/admin') ? 'admin' : 'customer');
  const mockOtpEnabled = location.state?.mockOtpEnabled === true;
  const mockOtp = location.state?.mockOtp;
  const rememberPhone = location.state?.rememberPhone !== false;

  // Format phone number nicely (e.g. +91 8209224481)
  const formatPhoneNumber = (val) => {
    if (!val || val.includes('@')) return val;
    const clean = val.replace(/\D/g, '');
    if (clean.length === 10) {
      return `+91 ${clean}`;
    }
    if (clean.length > 10 && clean.startsWith('91')) {
      return `+91 ${clean.slice(2)}`;
    }
    return val;
  };

  const displayIdentifier = formatPhoneNumber(identifier);

  const updateRememberedPhone = (response) => {
    const authenticatedUser = response?.data?.user || response?.user;
    if (portal !== 'admin' && authenticatedUser?.role === ROLES.CUSTOMER && /^\d{10}$/.test(identifier)) {
      if (rememberPhone) setLastCustomerPhone(identifier);
      else clearLastCustomerPhone();
    }
  };

  // 6 digit OTP state
  const [digits, setDigits] = useState(['', '', '', '', '', '']);
  const inputRefs = useRef([]);
  const verificationPending = useRef(false);
  const lastAutoAttempt = useRef(null);

  const [loading, setLoading] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [error, setError] = useState(null);

  // Live SMS resends unlock after the server-enforced 60-second cooldown.
  const [timer, setTimer] = useState(
    mockOtpEnabled ? 0 : (location.state?.resendAvailableInSeconds ?? 60)
  );

  const { verifyOtp, sendOtp, forceLogin, sessionConflict, conflictTicket } = useAuth();

  // Timer countdown effect
  useEffect(() => {
    let interval = null;
    if (timer > 0) {
      interval = setInterval(() => {
        setTimer((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [timer]);

  // Auto focus first input on mount
  useEffect(() => {
    if (inputRefs.current[0]) {
      inputRefs.current[0].focus();
    }
  }, []);

  const otpValue = digits.join('');

  // Handle single digit input
  const handleDigitChange = (e, index) => {
    const val = e.target.value;
    if (val.length >= 6) {
      const code = val.replace(/\D/g, '').slice(0, 6);
      if (!code) return;
      setDigits(Array.from({ length: 6 }, (_, position) => code[position] || ''));
      setError(null);
      inputRefs.current[Math.min(code.length, 5)]?.focus();
      return;
    }
    const lastChar = val.substring(val.length - 1);

    if (val && !/^\d+$/.test(lastChar)) return;

    const newDigits = [...digits];
    newDigits[index] = lastChar;
    setDigits(newDigits);
    setError(null);

    // Auto-advance to next input
    if (lastChar && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  // Handle backspace navigation
  const handleKeyDown = (e, index) => {
    if (e.key === 'Backspace') {
      if (!digits[index] && index > 0) {
        inputRefs.current[index - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  // Handle paste of 6-digit OTP
  const handlePaste = (e) => {
    e.preventDefault();
    const pastedData = e.clipboardData.getData('text').trim().replace(/\D/g, '').slice(0, 6);
    if (!pastedData) return;

    const newDigits = ['', '', '', '', '', ''];
    for (let i = 0; i < pastedData.length; i++) {
      newDigits[i] = pastedData[i];
    }
    setDigits(newDigits);
    setError(null);

    const targetIndex = Math.min(pastedData.length, 5);
    inputRefs.current[targetIndex]?.focus();
  };

  // Verify action
  const handleVerify = async (e) => {
    if (e) e.preventDefault();
    if (verificationPending.current || sessionConflict) return;
    if (!identifier) {
      setError('Please return to login and request a new verification code.');
      return;
    }
    if (otpValue.length < 6) {
      setError('Please enter complete 6-digit verification code');
      return;
    }

    verificationPending.current = true;
    lastAutoAttempt.current = otpValue;
    setLoading(true);
    setError(null);

    try {
      const res = await verifyOtp(identifier, otpValue, portal);
      if (res.sessionConflict) {
        return;
      }
      if (res.success || res.data?.accessToken) {
        updateRememberedPhone(res);
        toast.success('Verification successful!');
        if (portal === 'admin') {
          navigate('/admin/dashboard', { replace: true });
        } else {
          const destination = location.state?.from || '/';
          navigate(destination, { replace: true });
        }
      } else {
        setError(res.message || 'OTP verification failed');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid or expired verification code');
    } finally {
      verificationPending.current = false;
      setLoading(false);
    }
  };

  // A complete code is submitted once. A failed code waits for an edit or manual retry.
  const verifyLatest = useRef(handleVerify);
  useEffect(() => { verifyLatest.current = handleVerify; });
  useEffect(() => {
    if (otpValue.length !== 6) {
      lastAutoAttempt.current = null;
      return;
    }
    if (!sessionConflict && !resendLoading && lastAutoAttempt.current !== otpValue) {
      lastAutoAttempt.current = otpValue;
      void verifyLatest.current();
    }
  }, [otpValue, sessionConflict, resendLoading]);

  // Resend action
  const handleResend = async () => {
    setResendLoading(true);
    setError(null);
    try {
      const res = await sendOtp(identifier, portal, undefined, location.state?.password);
      if (res.success) {
        setDigits(['', '', '', '', '', '']);
        lastAutoAttempt.current = null;
        inputRefs.current[0]?.focus();
        toast.success('A new verification code has been sent!');
        setTimer(res.data?.resendAvailableInSeconds ?? 60);
      } else {
        setError(res.message || 'Failed to resend OTP');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Error requesting new verification code');
    } finally {
      setResendLoading(false);
    }
  };

  // Force login on session conflict
  const handleForceLogin = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await forceLogin(conflictTicket, portal);
      if (res.success || res.data?.accessToken) {
        updateRememberedPhone(res);
        toast.success('Other device disconnected! Logging you in...');
        if (portal === 'admin') {
          navigate('/admin/dashboard', { replace: true });
        } else {
          const destination = location.state?.from || '/';
          navigate(destination, { replace: true });
        }
      } else {
        setError(res.message || 'Force login failed');
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to invalidate existing active session');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell admin={portal === 'admin'} title="Enter your code." description={portal === 'admin' ? 'Enter the verification code sent by SMS to your registered administrator mobile.' : <>We sent a 6-digit code to <strong className="font-semibold text-gray-800">{displayIdentifier || 'your registered contact'}</strong>.</>} eyebrow={portal === 'admin' ? 'ADMINISTRATOR VERIFICATION' : 'VERIFY IT’S YOU'} steps={['Request code', 'Verify & login']} currentStep={2}>
      <div className="auth-otp-icon">{identifier.includes('@') && portal !== 'admin' ? <Mail size={23} strokeWidth={1.6} /> : <MessageSquare size={23} strokeWidth={1.6} />}</div>
      {mockOtpEnabled && <div className="auth-note mb-5">Mock mode is enabled. Use code {mockOtp || '123456'}.</div>}
      {error && <div role="alert" className="auth-alert">{error}</div>}
      {sessionConflict ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-amber-900"><ShieldAlert size={18} />Active Session Conflict Detected</div>
          <p className="mb-4 text-xs leading-relaxed text-amber-900">Another device is currently logged in. Continuing will log out the active session.</p>
          <button onClick={handleForceLogin} disabled={loading} className="w-full rounded-lg bg-[#800020] px-4 py-3 text-xs font-semibold text-white disabled:opacity-50">{loading ? 'Disconnecting other device...' : 'Disconnect other device & continue'}</button>
        </div>
      ) : (
        <form onSubmit={handleVerify}>
          <label className="block" id="otp-code-label">Verification code</label>
          <div className="auth-otp-row" role="group" aria-labelledby="otp-code-label">
            {digits.map((digit, index) => <input key={index} data-otp-digit ref={el => (inputRefs.current[index] = el)} type="text" inputMode="numeric" maxLength={6} aria-label={`OTP digit ${index + 1}`} aria-invalid={Boolean(error)} autoComplete={index === 0 ? 'one-time-code' : 'off'} value={digit} disabled={loading} onFocus={event => event.target.select()} onChange={event => handleDigitChange(event, index)} onKeyDown={event => handleKeyDown(event, index)} onPaste={handlePaste} />)}
          </div>
          <p className="mb-5 text-center text-[11px] text-gray-400">You can paste the full code. We’ll verify it automatically.</p>
          <button type="submit" disabled={loading || otpValue.length < 6} className="flex w-full items-center justify-center gap-2 px-4 py-3 font-semibold disabled:opacity-50">{loading ? 'Verifying...' : <>Verify &amp; Login <ArrowRight size={15} /></>}</button>
        </form>
      )}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div aria-live="polite">{!mockOtpEnabled && (timer > 0 ? <span className="text-gray-500">Resend in {timer}s</span> : <button type="button" onClick={handleResend} disabled={resendLoading || loading} className="font-semibold text-[#800020] hover:underline disabled:opacity-50">{resendLoading ? 'Resending...' : 'Resend OTP'}</button>)}</div>
        <button type="button" onClick={() => navigate(portal === 'admin' ? '/admin/login' : '/login', { state: { identifier } })} className="flex items-center gap-1.5 font-semibold text-[#800020] hover:underline"><ArrowLeft size={13} />{portal === 'admin' ? 'Change Account' : 'Change Number'}</button>
      </div>
      <div className="mt-7 border-t border-gray-100 pt-4 text-[11px] leading-relaxed text-gray-500">{identifier.includes('@') && portal !== 'admin' ? 'Can’t find the code? Check your Spam or Junk folder before requesting another.' : 'Keep this page open while you check your SMS. Never share a verification code with anyone.'}</div>
    </AuthShell>
  );
};
export default VerifyOtpPage;
