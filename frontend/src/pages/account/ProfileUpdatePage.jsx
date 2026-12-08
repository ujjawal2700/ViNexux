import { hasRequiredDealerDocuments } from '../../../../shared/dealerDocuments.js';
import { isDealerKycResubmitted } from '../../../../shared/dealerKyc.js';
import { getProductImageMimeType } from '../../../../shared/productImageTypes.js';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import useToast from '../../hooks/useToast';
import dealerService from '../../services/dealerService';
import SearchableSelect from '../../components/ui/SearchableSelect';
import { INDIA_STATES, getCitiesForState, loadPlacesForState } from '../../data/indiaStatesCities';
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { Skeleton } from '../../components/ui/Skeleton';
import { ErrorState } from '../../components/ui/ErrorState';
import {
  User,
  Mail,
  Phone,
  ArrowLeft,
  Save,
  AlertCircle,
  FileCheck,
  Upload,
  Trash2,
  Building2,
  FileText,
  ShieldAlert,
  CheckCircle2,
  File,
} from 'lucide-react';

const KycUploadControl = ({ title, label, onUpload, disabled, loading }) => {
  const inputRef = useRef(null);
  return <>
    <input ref={inputRef} aria-label={title} type="file" accept=".jpg,.jpeg,.png,.webp,.svg,.pdf" className="sr-only" disabled={disabled}
      onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; onUpload(file); }} />
    <Button variant={label === 'Replace' ? 'outline' : 'primary'} size="sm" fullWidth disabled={disabled} isLoading={loading} aria-label={`${label} ${title}`} onClick={() => inputRef.current?.click()} leftIcon={<Upload className="w-3.5 h-3.5" />}>{label === 'Replace' ? label : `Upload ${title}`}</Button>
  </>;
};

const KYC_DOCUMENT_TYPES = [
  { type: 'gst', title: 'GST Certificate', required: true },
  { type: 'aadhaar-front', title: 'Aadhaar front photo', required: true },
  { type: 'aadhaar-back', title: 'Aadhaar back photo', required: true },
  { type: 'aadhaar', title: 'Aadhaar card (legacy)', required: false },
  { type: 'msme', title: 'MSME Certificate', required: false },
];

