import { ORGANISATION_TYPES } from '../../../../shared/dealerOrganisation.js';
import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import AuthShell from '../../components/auth/AuthShell';
import dealerService from '../../services/dealerService';
import useToast from '../../hooks/useToast';
import { INDIA_STATES, getCitiesForState, loadPlacesForState } from '../../data/indiaStatesCities';
import { OTPInput } from '../../components/ui/OTPInput';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { cn } from '../../lib/utils';
import {
  Mail,
  ArrowLeft,
  ShieldCheck,
  Sparkles,
  User,
  Building2,
  Phone,
  Upload,
  FileCheck,
  CheckCircle2,
} from 'lucide-react';

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const MSME_REGEX = /^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/;
const PINCODE_REGEX = /^\d{6}$/;
const PHONE_REGEX = /^[6-9]\d{9}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_FILE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/svg+xml', 'application/pdf'];
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const OfficeLocationPicker = lazy(() => import('../../components/auth/OfficeLocationPicker'));

const inputClass =
  'w-full bg-white border border-gray-300 focus:border-primary focus:ring-1 focus:ring-primary rounded pl-10 pr-4 py-2.5 text-xs sm:text-sm text-gray-900 placeholder-gray-400 outline-none transition-all font-medium';
const plainInputClass =
  'w-full bg-white border border-gray-300 focus:border-primary focus:ring-1 focus:ring-primary rounded px-3.5 py-2.5 text-xs sm:text-sm text-gray-900 placeholder-gray-400 outline-none transition-all font-medium';

const LegalAcceptances = ({ prefix, agreedTerms, setAgreedTerms, agreedPrivacy, setAgreedPrivacy }) => (
  <div className="flex items-start gap-2 pt-1 text-left text-xs text-gray-700">
    <input id={`${prefix}-legal`} aria-labelledby={`${prefix}-legal-text`} type="checkbox" checked={agreedTerms && agreedPrivacy} onChange={(e) => { setAgreedTerms(e.target.checked); setAgreedPrivacy(e.target.checked); }} className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--store-primary,#800020)]" />
    <div id={`${prefix}-legal-text`}><label htmlFor={`${prefix}-legal`} className="cursor-pointer">I accept the </label><Link to="/terms" target="_blank" rel="noopener noreferrer" className="font-bold text-primary underline">Terms &amp; Conditions</Link> and <Link to="/privacy" target="_blank" rel="noopener noreferrer" className="font-bold text-primary underline">Privacy Policy</Link>.</div>
  </div>
);

const FileDropField = ({ label, required, file, onChange, disabled }) => (
  <label className="auth-file-field block text-left">
    <span className="text-[10px] sm:text-[11px] font-bold text-gray-600 uppercase tracking-wider mb-1 block">
      {label} {required && <span className="text-rose-600">*</span>}
    </span>
    <div
      className={cn(
        "flex items-center gap-2.5 px-3.5 py-2.5 rounded border text-xs cursor-pointer transition-colors bg-white",
        file
          ? "border-emerald-400 bg-emerald-50 text-emerald-800"
          : "border-dashed border-gray-300 hover:border-primary text-gray-500"
      )}
    >
      {file ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> : <Upload className="w-4 h-4 text-gray-400 shrink-0" />}
      <span className="truncate flex-1 font-medium">{file ? file.name : 'Choose photo or PDF (max 5MB)'}</span>
      <input
        type="file"
        accept=".jpg,.jpeg,.png,.webp,.svg,.pdf"
        className="hidden"
        disabled={disabled}
        onChange={(e) => onChange(e.target.files[0] || null)}
      />
    </div>
  </label>
);

