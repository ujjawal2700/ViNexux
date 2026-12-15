import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import AuthShell from '../../components/auth/AuthShell';
import { Mail, User, MessageSquare, Check, ArrowRight } from 'lucide-react';
import SignupWizard from './SignupWizard';
import { getLastCustomerPhone } from '../../utils/tokenStorage';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[6-9]\d{9}$/;

export const LoginPage = ({ initialTab = 'login' }) => {
  const [searchParams] = useSearchParams();
  const queryMode = searchParams.get('mode') || searchParams.get('tab');
  const roleParam = searchParams.get('role');
  const navigate = useNavigate();
  const location = useLocation();
  const [savedPhone] = useState(() => getLastCustomerPhone());

  // Mode: 'login' or 'signup'
  const [activeTab, setActiveTab] = useState(
    queryMode === 'signup' || queryMode === 'register' ? 'signup' : initialTab
  );

  // Input States - Sign In
  const [identifier, setIdentifier] = useState(() => location.state?.identifier || savedPhone);
  const [otpChannel, setOtpChannel] = useState('sms');
  const [rememberMe, setRememberMe] = useState(true);

  // Status States
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const { sendOtp } = useAuth();
  useEffect(() => {
    if (queryMode === 'signup' || queryMode === 'register') {
      setActiveTab('signup');
    } else if (queryMode === 'login') {
      setActiveTab('login');
    }
  }, [queryMode]);

  const handleTabSwitch = (tab) => {
    setActiveTab(tab);
    setError(null);
    setIdentifier(tab === 'login' ? savedPhone : '');
    navigate(tab === 'signup' ? '/register' : '/login', { replace: true });
  };

  // Handle Sign In submission (OTP flow)
  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    const normalizedIdentifier = identifier.trim();
    if (!normalizedIdentifier) {
      setError('Please enter a valid email address or phone number');
      return;
    }
    const isEmail = normalizedIdentifier.includes('@');
    if ((isEmail && !EMAIL_REGEX.test(normalizedIdentifier)) || (!isEmail && !PHONE_REGEX.test(normalizedIdentifier))) {
      setError(isEmail ? 'Please enter a valid email address.' : 'Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (otpChannel === 'sms' && isEmail) {
      setError('Enter your registered mobile number to receive the OTP by SMS.');
      return;
    }
    if (otpChannel === 'email' && !isEmail) {
      setError('Enter your registered email address to receive the OTP by email.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await sendOtp(normalizedIdentifier);
      if (response.success) {
        navigate('/verify-otp', {
          state: {
            identifier: normalizedIdentifier,
            from: location.state?.from?.pathname,
            mockOtpEnabled: response.data?.mockOtpEnabled,
            mockOtp: response.data?.mockOtp,
            resendAvailableInSeconds: response.data?.resendAvailableInSeconds,
            rememberPhone: rememberMe,
          },
        });
      } else {
        setError(response.message || 'Failed to send verification code.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to connect to authentication server.');
    } finally {
      setLoading(false);
    }
  };

  if (activeTab === 'signup') return <SignupWizard onSwitchToLogin={() => handleTabSwitch('login')} initialRole={roleParam || 'customer'} />;

  return (
    <AuthShell title="Sign in." description="Your prices, enquiries and orders. Enter your registered details to continue.">
      <div className="auth-tabs" aria-label="Account access">
        <button type="button" aria-pressed={true} onClick={() => handleTabSwitch('login')}>Login</button>
        <button type="button" aria-pressed={false} onClick={() => handleTabSwitch('signup')}>Register</button>
      </div>
      {error && <div role="alert" className="auth-alert">{error}</div>}
      <form onSubmit={handleLoginSubmit} className="space-y-5">
        <div className="space-y-2">
          <label htmlFor="login-identifier" className="block">Email ID or mobile number</label>
          <div className="relative">
            <User className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
            <input id="login-identifier" type="text" autoComplete="username" required value={identifier} onChange={event => setIdentifier(event.target.value)} placeholder="Email ID Or 9876543210" className="w-full py-3 pl-10 pr-4" disabled={loading} aria-describedby="login-identifier-help" />
          </div>
          <p id="login-identifier-help" className="text-[11px] leading-relaxed text-gray-500">{savedPhone && identifier === savedPhone ? 'Your previously used mobile number has been filled in.' : 'Use the details registered with your account.'}</p>
        </div>
        <fieldset className="space-y-2"><legend className="mb-2 text-[11px] font-semibold text-gray-500">Send your verification code via</legend>
          <div className="auth-channel-grid">{[['sms', MessageSquare, 'SMS', 'On your mobile'], ['email', Mail, 'Email', 'In your inbox']].map(([channel, Icon, label, detail]) => <button key={channel} type="button" aria-label={label} disabled={loading} aria-pressed={otpChannel === channel} onClick={() => setOtpChannel(channel)} className="auth-channel"><Icon size={18} strokeWidth={1.7} /><span><strong>{label}</strong><small>{detail}</small></span>{otpChannel === channel && <Check size={14} className="auth-channel-check" />}</button>)}</div>
        </fieldset>
        <label className="flex cursor-pointer items-center gap-2.5"><input type="checkbox" checked={rememberMe} onChange={event => setRememberMe(event.target.checked)} className="h-4 w-4 rounded" /><span className="font-normal">Remember this mobile number</span></label>
        <button type="submit" disabled={loading} className="flex w-full items-center justify-center gap-2 px-4 py-3 font-semibold disabled:opacity-50"><span>{loading ? 'Sending code…' : 'Get OTP & Login'}</span><ArrowRight size={15} /></button>
        <p className="text-center text-[10px] text-gray-400">No password to remember. Just a verification code.</p>
      </form>
      <div className="auth-account-footer">New here? <button type="button" onClick={() => handleTabSwitch('signup')} className="font-semibold text-[#800020] hover:underline">Create account</button></div>
    </AuthShell>
  );
};
export default LoginPage;