/** Dealer business details, state/city selection, and KYC document management. */
export const DealerKycSection = () => {
  const { refreshUser } = useAuth();
  const [isSubmittingKyc, setIsSubmittingKyc] = useState(false);
  const [submissionNotice, setSubmissionNotice] = useState('');
  const toast = useToast();

  const [profile, setProfile] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [uploadingType, setUploadingType] = useState(null);
  const operationRef = useRef(false);
  const [deletingType, setDeletingType] = useState(null);
  const [error, setError] = useState(null);

  const [formData, setFormData] = useState({
    companyName: '',
    gstin: '',
    pan: '',
    address: '',
    city: '',
    state: '',
    pincode: '',
  });
  const [formErrors, setFormErrors] = useState({});
  const [cityPlaces, setCityPlaces] = useState({ state: '', names: [], aliases: {}, failed: false });
  const selectedState = formData.state;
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

  const fetchProfile = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await dealerService.getDealerProfile();
      const prof = res.data?.profile || res.profile || res.data;
      if (prof) {
        setProfile(prof);
        setFormData({
          companyName: prof.companyName || '',
          gstin: prof.gstin || '',
          pan: prof.pan || '',
          address: prof.address || '',
          city: prof.city || '',
          state: prof.state || '',
          pincode: prof.pincode || '',
        });
      }
    } catch (err) {
      if (err.response?.status === 404) {
        setProfile(null);
      } else {
        console.error('Failed to load dealer profile:', err);
        setError('Unable to load dealer profile data.');
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    const finalVal = (name === 'gstin' || name === 'pan') ? value.toUpperCase() : value;
    setFormData((prev) => ({ ...prev, [name]: finalVal }));
    if (formErrors[name]) {
      setFormErrors((prev) => ({ ...prev, [name]: null }));
    }
  };

  const validateForm = () => {
    const errors = {};
    const gstinRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
    const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
    const pincodeRegex = /^\d{6}$/;

    if (!formData.companyName.trim()) {
      errors.companyName = 'Company name is required';
    } else if (formData.companyName.trim().length < 2) {
      errors.companyName = 'Company name must be at least 2 characters';
    }
    if (formData.gstin.trim() && !gstinRegex.test(formData.gstin.trim())) {
      errors.gstin = 'Invalid GSTIN format (15 uppercase chars, e.g. 27ABCDE1234F1Z5)';
    }
    if (formData.pan.trim() && !panRegex.test(formData.pan.trim())) {
      errors.pan = 'Invalid PAN format (10 uppercase chars, e.g. ABCDE1234F)';
    }
    if (formData.pincode.trim() && !pincodeRegex.test(formData.pincode.trim())) {
      errors.pincode = 'Pincode must be exactly 6 digits';
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmitProfile = async (e) => {
    e.preventDefault();
    if (!validateForm()) {
      toast.error('Please fix the validation errors in the form.');
      return;
    }

    try {
      setIsSaving(true);
      const payload = {
        companyName: formData.companyName.trim(),
        gstin: formData.gstin.trim() || undefined,
        pan: formData.pan.trim() || undefined,
        address: formData.address.trim() || undefined,
        city: formData.city.trim() || undefined,
        state: formData.state.trim() || undefined,
        pincode: formData.pincode.trim() || undefined,
      };

      if (profile) {
        await dealerService.updateDealerProfile(payload);
        toast.success('Dealer profile updated successfully!');
      } else {
        await dealerService.createDealerProfile(payload);
        toast.success('Dealer profile created successfully!');
      }

      await fetchProfile();
    } catch (err) {
      console.error('Save profile error:', err);
      toast.error(err.response?.data?.message || 'Failed to save dealer profile.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleFileUpload = async (type, file) => {
    if (!file || operationRef.current) return;

    if (file.size > 5 * 1024 * 1024) {
      toast.error('File size exceeds maximum limit of 5 MB.');
      return;
    }

    const allowedMimeTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/svg+xml', 'application/pdf'];
    const mime = file.type === 'application/pdf' || (!file.type && /\.pdf$/i.test(file.name)) ? 'application/pdf' : getProductImageMimeType(file.name, file.type);
    if (!allowedMimeTypes.includes(mime)) {
      toast.error('Invalid file format. Please upload JPG, PNG, WebP, SVG, or PDF.');
      return;
    }

    if (!profile) {
      toast.error('Please save your company profile details before uploading KYC documents.');
      return;
    }

    operationRef.current = true;
    try {
      setUploadingType(type);
      const res = await dealerService.uploadKycDocument(type, file);
      setProfile(res.data?.profile || res.profile || res.data);
      toast.success(`${type.toUpperCase()} document uploaded successfully!`);
    } catch (err) {
      console.error('File upload error:', err);
      toast.error(err.response?.data?.message || 'Failed to upload document.');
    } finally {
      operationRef.current = false;
      setUploadingType(null);
    }
  };

  const handleDeleteDocument = async (type) => {
    if (operationRef.current) return;
    operationRef.current = true;
    try {
      setDeletingType(type);
      const res = await dealerService.deleteKycDocument(type);
      setProfile(res.data?.profile || res.profile || res.data);
      toast.success(`${type.toUpperCase()} document deleted.`);
    } catch (err) {
      console.error('File delete error:', err);
      toast.error(err.response?.data?.message || 'Failed to delete document.');
    } finally {
      operationRef.current = false;
      setDeletingType(null);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-64 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  if (error) {
    return <ErrorState title="Profile Error" description={error} onRetry={fetchProfile} />;
  }

  const resubmitKyc = async () => {
    if (operationRef.current || isSaving || isSubmittingKyc) return;
    operationRef.current = true; setIsSubmittingKyc(true); setSubmissionNotice('');
    try {
      const response = await dealerService.resubmitKyc();
      setProfile(response.data.profile);
      setSubmissionNotice('Your KYC has been submitted for admin review. Customer prices apply until approval.');
      await refreshUser();
    } catch (error) { toast.error(error.response?.data?.message || 'Could not submit KYC. Please try again.'); }
    finally { operationRef.current = false; setIsSubmittingKyc(false); }
  };
  const awaitingReview = isDealerKycResubmitted(profile);
  const needsReview = profile?.status === 'rejected' || ['revoked', 'rejected'].includes(profile?.kycReviewAction);
  const kycDocs = profile?.kycDocuments || [];
  const getDoc = (type) => kycDocs.find((d) => d.type === type);

  return (
    <div className="space-y-8">
      <div className="border-b border-border pb-4 flex items-center justify-between">
        <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
          <FileCheck className="w-5 h-5 text-primary" />
          <span>Business & KYC Verification</span>
        </h2>
        {profile && <StatusBadge status={profile.status} />}
      </div>

      <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-xs text-amber-900 dark:text-amber-300 flex items-start gap-3 shadow-sm">
        <ShieldAlert className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold block text-amber-950 dark:text-amber-200">Automatic KYC Status Notice</span>
          <p className="text-amber-900/80 dark:text-amber-300/80 leading-relaxed">
            Updating GSTIN, PAN, or replacing KYC document files will automatically reset your verification status to{' '}
            <span className="font-bold text-amber-800 dark:text-amber-200 font-mono">pending</span> review for admin audit.
          </p>
        </div>
      </div>

      {needsReview && <section aria-label="KYC resubmission" className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
        <h3 className="font-bold">{awaitingReview ? 'KYC application under review' : 'Reapply for KYC verification'}</h3>
        <p>Reason: {profile.kycRevocationReason || profile.rejectionReason || 'Please review and correct your business details and documents.'}</p>
        <p>{awaitingReview ? 'Your application is back in the admin verification queue. Customer prices continue until the admin approves it.' : 'Save any corrections below and replace the required documents, then submit your KYC for admin review.'}</p>
        {submissionNotice && <p role="status">{submissionNotice}</p>}
        {!awaitingReview && <Button type="button" onClick={resubmitKyc} disabled={isSaving || !!uploadingType || !!deletingType || !hasRequiredDealerDocuments(profile.kycDocuments)} isLoading={isSubmittingKyc}>Submit KYC for review</Button>}
        {!awaitingReview && !hasRequiredDealerDocuments(profile.kycDocuments) && <p>GST certificate, Aadhaar front photo and Aadhaar back photo are required before submission.</p>}
      </section>}

      <fieldset disabled={awaitingReview || isSubmittingKyc} className="min-w-0 space-y-8">
      <form onSubmit={handleSubmitProfile} className="space-y-6">
        <Card className="bg-card p-6 rounded-2xl border border-border space-y-6 shadow-sm">
          <CardHeader className="p-0 pb-4 border-b border-border flex items-center justify-between">
            <CardTitle className="text-base font-bold flex items-center gap-2 text-foreground">
              <Building2 className="w-5 h-5 text-primary" />
              <span>Company & Tax Information</span>
            </CardTitle>
          </CardHeader>

          <CardContent className="p-0 space-y-4">
            <Input
              label="Company / Firm Registered Name *"
              name="companyName"
              placeholder="e.g. Apex Security Systems Pvt Ltd"
              value={formData.companyName}
              onChange={handleInputChange}
              error={formErrors.companyName}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="GSTIN Number (15 uppercase chars)"
                name="gstin"
                placeholder="27ABCDE1234F1Z5"
                value={formData.gstin}
                onChange={handleInputChange}
                error={formErrors.gstin}
              />
              <Input
                label="PAN Number (10 uppercase chars)"
                name="pan"
                placeholder="ABCDE1234F"
                value={formData.pan}
                onChange={handleInputChange}
                error={formErrors.pan}
              />
            </div>

            <Input
              label="Business Registered Address"
              name="address"
              placeholder="Shop No, Building, Commercial Area..."
              value={formData.address}
              onChange={handleInputChange}
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold text-foreground uppercase tracking-wider">State</p>
                <SearchableSelect label="State" value={formData.state} options={INDIA_STATES} placeholder="Select State" searchPlaceholder="Search states..." disabled={isSaving}
                  onChange={state => setFormData(current => current.state === state ? current : { ...current, state, city: '' })} />
              </div>
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold text-foreground uppercase tracking-wider">City</p>
                <SearchableSelect label="City" value={formData.city} options={cityPlaces.state === selectedState ? cityPlaces.names : getCitiesForState(selectedState)}
                  optionAliases={cityPlaces.state === selectedState ? cityPlaces.aliases : {}} loading={!!selectedState && cityPlaces.state !== selectedState}
                  placeholder={selectedState ? 'Select City' : 'Select state first'} searchPlaceholder="Search cities..." emptyMessage="No matching city in this state." disabled={isSaving || !selectedState}
                  onChange={city => setFormData(current => ({ ...current, city }))} />
                <p className="text-[10px] leading-4 text-muted-foreground">{cityPlaces.state === selectedState && cityPlaces.failed ? 'Full city list is unavailable. Showing available cities for this state.' : 'Search cities in the selected state.'} <a href="https://censusindia.gov.in/census.website/data/population-finder" target="_blank" rel="noopener noreferrer" className="underline">Census of India</a></p>
              </div>
              <Input
                label="Pincode (6 digits)"
                name="pincode"
                placeholder="400001"
                value={formData.pincode}
                onChange={handleInputChange}
                error={formErrors.pincode}
              />
            </div>
          </CardContent>

          <CardFooter className="p-0 pt-4 border-t border-border flex justify-end">
            <Button type="submit" variant="primary" isLoading={isSaving} leftIcon={<Save className="w-4 h-4" />}>
              {profile ? 'Update Business Profile' : 'Save & Create Profile'}
            </Button>
          </CardFooter>
        </Card>
      </form>

      <div className="space-y-6">
        <div className="border-b border-border pb-3">
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
            <FileText className="w-4 h-4 text-primary" />
            <span>Required KYC Verification Documents</span>
          </h3>
        </div>

        {(() => {
          const mandatoryTypes = KYC_DOCUMENT_TYPES.filter((d) => d.required);
          const uploadedMandatory = mandatoryTypes.filter((d) => getDoc(d.type)).length;
          const isComplete = uploadedMandatory === mandatoryTypes.length;
          return (
            <div
              className={`p-4 rounded-xl border text-xs flex items-start gap-3 shadow-sm ${
                isComplete
                  ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
                  : 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-300'
              }`}
            >
              {isComplete ? <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" /> : <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />}
              <div>
                <span className={`font-bold block ${isComplete ? 'text-emerald-950 dark:text-emerald-200' : 'text-rose-950 dark:text-rose-200'}`}>
                  {uploadedMandatory} of {mandatoryTypes.length} mandatory documents uploaded
                </span>
                <p className="leading-relaxed opacity-80">
                  {isComplete
                    ? 'GST Certificate and Aadhaar front and back photos are on file. Your registration is complete and pending admin review.'
                    : 'GST Certificate and Aadhaar front and back photos are mandatory to complete your dealer registration. MSME Certificate is optional.'}
                </p>
              </div>
            </div>
          );
        })()}

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
          {KYC_DOCUMENT_TYPES.map(({ type: docType, title: typeTitle, required }) => {
            const doc = getDoc(docType);
            const isUploading = uploadingType === docType;
            const isDeleting = deletingType === docType;

            return (
              <Card key={docType} className="bg-card p-5 rounded-2xl border border-border flex flex-col justify-between space-y-4 shadow-sm">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-bold uppercase tracking-wider text-primary">{typeTitle}</span>
                    {doc ? (
                      <Badge variant="success" icon={<CheckCircle2 className="w-3 h-3" />}>Uploaded</Badge>
                    ) : required ? (
                      <Badge variant="warning">Missing</Badge>
                    ) : (
                      <Badge variant="secondary">Optional</Badge>
                    )}
                  </div>
                  <h4 className="font-bold text-foreground text-sm mb-1">
                    {typeTitle}
                    {required && <span className="text-rose-600"> *</span>}
                  </h4>
                  <p className="text-[11px] text-muted-foreground">Accepted formats: JPG, PNG, WEBP, SVG, PDF (Max 5 MB)</p>
                </div>

                {doc ? (
                  <div className="space-y-3 pt-3 border-t border-border">
                    <div className="flex items-center gap-2 text-xs bg-background p-2.5 rounded-xl border border-border truncate">
                      <File className="w-4 h-4 text-primary shrink-0" />
                      <a href={doc.url} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline truncate font-mono">
                        View Uploaded File
                      </a>
                    </div>
                    <div className="flex gap-2">
                      <div className="flex-1"><KycUploadControl title={typeTitle} label="Replace" onUpload={file => handleFileUpload(docType, file)} disabled={!!uploadingType || !!deletingType} loading={isUploading} /></div>
                      <Button variant="danger" size="sm" iconOnly disabled={!!uploadingType || !!deletingType} isLoading={isDeleting} title="Delete Document" onClick={() => handleDeleteDocument(docType)}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="pt-3 border-t border-border">
                    <KycUploadControl title={typeTitle} label="Upload" onUpload={file => handleFileUpload(docType, file)} disabled={!!uploadingType || !!deletingType} loading={isUploading} />
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      </div>
      </fieldset>
    </div>
  );
};

export const ProfileUpdatePage = () => {
  const { user, updateProfile } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const isDealer = user?.role === 'dealer';

  const [fullName, setFullName] = useState(user?.fullName || user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || user?.identifier || '');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!fullName.trim() || !email.trim() || !phone.trim()) {
      setError('Full Name, Email Address, and Mobile Number are required.');
      return;
    }
    if (fullName.trim().length < 2 || fullName.trim().length > 100) {
      setError('Full Name must be between 2 and 100 characters.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(phone.trim())) {
      setError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const payload = {
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
      };

      const res = await updateProfile(payload);

      if (res.success) {
        toast.success('Profile updated successfully!');
        setTimeout(() => {
          navigate('/account/profile');
        }, 1000);
      } else {
        setError(res.message || 'Failed to update profile details.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Error updating profile. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-3xl md:max-w-4xl lg:max-w-5xl xl:max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 bg-background text-foreground min-h-screen">
      <div className="border-b border-border pb-6 flex items-center justify-between">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-primary">Account Management</span>
          <h1 className="text-3xl font-black text-foreground tracking-tight flex items-center gap-3">
            <User className="w-7 h-7 text-primary" />
            <span>Update Profile</span>
          </h1>
        </div>

        <Link to="/account/profile">
          <Button variant="outline" size="sm" leftIcon={<ArrowLeft className="w-4 h-4" />}>
            Back to Profile
          </Button>
        </Link>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs font-medium flex items-center gap-2.5">
          <AlertCircle className="w-4.5 h-4.5 text-rose-500 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card className="bg-card p-6 rounded-2xl border border-border space-y-5 shadow-sm">
          <CardHeader className="p-0 pb-3 border-b border-border">
            <CardTitle className="text-base font-bold text-foreground">Personal Details</CardTitle>
          </CardHeader>

          <CardContent className="p-0 space-y-4 text-xs">
            <div>
              <label className="block text-[11px] font-bold text-foreground uppercase tracking-wider mb-1.5">Full Name *</label>
              <div className="relative">
                <User className="w-4 h-4 text-muted-foreground absolute left-4 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value.slice(0, 100))}
                  placeholder="Enter Full Name"
                  className="w-full bg-muted/40 border border-border focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-2xl pl-11 pr-4 py-3 text-xs text-foreground placeholder-muted-foreground outline-none transition-all font-medium"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-bold text-foreground uppercase tracking-wider mb-1.5">
                  Email Address * (Used for Sign In)
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-muted-foreground absolute left-4 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter Email Address"
                    className="w-full bg-muted/40 border border-border focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-2xl pl-11 pr-4 py-3 text-xs text-foreground placeholder-muted-foreground outline-none transition-all font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-foreground uppercase tracking-wider mb-1.5">
                  Mobile Number * (Used for OTP Sign In)
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-muted-foreground absolute left-4 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="Enter Mobile Number"
                    inputMode="numeric"
                    maxLength={10}
                    className="w-full bg-muted/40 border border-border focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-2xl pl-11 pr-4 py-3 text-xs text-foreground placeholder-muted-foreground outline-none transition-all font-medium"
                  />
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="flex items-center justify-end gap-3 pt-2">
          <Link to="/account/profile">
            <Button variant="outline" size="md">Cancel</Button>
          </Link>
          <Button type="submit" variant="primary" size="md" isLoading={loading} leftIcon={<Save className="w-4 h-4" />}>
            Save Changes
          </Button>
        </div>
      </form>

      {/* Business & KYC - dealer only, direct port of the old DealerKycPage */}
      {isDealer && (
        <div className="pt-4 border-t border-border">
          <DealerKycSection />
        </div>
      )}
    </div>
  );
};

export default ProfileUpdatePage;
