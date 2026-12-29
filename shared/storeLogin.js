// TEMPORARY: store customers sign in with their mobile number alone, no OTP.
// Anyone who knows a registered number can open that account, so set this back
// to true as soon as codes should be required again. STORE_LOGIN_OTP=true in the
// backend environment also restores them, without a code change.
export const STORE_LOGIN_OTP_REQUIRED = false;
