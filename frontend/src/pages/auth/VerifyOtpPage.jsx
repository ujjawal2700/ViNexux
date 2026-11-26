import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import Logo from '../../components/ui/Logo';
import useToast from '../../hooks/useToast';
import { ArrowLeft, Check, ShieldAlert } from 'lucide-react';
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
    <div className="min-h-[calc(100vh-140px)] flex items-center justify-center p-4 sm:p-6 bg-white sm:bg-[#f8fafc] text-gray-900">
      {/* Mega Jaipur Layout Card with ViNexus Maroon Brand Styling */}
      <div className="w-full max-w-[430px] bg-white rounded-lg sm:shadow-sm sm:border sm:border-gray-200/90 p-5 sm:p-7">
        {/* Brand Logo Header */}
        <div className="flex justify-center mb-5">
          <Link to="/" className="inline-block transition-transform hover:scale-105" aria-label="Go to home">
            <Logo className="h-10 sm:h-11 w-auto max-w-[200px] object-contain" />
          </Link>
        </div>

        {/* Top Segmented Header */}
        {portal === 'admin' ? (
          <div className="mb-6 p-2.5 bg-[#fdf2f4] border border-[#f3d5dc] rounded text-center">
            <span className="text-xs font-bold text-[var(--store-primary,#800020)] uppercase tracking-wider">ViNexus Administrator Verification</span>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 mb-6">
            <button
              type="button"
              className="py-2.5 bg-[var(--store-primary,#800020)] text-white font-bold text-xs sm:text-sm rounded text-center shadow-xs select-none"
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => navigate('/register')}
              className="py-2.5 bg-[#fdf2f4] hover:bg-[#fae1e6] text-[var(--store-primary,#800020)] hover:text-[var(--store-primary-hover,#590016)] font-semibold text-xs sm:text-sm rounded text-center transition-colors select-none cursor-pointer"
            >
              Register
            </button>
          </div>
        )}

        {/* Back Button + Title Block */}
        <div className="flex items-center gap-3.5 mb-4 text-left">
          <button
            type="button"
            onClick={() => navigate(portal === 'admin' ? '/admin/login' : '/login', { state: { identifier } })}
            className="w-9 h-9 rounded bg-[#fdf2f4] hover:bg-[#fae1e6] text-[var(--store-primary,#800020)] flex items-center justify-center shrink-0 transition-colors cursor-pointer border border-[#f3d5dc]"
            title="Go back"
            aria-label="Go back"
          >
            <ArrowLeft className="w-4 h-4 text-[var(--store-primary,#800020)] stroke-[2.5]" />
          </button>
          <div className="flex flex-col">
            <h1 className="text-base sm:text-lg font-bold text-gray-900 leading-tight">
              Verify OTP
            </h1>
            <p className="text-xs text-gray-500 font-medium mt-0.5">
              {portal === 'admin' ? 'Code sent by SMS to your registered mobile number' : `Code sent to ${displayIdentifier}`}
            </p>
          </div>
        </div>

        {/* Maroon-Tinted Info Notice Banner */}
        <div className="bg-[#fdf2f4] border border-[#f3d5dc] rounded p-2.5 sm:p-3 flex items-center gap-2.5 text-xs text-[var(--store-primary,#800020)] font-semibold mb-6">
          <div className="w-5 h-5 rounded bg-[var(--store-primary,#800020)] flex items-center justify-center text-white shrink-0">
            <span className="text-[9px] leading-none font-black tracking-tighter">•••</span>
          </div>
          <span>{mockOtpEnabled ? `Mock mode is enabled. Use code ${mockOtp || '123456'}.` : `Check your ${portal === 'admin' || !identifier.includes('@') ? 'SMS' : 'email'} for the 6-digit code`}</span>
        </div>

        {/* Error Alert Notice */}
        {error && (
          <div className="mb-4 p-2.5 rounded bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium text-left">
            {error}
          </div>
        )}

        {/* Session Conflict Handling */}
        {sessionConflict ? (
          <div className="w-full p-4 rounded-lg bg-amber-50 border border-amber-200 mb-5 text-left">
            <div className="flex items-center gap-2 text-amber-800 font-bold text-xs mb-1.5">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              Active Session Conflict Detected
            </div>
            <p className="text-xs text-amber-900/80 leading-relaxed mb-3">
              Another device is currently logged in. Continuing will log out the active session.
            </p>
            <button
              onClick={handleForceLogin}
              disabled={loading}
              className="w-full bg-[var(--store-primary,#800020)] hover:bg-[var(--store-primary-hover,#9a1b32)] text-white font-bold py-2.5 px-4 rounded text-xs transition-colors flex items-center justify-center gap-2"
            >
              {loading ? 'Disconnecting other device...' : 'Disconnect other device & continue'}
            </button>
          </div>
        ) : (
          <form onSubmit={handleVerify} className="w-full">
            {/* 6 Square OTP Inputs with ViNexus Maroon Border */}
            <div className="flex items-center justify-between gap-1.5 sm:gap-2 mb-5">
              {digits.map((digit, index) => (
                <input
                  key={index}
                  ref={(el) => (inputRefs.current[index] = el)}
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  aria-label={`OTP digit ${index + 1}`}
                  autoComplete={index === 0 ? 'one-time-code' : 'off'}
                  value={digit}
                  disabled={loading}
                  onChange={(e) => handleDigitChange(e, index)}
                  onKeyDown={(e) => handleKeyDown(e, index)}
                  onPaste={handlePaste}
                  className="w-11 h-12 sm:w-12 sm:h-14 text-center text-xl sm:text-2xl font-bold text-gray-900 bg-white border-2 border-[var(--store-primary,#800020)] focus:border-[var(--store-primary-hover,#9a1b32)] focus:outline-none focus:ring-2 focus:ring-[var(--store-primary,#800020)]/20 rounded transition-all select-none disabled:opacity-50"
                />
              ))}
            </div>

            {/* Action Button: Verify & Login in ViNexus Maroon */}
            <button
              type="submit"
              disabled={loading || otpValue.length < 6}
              className="w-full py-3 px-4 bg-[var(--store-primary,#800020)] hover:bg-[var(--store-primary-hover,#9a1b32)] active:scale-[0.99] text-white font-bold text-sm rounded shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed mb-3.5"
            >
              {loading ? (
                <span className="flex items-center gap-2">
                  Verifying...
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  <div className="w-4 h-4 rounded-full bg-white flex items-center justify-center text-[var(--store-primary,#800020)] shrink-0">
                    <Check className="w-2.5 h-2.5 stroke-[3.5]" />
                  </div>
                  Verify &amp; Login
                </span>
              )}
            </button>
          </form>
        )}

        {/* Bottom Actions Row: live resend cooldown / Change Number */}
        <div className="flex items-center justify-between text-xs pt-1 text-gray-500 font-medium">
          <div>
            {!mockOtpEnabled && (timer > 0 ? (
              <span className="text-gray-400">Resend in {timer}s</span>
            ) : (
              <button
                type="button"
                onClick={handleResend}
                disabled={resendLoading || loading}
                className="text-[var(--store-primary,#800020)] font-bold hover:underline cursor-pointer disabled:opacity-50"
              >
                {resendLoading ? 'Resending...' : 'Resend OTP'}
              </button>
            ))}
          </div>

          <div>
            <button
              type="button"
              onClick={() => navigate(portal === 'admin' ? '/admin/login' : '/login', { state: { identifier } })}
              className="text-[var(--store-primary,#800020)] font-bold hover:underline cursor-pointer"
            >
              {portal === 'admin' ? 'Change Account' : 'Change Number'}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};

export default VerifyOtpPage;
