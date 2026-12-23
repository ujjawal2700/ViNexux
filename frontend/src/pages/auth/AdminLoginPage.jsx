import { adminLocation } from '../../utils/adminLocation';
import Modal from '../../components/ui/Modal';
import { PrivacyPinRecovery } from '../../components/admin/AdminPrivacyPinForms';
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import AuthShell from '../../components/auth/AuthShell';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[6-9]\d{9}$/;

/**
 * Dedicated admin sign-in page. Separate URL from the general /login used by
 * customers/dealers. The backend independently enforces that only accounts
 * with role='admin' can authenticate through this portal (see portal:'admin'
 * on send-otp / verify-otp) - this page is a UX convenience, not the
 * security boundary.
 */
const AdminLoginPage = () => {
  const [recoverPin, setRecoverPin] = useState(false);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const { sendOtp } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    const normalizedIdentifier = identifier.trim();
    if (!normalizedIdentifier) {
      setError('Please enter your administrator email address or phone number');
      return;
    }
    const isEmail = normalizedIdentifier.includes('@');
    if ((isEmail && !EMAIL_REGEX.test(normalizedIdentifier)) || (!isEmail && !PHONE_REGEX.test(normalizedIdentifier))) {
      setError(isEmail ? 'Please enter a valid administrator email address.' : 'Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (password.length < 6) {
      setError('Please enter your administrator password');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await sendOtp(normalizedIdentifier, 'admin', undefined, password);
      if (response.success && response.data?.accessToken) navigate('/admin/dashboard', { replace: true });
      else if (response.success) {
        navigate('/admin/verify-otp', {
          state: {
            identifier: normalizedIdentifier,
            portal: 'admin',
            password,
            mockOtpEnabled: response.data?.mockOtpEnabled,
            mockOtp: response.data?.mockOtp,
            resendAvailableInSeconds: response.data?.resendAvailableInSeconds,
          },
        });
      } else {
        setError(response.message || 'Unable to sign in');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to connect to authentication server');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell admin title="Administrator sign in." description="Team members sign in with their password. Administrators also confirm an SMS code." eyebrow="VI Nexus administration" steps={['Credentials', 'Verify access']} currentStep={1}>
        {error && (
          <div role="alert" className="auth-alert flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} onKeyDown={(event) => {
          if (event.key !== 'Enter' || event.nativeEvent.isComposing || !['text', 'password'].includes(event.target.type)) return;
          event.preventDefault();
          if (!loading && !event.repeat) event.currentTarget.requestSubmit();
        }} className="space-y-5">
          <div>
            <label htmlFor="admin-identifier" className="block text-[11px] font-bold text-foreground uppercase tracking-wider mb-2">
              Administrator Email / Phone
            </label>
            <input
              id="admin-identifier"
              type="text"
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="Enter Email Address or Phone Number"
              className="w-full bg-muted/60 border border-border focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-xl px-4 py-3 text-sm text-foreground placeholder-muted-foreground outline-none transition-all font-medium"
              disabled={loading}
            />
          </div>

          <div>
            <label htmlFor="admin-password" className="block text-[11px] font-bold text-foreground uppercase tracking-wider mb-2">
              Administrator Password
            </label>
            <input
              id="admin-password"
              autoComplete="current-password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter Administrator Password"
              className="w-full bg-muted/60 border border-border focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-xl px-4 py-3 text-sm text-foreground placeholder-muted-foreground outline-none transition-all font-medium"
              disabled={loading}
            />
            <label className="flex items-center gap-2 mt-2 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showPassword}
                onChange={(e) => setShowPassword(e.target.checked)}
                className="rounded-md border-border bg-muted text-primary focus:ring-primary/20 w-3.5 h-3.5"
              />
              <span>Show password</span>
            </label>
            <div className="mt-2 text-right">
              <Link
                to="/admin/forgot-password"
                className="text-[11px] font-bold text-primary hover:underline"
              >
                Forgot administrator password?
              </Link>
            </div>
          </div>

          <details className="rounded-lg border border-gray-200 px-3 py-2.5 text-[11px] text-gray-500"><summary className="cursor-pointer font-medium">Share location (optional)</summary><p className="my-2 leading-relaxed">Location sharing is optional and recorded with administrative actions.</p><button type="button" className="font-semibold text-[#800020] underline" onClick={() => adminLocation.request().then(() => setError(null)).catch(error => setError(error.message))}>Enable location sharing</button></details>
          <Button
            type="submit"
            variant="primary"
            fullWidth
            isLoading={loading}
            size="lg"
            rightIcon={<ArrowRight className="w-4 h-4" />}
          >
            Continue
          </Button>
        </form>

        <div className="mt-5 text-center"><button type="button" className="text-xs font-bold text-primary underline" onClick={() => setRecoverPin(true)}>Forgot privacy PIN?</button></div>
        <Modal isOpen={recoverPin} onClose={() => setRecoverPin(false)} title="Set or reset privacy PIN" size="sm"><PrivacyPinRecovery login /></Modal>

    </AuthShell>
  );
};

export default AdminLoginPage;