const SignupWizard = ({ onSwitchToLogin, initialRole = 'customer' }) => {
  const { sendOtp, verifySignupOtp, signup } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const otpFormRef = useRef(null);
  const errorRef = useRef(null);
  const detailsFormRef = useRef(null);
  const submittingRef = useRef(false);

  const [step, setStep] = useState(2); // directly on details form with sub-tabs
  const [role, setRole] = useState(initialRole === 'dealer' ? 'dealer' : 'customer');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [successMsg, setSuccessMsg] = useState(null);
  const [marketingEmailOptIn, setMarketingEmailOptIn] = useState(false);
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [agreedPrivacy, setAgreedPrivacy] = useState(false);

  // Customer fields
  const [custName, setCustName] = useState('');
  const [custEmail, setCustEmail] = useState('');
  const [custPhone, setCustPhone] = useState('');

  // Dealer fields
  const [dealerName, setDealerName] = useState('');
  const [dealerEmail, setDealerEmail] = useState('');
  const [dealerPhone, setDealerPhone] = useState('');
  const [whatsappInput, setWhatsappNumber] = useState('');
  const [whatsappSameAsMobile, setWhatsappSameAsMobile] = useState(false);
  const whatsappNumber = whatsappSameAsMobile ? dealerPhone : whatsappInput;
  const [companyName, setCompanyName] = useState('');
  const [organisationType, setOrganisationType] = useState('');
  const [gstin, setGstin] = useState('');
  const [gstFile, setGstFile] = useState(null);
  const [pan, setPan] = useState('');
  const [msmeNumber, setMsmeNumber] = useState('');
  const [msmeFile, setMsmeFile] = useState(null);
  const [dealerAddress, setDealerAddress] = useState('');
  const [selectedState, setSelectedState] = useState('');
  const [selectedCity, setSelectedCity] = useState('');
  const [cityPlaces, setCityPlaces] = useState({ state: '', names: [], aliases: {}, failed: false });
  const citiesLoading = !!selectedState && cityPlaces.state !== selectedState;
  const citiesUnavailable = cityPlaces.state === selectedState && cityPlaces.failed;
  useEffect(() => {
    let cancelled = false;
    if (!selectedState) return undefined;
    loadPlacesForState(selectedState).then(places => {
      if (!cancelled) setCityPlaces({ state: selectedState, ...places, failed: false });
    }).catch(() => {
      if (!cancelled) setCityPlaces({ state: selectedState, names: getCitiesForState(selectedState), aliases: {}, failed: true });
    });
    return () => { cancelled = true; };
  }, [selectedState]);
  const [pincode, setPincode] = useState('');
  const [officeLocation, setOfficeLocation] = useState({ latitude: '', longitude: '', formattedAddress: '' });

  // OTP step
  const [otp, setOtp] = useState('');
  const [otpIdentifier, setOtpIdentifier] = useState('');
  const [resendLoading, setResendLoading] = useState(false);
  const [mockOtpEnabled, setMockOtpEnabled] = useState(false);
  const [mockOtp, setMockOtp] = useState(null);
  const [resendSeconds, setResendSeconds] = useState(0);

  useEffect(() => {
    if (resendSeconds <= 0) return undefined;
    const timerId = window.setTimeout(() => setResendSeconds((seconds) => seconds - 1), 1000);
    return () => window.clearTimeout(timerId);
  }, [resendSeconds]);

  // Step changes happen on this route, so the route scroll reset never runs.
  // Bring OTP/errors above the sticky header instead of leaving users at the
  // bottom of the long dealer form, which can look like the page reset.
  useEffect(() => {
    if (loading) return;
    const invalidInput = detailsFormRef.current?.querySelector('[aria-invalid="true"]');
    const target = error ? invalidInput || errorRef.current : step === 3 ? otpFormRef.current?.closest('.auth-wrap') : null;
    if (!target) return;
    const headerHeight = document.querySelector('.storefront-header')?.getBoundingClientRect().height || 0;
    window.scrollTo({ top: Math.max(0, window.scrollY + target.getBoundingClientRect().top - headerHeight - 24), behavior: 'instant' });
    if (error) target.focus({ preventScroll: true });
    else otpFormRef.current?.querySelector('[data-otp-digit]')?.focus({ preventScroll: true });
  }, [step, error, loading, fieldErrors]);

  const isDealer = role === 'dealer';

  const clearContactError = field => {
    if (!fieldErrors[field]) return;
    setFieldErrors(current => { const next = { ...current }; delete next[field]; return next; });
    setError(null);
  };
  const contactProps = field => ({ name: field, 'aria-invalid': Boolean(fieldErrors[field]), 'aria-describedby': fieldErrors[field] ? `signup-${field}-error` : undefined });
  const contactError = field => fieldErrors[field] ? <p id={`signup-${field}-error`} className="auth-field-error">{fieldErrors[field]}</p> : null;
  const showRequestError = (err, fallback) => {
    const details = err.response?.data?.error?.details || err.response?.data?.details || [];
    const contacts = Object.fromEntries(details.filter(item => ['phone', 'email'].includes(item.path)).map(item => [item.path, item.message]));
    setFieldErrors(contacts);
    if (Object.keys(contacts).length) setStep(2);
    setError(err.response?.data?.message || err.message || fallback);
  };

  const navigateByRole = () => {
    const from = location.state?.from?.pathname;
    if (from && from !== '/login' && from !== '/register' && from !== '/signup') {
      navigate(from, { replace: true });
      return;
    }
    navigate('/', { replace: true });
  };

  const handleRoleChange = (newRole) => {
    setRole(newRole);
    setError(null);
    setFieldErrors({});
  };

  const validateStep2 = () => {
    if (!agreedTerms || !agreedPrivacy) {
      return 'Please agree to the Terms & Conditions and Privacy Policy to continue.';
    }

    if (!isDealer) {
      if (!custName.trim() || !custEmail.trim() || !custPhone.trim()) {
        return 'Please fill in your name, email, and mobile number.';
      }
      if (!PHONE_REGEX.test(custPhone.trim())) {
        return 'Please enter a valid 10-digit Indian mobile number.';
      }
      if (custName.trim().length < 2 || custName.trim().length > 100) {
        return 'Full name must be between 2 and 100 characters.';
      }
      if (!EMAIL_REGEX.test(custEmail.trim())) {
        return 'Please enter a valid email address.';
      }
      return null;
    }

    if (!dealerName.trim() || !dealerEmail.trim() || !dealerPhone.trim()) {
      return 'Please fill in your name, email, and phone number.';
    }
    if (!PHONE_REGEX.test(dealerPhone.trim())) {
      return 'Please enter a valid 10-digit Indian mobile number.';
    }
    if (dealerName.trim().length < 2 || dealerName.trim().length > 100) {
      return 'Full name must be between 2 and 100 characters.';
    }
    if (!EMAIL_REGEX.test(dealerEmail.trim())) {
      return 'Please enter a valid email address.';
    }
    if (!companyName.trim()) {
      return 'Business / Company Name is required.';
    }
    if (!organisationType) {
      return 'Please select your organisation type.';
    }
    if (!PHONE_REGEX.test(whatsappNumber.trim())) {
      return 'Please enter a valid 10-digit WhatsApp number.';
    }
    if (!gstin.trim() || !GSTIN_REGEX.test(gstin.trim().toUpperCase())) {
      return 'A valid 15-character GSTIN is required.';
    }
    if (!gstFile) {
      return 'Please upload a photo or PDF of your GST Certificate.';
    }
    if (!PAN_REGEX.test(pan.trim().toUpperCase())) {
      return 'A valid 10-character PAN number is required.';
    }
    if (msmeNumber.trim() && !MSME_REGEX.test(msmeNumber.trim().toUpperCase())) {
      return 'Enter a valid MSME/Udyam number in the format UDYAM-XX-00-0000000.';
    }
    if (!dealerAddress.trim()) {
      return 'Please enter your business address.';
    }
    if (!selectedState) {
      return 'Please select your state.';
    }
    if (!selectedCity) {
      return 'Please select your city.';
    }
    if (!pincode.trim() || !PINCODE_REGEX.test(pincode.trim())) {
      return 'Please enter a valid 6-digit pincode.';
    }
    if (!Number.isFinite(Number(officeLocation.latitude)) || !Number.isFinite(Number(officeLocation.longitude)) || officeLocation.latitude === '' || officeLocation.longitude === '') {
      return 'Please select your office location on the map.';
    }
    for (const [file, label] of [[gstFile, 'GST Certificate'], [msmeFile, 'MSME Certificate']]) {
      if (!file) continue;
      if (!ALLOWED_FILE_TYPES.includes(file.type)) {
        return `${label}: invalid file format. Please upload JPG, PNG, WebP, SVG, or PDF.`;
      }
      if (file.size > MAX_FILE_SIZE) {
        return `${label}: file is too large (max 5MB).`;
      }
    }
    return null;
  };

  const handleStep2Submit = async (e) => {
    e.preventDefault();
    if (submittingRef.current) return;
    const validationError = validateStep2();
    if (validationError) {
      setError(validationError);
      return;
    }

    const identifier = isDealer ? dealerPhone.trim() : custPhone.trim();

    submittingRef.current = true;
    setLoading(true);
    setError(null);
    try {
      const response = await sendOtp(identifier, undefined, 'signup', undefined, (isDealer ? dealerEmail : custEmail).trim().toLowerCase());
      if (response.success) {
        setOtpIdentifier(identifier);
        setOtp('');
        setMockOtpEnabled(response.data?.mockOtpEnabled === true);
        setMockOtp(response.data?.mockOtp || null);
        setResendSeconds(response.data?.resendAvailableInSeconds ?? 0);
        setStep(3);
      } else {
        setError(response.message || 'Failed to send verification code.');
      }
    } catch (err) {
      showRequestError(err, 'Failed to send verification code. Please try again.');
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    setResendLoading(true);
    setError(null);
    try {
      const response = await sendOtp(otpIdentifier, undefined, 'signup', undefined, (isDealer ? dealerEmail : custEmail).trim().toLowerCase());
      if (response.success) {
        toast.success('A new verification code has been sent!');
        setResendSeconds(response.data?.resendAvailableInSeconds ?? 60);
      } else {
        setError(response.message || 'Failed to resend code.');
      }
    } catch (err) {
      showRequestError(err, 'Failed to resend code.');
    } finally {
      setResendLoading(false);
    }
  };

  const finalizeSignup = async () => {
    const payload = isDealer
      ? {
          fullName: dealerName.trim(),
          email: dealerEmail.trim().toLowerCase(),
          phone: dealerPhone.trim(),
          password: `VNX@${dealerPhone.trim()}`,
          role: 'dealer',
          acceptPrivacyPolicy: agreedPrivacy,
          marketingEmailOptIn,
          acceptTerms: agreedTerms,
          companyName,
          organisationType,
          gstin: gstin.toUpperCase(),
          pan: pan.toUpperCase(),
          msmeNumber: msmeNumber.toUpperCase(),
          whatsappNumber,
          address: dealerAddress.trim(),
          city: selectedCity,
          state: selectedState,
          pincode,
          officeLocation,
        }
      : {
          fullName: custName.trim(),
          email: custEmail.trim().toLowerCase(),
          phone: custPhone.trim(),
          password: `VNX@${custPhone.trim()}`,
          role: 'customer',
          acceptPrivacyPolicy: agreedPrivacy,
          marketingEmailOptIn,
          acceptTerms: agreedTerms,
        };

    // This callback runs only after verifySignupOtp succeeds and signup creates
    // the account. Selecting a file or requesting an OTP never uploads documents.
    const response = await signup(payload, {
      beforeAuthenticate: async () => {
        if (!isDealer) return;
        const uploadFailures = [];
        for (const [type, file, label] of [['gst', gstFile, 'GST Certificate'], ['msme', msmeFile, 'MSME Certificate']]) {
          if (!file) continue;
          try {
            await dealerService.uploadKycDocument(type, file);
          } catch {
            uploadFailures.push(label);
          }
        }
        return { companyName: companyName.trim(), uploadFailures };
      },
    });
    if (!response.success) {
      throw new Error(response.message || 'Signup failed. Please check your details and try again.');
    }

    return response.data?.user?.role || role;
  };

  const handleVerifyOtp = async (e) => {
    if (e) e.preventDefault();
    if (!otp || otp.length < 6) {
      setError('Please enter the complete 6-digit verification code.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const verifyResponse = await verifySignupOtp(otpIdentifier, otp);
      if (!verifyResponse.success) {
        setError(verifyResponse.message || 'Invalid or expired verification code.');
        setLoading(false);
        return;
      }

      const finalRole = await finalizeSignup();
      if (finalRole === 'dealer') {
        navigate('/account/profile', { replace: true });
        return;
      }
      setSuccessMsg('Account created successfully! Redirecting...');
      setTimeout(() => navigateByRole(), 1200);
    } catch (err) {
      showRequestError(err, 'Verification failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell wide={step === 2 && isDealer} title={step === 3 ? 'Verify your mobile.' : 'Create an account.'} description={step === 3 ? 'Verify your mobile number to finish creating your account.' : 'Choose your account type, add your details and get connected.'} eyebrow="ACCOUNT REGISTRATION" steps={['Your details', 'Verify mobile']} currentStep={step === 3 ? 2 : 1}>
      <div className="auth-wizard">
        {step === 2 && <div className="auth-tabs" aria-label="Account access">
          <button type="button" aria-pressed={false} onClick={onSwitchToLogin}>Login</button>
          <button type="button" aria-pressed={true}>Register</button>
        </div>}
        {step === 2 && <div className="auth-role-grid" aria-label="Account type">
          <button type="button" aria-label="Customer" aria-pressed={role === 'customer'} onClick={() => handleRoleChange('customer')}><User size={20} /><span><strong>Customer</strong><small>Shop for your home or project</small></span></button>
          <button type="button" aria-label="Dealer / B2B" aria-pressed={role === 'dealer'} onClick={() => handleRoleChange('dealer')}><Building2 size={20} /><span><strong>Dealer / B2B</strong><small>Connect your business</small></span></button>
        </div>}
        {step === 2 && <div className="mb-5"><h2 className="text-sm font-semibold text-gray-900">{isDealer ? 'Business & KYC details' : 'Your contact details'}</h2><p className="mt-1 text-[11px] leading-relaxed text-gray-500">{isDealer ? 'Have your business details and documents ready. Fields marked * are required.' : 'A few details to set up your account. Fields marked * are required.'}</p></div>}
      {/* Error Alert */}
      {error && (
        <div ref={errorRef} role="alert" tabIndex={-1} className="signup-error-summary mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2 text-left">
          <ShieldCheck className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Success Alert */}
      {successMsg && (
        <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2 text-left">
          <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* STEP 2: CUSTOMER DETAILS FORM (Mega Jaipur Image 2 Style) */}
      {step === 2 && !isDealer && (
        <form ref={detailsFormRef} onSubmit={handleStep2Submit} className="auth-register-form space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-left">
            {/* Full Name */}
            <div className="space-y-1">
              <label className="block text-[10px] sm:text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                FULL NAME *
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  required
                  value={custName}
                  onChange={(e) => setCustName(e.target.value)}
                  placeholder="Your Full Name"
                  className={inputClass}
                  disabled={loading}
                />
              </div>
            </div>

            {/* Email Address */}
            <div className="space-y-1">
              <label className="block text-[10px] sm:text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                EMAIL ADDRESS *
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  required
                  {...contactProps('email')}
                  value={custEmail}
                  onChange={(e) => { clearContactError('email'); setCustEmail(e.target.value); }}
                  placeholder="you@example.com"
                  className={inputClass}
                  disabled={loading}
                />
              </div>
              {contactError('email')}
            </div>

            {/* Mobile Number (Mandatory) */}
            <div className="space-y-1">
              <label className="block text-[10px] sm:text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                MOBILE NUMBER *
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="tel"
                  required
                  {...contactProps('phone')}
                  value={custPhone}
                  onChange={(e) => { clearContactError('phone'); setCustPhone(e.target.value.replace(/\D/g, '').slice(0, 10)); }}
                  placeholder="10-digit Mobile number"
                  maxLength={10}
                  className={inputClass}
                  disabled={loading}
                />
              </div>
              {contactError('phone')}
            </div>

          </div>

          <label className="flex items-start gap-2 text-left text-xs text-gray-600"><input type="checkbox" checked={marketingEmailOptIn} onChange={e => setMarketingEmailOptIn(e.target.checked)} />Email me product updates and offers (optional).</label>
          <LegalAcceptances prefix="customer" agreedTerms={agreedTerms} setAgreedTerms={setAgreedTerms} agreedPrivacy={agreedPrivacy} setAgreedPrivacy={setAgreedPrivacy} />

          {/* Submit Button */}
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-primary hover:bg-primary/90 text-white font-bold rounded py-3 text-xs sm:text-sm tracking-wide transition-all flex items-center justify-center gap-2 shadow-sm active:scale-[0.99] disabled:opacity-50 mt-2 cursor-pointer"
          >
            <User className="w-4 h-4" />
            <span>{loading ? 'Sending code...' : 'Create Account'}</span>
          </button>
        </form>
      )}

      {/* STEP 2: DEALER DETAILS & KYC FORM (Mega Jaipur Image 3 Style) */}
      {step === 2 && isDealer && (
        <form ref={detailsFormRef} onSubmit={handleStep2Submit} className="auth-register-form space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-left">
            {/* Full Name */}
            <div className="space-y-1">
              <label className="block text-[10px] sm:text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                FULL NAME *
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  required
                  value={dealerName}
                  onChange={(e) => setDealerName(e.target.value)}
                  placeholder="Full Name of Proprietor / Authorized Person"
                  className={inputClass}
                  disabled={loading}
                />
              </div>
            </div>

            {/* Company / Firm Name */}
            <div className="space-y-1">
              <label className="block text-[10px] sm:text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                COMPANY / FIRM NAME *
              </label>
              <div className="relative">
                <Building2 className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Business / Trade Registered Name"
                  className={inputClass}
                  disabled={loading}
                />
              </div>
            </div>

            {/* Email Address */}
            <div className="space-y-1">
              <label className="block text-[10px] sm:text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                EMAIL ADDRESS *
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  required
                  {...contactProps('email')}
                  value={dealerEmail}
                  onChange={(e) => { clearContactError('email'); setDealerEmail(e.target.value); }}
                  placeholder="Official Email Address"
                  className={inputClass}
                  disabled={loading}
                />
              </div>
              {contactError('email')}
            </div>

            {/* Mobile Number */}
            <div className="space-y-1">
              <label className="block text-[10px] sm:text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                MOBILE NUMBER *
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="tel"
                  required
                  {...contactProps('phone')}
                  value={dealerPhone}
                  onChange={(e) => { clearContactError('phone'); setDealerPhone(e.target.value.replace(/\D/g, '').slice(0, 10)); }}
                  placeholder="10-digit Indian Mobile Number"
                  className={inputClass}
                  disabled={loading}
                />
              </div>
              {contactError('phone')}
            </div>

            <div className="space-y-1">
              <label className="block text-[10px] sm:text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                WHATSAPP NUMBER *
              </label>
              <label className="flex items-center gap-2 py-1 text-sm text-gray-700 cursor-pointer">
                <input type="checkbox" checked={whatsappSameAsMobile} disabled={loading}
                  onChange={event => { setWhatsappSameAsMobile(event.target.checked); setWhatsappNumber(dealerPhone); }}
                  className="h-4 w-4 shrink-0 accent-[var(--store-primary,#800020)]" />
                Same as mobile number
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="tel"
                  required
                  value={whatsappNumber}
                  readOnly={whatsappSameAsMobile}
                  aria-label="WhatsApp number"
                  onChange={(e) => setWhatsappNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="10-digit WhatsApp Number"
                  className={inputClass}
                  disabled={loading}
                />
              </div>
            </div>
          </div>

          {/* Business & KYC Verification Section */}
          <div className="space-y-3.5 pt-4 border-t border-gray-200 text-left">
            <div className="flex items-center gap-2 pb-1">
              <Building2 className="w-4 h-4 text-primary" />
              <h3 className="text-xs sm:text-sm font-bold text-gray-800 uppercase tracking-wide">
                Dealer Business & KYC Details
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <label className="block text-[10px] sm:text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                  ORGANISATION TYPE *
                </label>
                <select required value={organisationType} onChange={(e) => setOrganisationType(e.target.value)} className={plainInputClass} disabled={loading}>
                  <option value="">Select organisation type</option>
                  {ORGANISATION_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-[10px] sm:text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                  GSTIN NUMBER *
                </label>
                <input
                  type="text"
                  required
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value.toUpperCase())}
                  placeholder="15-character GSTIN"
                  maxLength={15}
                  className={`${plainInputClass} uppercase`}
                  disabled={loading}
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[10px] sm:text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                  PAN NUMBER *
                </label>
                <input
                  type="text"
                  required
                  value={pan}
                  onChange={(e) => setPan(e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 10))}
                  placeholder="10-character PAN"
                  maxLength={10}
                  className={`${plainInputClass} uppercase`}
                  disabled={loading}
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[10px] sm:text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                  MSME / UDYAM NUMBER (OPTIONAL)
                </label>
                <input
                  type="text"
                  value={msmeNumber}
                  onChange={(e) => setMsmeNumber(e.target.value.toUpperCase().slice(0, 23))}
                  placeholder="UDYAM-RJ-00-0000000"
                  maxLength={23}
                  className={`${plainInputClass} uppercase`}
                  disabled={loading}
                />
              </div>


            </div>

            {/* Document Uploads */}
            <div className="auth-document-grid grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <FileDropField
                label="GST Certificate (Photo or PDF)"
                required
                file={gstFile}
                onChange={setGstFile}
                disabled={loading}
              />
              <FileDropField
                label="MSME Certificate (Optional)"
                file={msmeFile}
                onChange={setMsmeFile}
                disabled={loading}
              />

            </div>

            {/* Business Address */}
            <div className="space-y-1">
              <label className="block text-[10px] sm:text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                BUSINESS ADDRESS (STREET, AREA) *
              </label>
              <textarea
                required
                value={dealerAddress}
                onChange={(e) => setDealerAddress(e.target.value)}
                placeholder="Shop / Office No, Building, Street, Area"
                rows={2}
                className={`${plainInputClass} resize-none`}
                disabled={loading}
              />
            </div>

            {/* State, City, Pincode in 3 columns */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="block text-[10px] sm:text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                  STATE *
                </label>
                <SearchableSelect
                  value={selectedState}
                  onChange={(val) => {
                    setSelectedState(val);
                    setSelectedCity('');
                  }}
                  options={INDIA_STATES}
                  label="State"
                  placeholder="Select State *"
                  searchPlaceholder="Search states..."
                  disabled={loading}
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[10px] sm:text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                  CITY *
                </label>
                <SearchableSelect
                  value={selectedCity}
                  onChange={setSelectedCity}
                  options={cityPlaces.state === selectedState ? cityPlaces.names : getCitiesForState(selectedState)}
                  optionAliases={cityPlaces.state === selectedState ? cityPlaces.aliases : {}}
                  label="City"
                  loading={citiesLoading}
                  placeholder={selectedState ? 'Select City *' : 'Select state first'}
                  searchPlaceholder="Search cities..."
                  emptyMessage="No matching city in this state."
                  disabled={loading || !selectedState}
                />
                <p className="text-[10px] leading-4 text-gray-500">{citiesUnavailable ? 'Full city list is unavailable. Showing available cities for this state.' : 'Search cities in the selected state.'} <a href="https://censusindia.gov.in/census.website/data/population-finder" target="_blank" rel="noopener noreferrer" className="underline">Census of India</a></p>
              </div>

              <div className="space-y-1">
                <label className="block text-[10px] sm:text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                  PINCODE *
                </label>
                <input
                  type="text"
                  required
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="6-digit Pincode"
                  maxLength={6}
                  className={plainInputClass}
                  disabled={loading}
                />
              </div>
            </div>

            <div className="pt-3 border-t border-gray-200">
              <Suspense fallback={<div className="h-72 animate-pulse rounded-lg bg-gray-100" aria-label="Loading office map" />}>
                <OfficeLocationPicker value={officeLocation} onChange={setOfficeLocation} disabled={loading} />
              </Suspense>
            </div>
          </div>

          <label className="flex items-start gap-2 text-left text-xs text-gray-600"><input type="checkbox" checked={marketingEmailOptIn} onChange={e => setMarketingEmailOptIn(e.target.checked)} />Email me product updates and offers (optional).</label>
          <LegalAcceptances prefix="dealer" agreedTerms={agreedTerms} setAgreedTerms={setAgreedTerms} agreedPrivacy={agreedPrivacy} setAgreedPrivacy={setAgreedPrivacy} />

          {/* Submit Dealer Registration */}
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-primary hover:bg-primary/90 text-white font-bold rounded py-3 text-xs sm:text-sm tracking-wide transition-all flex items-center justify-center gap-2 shadow-sm active:scale-[0.99] disabled:opacity-50 mt-2 cursor-pointer"
          >
            <Building2 className="w-4 h-4" />
            <span>{loading ? 'Sending verification code...' : 'Create Account & Submit KYC'}</span>
          </button>
        </form>
      )}

      {/* Verify the registered mobile number. */}
      {step === 3 && (
        <form ref={otpFormRef} onSubmit={handleVerifyOtp} className="space-y-5">
          <div className="text-center space-y-1.5">
            <div className="auth-otp-icon mx-auto">
              <Phone className="w-5 h-5" />
            </div>
            <h3 className="text-sm sm:text-base font-bold text-gray-900">
              Verify your phone number
            </h3>
            <p className="text-xs text-gray-500">
              {mockOtpEnabled ? (
                <>Mock mode is enabled. Use <span className="font-bold text-gray-800">{mockOtp || '123456'}</span></>
              ) : (
                <>Enter the 6-digit code sent to <span className="font-bold text-gray-800">{otpIdentifier}</span></>
              )}
            </p>
          </div>

          <div className="flex justify-center my-4">
            <OTPInput
              length={6}
              value={otp}
              onChange={setOtp}
              onComplete={(code) => setOtp(code)}
              label=""
              isDisabled={loading}
            />
          </div>

          {!mockOtpEnabled && <div className="text-center text-xs text-gray-500">
            Didn't get the code?{' '}
            {resendSeconds > 0 ? (
              <span className="text-gray-400">Resend in {resendSeconds}s</span>
            ) : (
              <button
                type="button"
                onClick={handleResendOtp}
                disabled={resendLoading || loading}
                className="font-bold text-primary hover:underline disabled:opacity-50 cursor-pointer"
              >
                {resendLoading ? 'Resending...' : 'Resend'}
              </button>
            )}
          </div>}

          <div className="auth-otp-actions flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setStep(2)}
              disabled={loading}
              className="px-4 py-2.5 rounded border border-gray-300 text-gray-600 hover:text-gray-900 text-xs font-bold transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Edit details
            </button>
            <button
              type="submit"
              disabled={loading || otp.length < 6}
              className="flex-1 bg-primary hover:bg-primary/90 text-white font-bold rounded py-2.5 text-xs sm:text-sm tracking-wide transition-all flex items-center justify-center gap-2 shadow-sm active:scale-[0.99] disabled:opacity-50 cursor-pointer"
            >
              <span>{loading ? 'Verifying...' : isDealer ? 'Verify & Submit KYC' : 'Verify & Create Account'}</span>
              {!loading && <FileCheck className="w-4 h-4" />}
            </button>
          </div>
        </form>
      )}

      {/* Bottom Switch Link */}
      <div className="mt-6 pt-4 border-t border-gray-100 text-center text-xs text-gray-500 font-medium">
        <span>
          Already have an account?{' '}
          <button
            type="button"
            onClick={onSwitchToLogin}
            className="font-bold text-primary hover:underline cursor-pointer"
          >
            Login
          </button>
        </span>
      </div>
      </div>
    </AuthShell>
  );
};

export default SignupWizard;
