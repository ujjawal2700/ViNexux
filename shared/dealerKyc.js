export const DEALER_KYC_REMINDER_MS = 5 * 60 * 1000;
export const dealerAccessState = profile => ({
  dealerStatus: profile?.status || 'pending', kycStatus: profile?.status || 'pending',
  kycReviewAction: profile?.kycReviewAction || null,
  kycRejectionReason: profile?.status !== 'approved' && profile?.kycReviewAction === 'revoked' ? profile.kycRevocationReason || profile.rejectionReason || '' : profile?.status === 'rejected' ? profile.rejectionReason || '' : '',
  kycReviewedAt: profile?.kycReviewedAt || null,
});
export const isDealerKycRevoked = user => user?.role === 'dealer' && user.dealerStatus !== 'approved' && user.kycReviewAction === 'revoked';
export const isDealerKycResubmitted = profile => profile?.status === 'pending' && profile.applicationState === 'submitted' && Boolean(profile.applicationSubmittedAt) && new Date(profile.applicationSubmittedAt).getTime() > new Date(profile.kycReviewedAt || 0).getTime();
