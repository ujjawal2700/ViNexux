// Store customers confirm an OTP when they sign in with their mobile number.
// STORE_LOGIN_OTP=false in the backend environment skips it during an SMS outage,
// but then anyone who knows a registered number can open that account.
export const STORE_LOGIN_OTP_REQUIRED = true;
