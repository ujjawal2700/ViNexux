import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import useToast from '../../hooks/useToast';
import { Mail, ArrowRight, ShieldAlert, ArrowLeft } from 'lucide-react';
import AuthShell from '../../components/auth/AuthShell';
import { startResetFlow } from '../../utils/resetFlowGuard';

/**
 * Step 1 of the "forgot password" flow: ask for the email or phone number
 * the account was registered with, and send a one-time password-reset OTP
 * to it. On success, hands off to ResetPasswordPage for OTP entry + the
 * actual password change.
 */
export const ForgotPasswordPage = ({ portal = 'customer' }) => {
  const isAdmin = portal === 'admin';
  const [identifier, setIdentifier] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const { sendOtp } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!identifier.trim()) {
      setError('Please enter your registered email address or phone number');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await sendOtp(identifier.trim(), isAdmin ? 'admin' : undefined, 'password-reset');
      if (response.success) {
        startResetFlow(identifier.trim(), portal);
        toast.success('Verification code sent!');
        navigate(isAdmin ? '/admin/reset-password' : '/reset-password', {
          state: {
            identifier: identifier.trim(),
            portal,
            mockOtpEnabled: response.data?.mockOtpEnabled,
            mockOtp: response.data?.mockOtp,
            resendAvailableInSeconds: response.data?.resendAvailableInSeconds,
          },
          replace: true,
        });
      } else {
        setError(response.message || 'Failed to send verification code.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to send verification code. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell admin={isAdmin} title={isAdmin ? 'Reset administrator password.' : 'Forgot your password?'} eyebrow="ACCOUNT RECOVERY" description={isAdmin ? 'Enter your registered details. We’ll send an SMS code to your administrator mobile.' : 'Enter your registered email or mobile number to request a password reset code.'}>
        {error && (
          <div role="alert" className="auth-alert flex items-center gap-2.5">
            <ShieldAlert className="w-4 h-4 text-rose-500 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block" htmlFor="recovery-identifier">Email address or phone</label>
          <div className="relative">
            <Mail className="w-4 h-4 text-muted-foreground absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="recovery-identifier"
              autoComplete="username"
              type="text"
              required
              autoFocus
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="Email address or phone"
              className="w-full bg-muted/40 border border-border focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-2xl pl-11 pr-4 py-3.5 text-xs text-foreground placeholder-muted-foreground outline-none transition-all font-medium"
              disabled={loading}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-primary hover:bg-primary/90 text-white font-bold rounded-full py-3.5 text-xs transition-all flex items-center justify-center gap-2 shadow-md active:scale-[0.99] disabled:opacity-50 mt-2"
          >
            <span>{loading ? 'Sending code...' : 'Send verification code'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-border text-center text-xs">
          <Link
            to={isAdmin ? '/admin/login' : '/login'}
            className="inline-flex items-center gap-1.5 font-bold text-primary hover:underline transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to {isAdmin ? 'admin ' : ''}login
          </Link>
        </div>
    </AuthShell>
  );
};

export default ForgotPasswordPage;
