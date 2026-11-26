import { adminLocation } from '../../utils/adminLocation';
import Modal from '../../components/ui/Modal';
import { PrivacyPinRecovery } from '../../components/admin/AdminPrivacyPinForms';
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import { ArrowRight, ShieldCheck, Lock } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import Logo from '../../components/ui/Logo';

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
      if (response.success) {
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
        setError(response.message || 'Failed to send OTP code');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to connect to authentication server');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6 relative overflow-hidden bg-background bg-grid-pattern">
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-primary/10 rounded-full blur-3xl pointer-events-none"></div>

      <div className="w-full max-w-md p-8 sm:p-10 rounded-3xl border border-border shadow-2xl relative z-10 bg-card">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="relative flex items-center justify-center">
            <Logo className="h-12 sm:h-14 w-auto max-w-[240px] object-contain drop-shadow-[0_0_15px_rgba(194,24,91,0.2)]" />
          </div>
        </div>

        {error && (
          <div className="mb-6 p-3.5 rounded-xl bg-destructive/10 border border-destructive/30 text-destructive text-xs font-medium flex items-center gap-2">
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
            <label className="block text-[11px] font-bold text-foreground uppercase tracking-wider mb-2">
              Administrator Email / Phone
            </label>
            <input
              type="text"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="Enter Email Address or Phone Number"
              className="w-full bg-muted/60 border border-border focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-xl px-4 py-3 text-sm text-foreground placeholder-muted-foreground outline-none transition-all font-medium"
              disabled={loading}
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-foreground uppercase tracking-wider mb-2">
              Administrator Password
            </label>
            <input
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

          <p className="text-xs text-muted-foreground">
            Location permission is mandatory for employees and super admins. Your OTP will be sent by SMS to the mobile number registered on your administrator account.
          </p>
          <button type="button" className="text-xs font-semibold text-primary underline" onClick={() => adminLocation.requireValid().then(() => setError(null)).catch(error => setError(error.message))}>Enable location for admin sign-in</button>
          <Button
            type="submit"
            variant="primary"
            fullWidth
            isLoading={loading}
            size="lg"
            rightIcon={<ArrowRight className="w-4 h-4" />}
          >
            Request Admin OTP
          </Button>
        </form>

        <div className="mt-5 text-center"><button type="button" className="text-xs font-bold text-primary underline" onClick={() => setRecoverPin(true)}>Forgot privacy PIN?</button></div>
        <Modal isOpen={recoverPin} onClose={() => setRecoverPin(false)} title="Set or reset privacy PIN" size="sm"><PrivacyPinRecovery login /></Modal>
        <div className="mt-6 text-center text-[11px] text-muted-foreground flex items-center justify-center gap-1.5">
          <Lock className="w-3 h-3" />
          <span>Non-administrator accounts are rejected by this sign-in page</span>
        </div>
      </div>
    </div>
  );
};

export default AdminLoginPage;
