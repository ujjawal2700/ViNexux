import { adminLocation } from '../utils/adminLocation';
import pushService from '../services/pushService';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import authService from '../services/authService';
import cartService from '../services/cartService';
import guestCartService from '../services/guestCartService';
import { setAccessToken, notifySessionExpired } from '../api/axios';
import { getStoredRefreshToken, setStoredRefreshToken, clearStoredRefreshToken, getStoredUser, setStoredUser, clearStoredUser, getStoredCustomerSessionExpiry, setStoredCustomerSessionExpiry } from '../utils/tokenStorage';
import { ROLES } from '../constants';

import { AuthContext } from './authContextStore';

export const AuthProvider = ({ children }) => {
  // 1. Customer / Dealer session state (guarded by presence of refresh token)
  const [user, setUser] = useState(() => {
    const refresh = getStoredRefreshToken('customer');
    return refresh ? getStoredUser('customer') : null;
  });
  const [accessToken, setAccessTokenState] = useState(null);
  const [customerSessionExpiresAt, setCustomerSessionExpiresAt] = useState(() => getStoredCustomerSessionExpiry());

  // 2. Admin session state (guarded by presence of refresh token)
  const [adminUser, setAdminUser] = useState(() => {
    const refresh = getStoredRefreshToken('admin');
    return refresh ? getStoredUser('admin') : null;
  });
  const [adminAccessToken, setAdminAccessTokenState] = useState(null);

  const [isLoading, setIsLoading] = useState(true);
  const [sessionConflict, setSessionConflict] = useState(false);
  const [conflictTicket, setConflictTicket] = useState(null);

  // Helper to handle tokens & load user profile (portal: 'admin' | 'customer')
  const handleAuthSuccess = useCallback(async (tokens, portal) => {
    const { accessToken: newAccess, refreshToken: newRefresh, user: authUser, session } = tokens;

    let u = authUser || null;

    // If user object not provided in tokens payload, fetch via /auth/me
    if (!u && newAccess) {
      try {
        const meResponse = await authService.getMe(newAccess, portal);
        if (meResponse.success && meResponse.data) {
          u = meResponse.data.user || meResponse.data;
        }
      } catch (err) {
        console.error('Failed to fetch user profile after authentication:', err);
      }
    }

    if (u) {
      const isAdmin = u.role === ROLES.ADMIN || portal === 'admin';

      if (isAdmin) {
        if (newAccess) {
          setAccessToken(newAccess, 'admin');
          setAdminAccessTokenState(newAccess);
        }
        if (newRefresh) {
          setStoredRefreshToken(newRefresh, 'admin');
        }
        setAdminUser(u);
        setStoredUser(u, 'admin');

        if (portal !== 'admin') {
          clearStoredRefreshToken('customer');
          clearStoredUser('customer');
          setAccessToken(null, 'customer');
          setUser(null);
          setAccessTokenState(null);
          setCustomerSessionExpiresAt(null);
          setStoredCustomerSessionExpiry(null);
        }
      } else {
        // Normal Customer / Dealer
        if (newAccess) {
          setAccessToken(newAccess, 'customer');
          setAccessTokenState(newAccess);
        }
        if (newRefresh) {
          setStoredRefreshToken(newRefresh, 'customer');
        }
        setUser(u);
        setStoredUser(u, 'customer');

        if (u.role === ROLES.CUSTOMER && session?.expiresAt) {
          setCustomerSessionExpiresAt(session.expiresAt);
          setStoredCustomerSessionExpiry(session.expiresAt);
        } else {
          setCustomerSessionExpiresAt(null);
          setStoredCustomerSessionExpiry(null);
        }

        // Merge the customer-price guest cart into the authenticated cart.
        // The backend recalculates every item using the account's current
        // dealer approval status, so client-stored prices are never trusted.
        const guestItems = guestCartService.getItems();
        if (guestItems.length) {
          try {
            for (const item of guestItems) {
              const productId = item.productId?._id || item.productId;
              if (productId) await cartService.addItem(productId, item.quantity || 1, item.variantId);
            }
            guestCartService.clear();
          } catch (err) {
            console.warn('Guest cart retained because account cart sync failed:', err);
          }
        }
      }
    }
  }, []);

  // Listen for global session expiration events (e.g. forced revocation by admin)
  useEffect(() => {
    const handleSessionExpiredEvent = (e) => {
      const portal = e.detail?.portal;
      const expiryMessage = e.detail?.message || 'Your session has expired. Please login again.';
      if (portal === 'admin') {
        adminLocation.stop();
        setAdminUser(null);
        setAdminAccessTokenState(null);
        setAccessToken(null, 'admin');
        clearStoredRefreshToken('admin');
        clearStoredUser('admin');
        if (window.location.pathname.startsWith('/admin') && !window.location.pathname.includes('/login')) {
          try {
            sessionStorage.setItem('pending_session_toast', expiryMessage);
          } catch (err) {}
          window.location.href = '/admin/login';
        }
      } else {
        setUser(null);
        setAccessTokenState(null);
        setAccessToken(null, 'customer');
        clearStoredRefreshToken('customer');
        clearStoredUser('customer');
        setCustomerSessionExpiresAt(null);

        const isCustomerProtectedRoute =
          window.location.pathname.startsWith('/account') ||
          window.location.pathname.startsWith('/dealer') ||
          window.location.pathname.startsWith('/checkout');

        if (isCustomerProtectedRoute) {
          try {
            sessionStorage.setItem('pending_session_toast', expiryMessage);
          } catch (err) {}
          window.location.href = '/login';
        }
      }
    };

    window.addEventListener('session-expired', handleSessionExpiredEvent);
    return () => window.removeEventListener('session-expired', handleSessionExpiredEvent);
  }, []);

  // A customer is logged out at the exact server-issued 24-hour deadline,
  // even when the page is idle and no API request is made at that moment.
  useEffect(() => {
    if (user?.role !== ROLES.CUSTOMER || !customerSessionExpiresAt) return undefined;
    const remainingMs = new Date(customerSessionExpiresAt).getTime() - Date.now();
    if (!Number.isFinite(remainingMs) || remainingMs <= 0) {
      notifySessionExpired('customer', 'Your 24-hour login session has ended. Please log in again.');
      return undefined;
    }
    const timerId = window.setTimeout(() => {
      notifySessionExpired('customer', 'Your 24-hour login session has ended. Please log in again.');
    }, remainingMs);
    return () => window.clearTimeout(timerId);
  }, [customerSessionExpiresAt, user?.role]);

  const isRestoringRef = useRef(false);

  // Restore sessions on initial application load
  useEffect(() => {
    if (isRestoringRef.current) return;
    isRestoringRef.current = true;

    const restoreSession = async () => {
      const storedCustomerRefresh = getStoredRefreshToken('customer');
      const storedAdminRefresh = getStoredRefreshToken('admin');

      const tasks = [];

      // 1. Customer restore task
      if (storedCustomerRefresh) {
        tasks.push(
          (async () => {
            try {
              const response = await authService.refreshToken(storedCustomerRefresh);
              if (response.success && response.data?.accessToken) {
                await handleAuthSuccess(response.data, 'customer');
              } else {
                clearStoredRefreshToken('customer');
                clearStoredUser('customer');
                setAccessToken(null, 'customer');
                setUser(null);
                setAccessTokenState(null);
                setCustomerSessionExpiresAt(null);
              }
            } catch (err) {
              console.warn('Customer session restoration failed:', err);
              clearStoredRefreshToken('customer');
              clearStoredUser('customer');
              setAccessToken(null, 'customer');
              setUser(null);
              setAccessTokenState(null);
              setCustomerSessionExpiresAt(null);

              const isCustomerProtectedRoute =
                window.location.pathname.startsWith('/account') ||
                window.location.pathname.startsWith('/dealer') ||
                window.location.pathname.startsWith('/checkout');

              if (isCustomerProtectedRoute) {
                try {
                  sessionStorage.setItem('pending_session_toast', 'Your session has expired. Please login again.');
                } catch (e) {}
                window.location.href = '/';
              } else {
                notifySessionExpired('customer');
              }
            }
          })()
        );
      } else {
        clearStoredUser('customer');
        setCustomerSessionExpiresAt(null);
      }

      // 2. Admin restore task (runs in parallel!)
      if (storedAdminRefresh) {
        tasks.push(
          (async () => {
            try {
              const response = await authService.refreshToken(storedAdminRefresh, { portal: 'admin' });
              if (response.success && response.data?.accessToken) {
                await handleAuthSuccess(response.data, 'admin');
              } else {
                clearStoredRefreshToken('admin');
                clearStoredUser('admin');
                setAccessToken(null, 'admin');
                setAdminUser(null);
                setAdminAccessTokenState(null);
              }
            } catch (err) {
              console.warn('Admin session restoration failed:', err);
              clearStoredRefreshToken('admin');
              clearStoredUser('admin');
              setAccessToken(null, 'admin');
              setAdminUser(null);
              setAdminAccessTokenState(null);

              if (window.location.pathname.startsWith('/admin') && !window.location.pathname.includes('/login')) {
                try {
                  sessionStorage.setItem('pending_session_toast', 'Your session has expired. Please login again.');
                } catch (e) {}
                window.location.href = '/admin/login';
              } else {
                notifySessionExpired('admin');
              }
            }
          })()
        );
      } else {
        clearStoredUser('admin');
      }

      await Promise.allSettled(tasks);
      setIsLoading(false);
    };

    restoreSession();
  }, [handleAuthSuccess]);

  // Register Customer
  const [registrationNotice, setRegistrationNotice] = useState(null);
  const dismissRegistrationNotice = () => setRegistrationNotice(null);

  const signup = async (signupData, { beforeAuthenticate } = {}) => {
    const response = await authService.signup(signupData);
    if (response.success && response.data?.accessToken) {
      // Keep the registration form mounted until verified KYC files finish uploading.
      // Only the API token is available here; publishing the session triggers PublicRoute.
      setAccessToken(response.data.accessToken, 'customer');
      const notice = await beforeAuthenticate?.();
      if (signupData.role === 'dealer') setRegistrationNotice(notice || { companyName: signupData.companyName, uploadFailures: [] });
      await handleAuthSuccess(response.data, 'customer');
    }
    return response;
  };

  // Google Login / Registration
  const googleLogin = async (googleData) => {
    const response = await authService.googleLogin(googleData);
    if (response.success && response.data?.accessToken) {
      await handleAuthSuccess(response.data, 'customer');
    }
    return response;
  };

  // Send OTP
  const sendOtp = async (identifier, portal, purpose, password, email) => {
    const response = await authService.sendOtp(identifier, portal, purpose, password, email);
    // Team members are signed in by their password alone; no code follows.
    // Store customers can also be signed in straight away (shared/storeLogin.js).
    if (response.data?.sessionConflict) {
      setSessionConflict(true);
      setConflictTicket(response.data.conflictTicket);
    } else if (response.success && response.data?.accessToken) {
      setSessionConflict(false);
      setConflictTicket(null);
      await handleAuthSuccess(response.data, portal === 'admin' ? 'admin' : 'customer');
    }
    return response;
  };

  const verifySignupOtp = async (identifier, otpCode) => {
    return await authService.verifySignupOtp(identifier, otpCode);
  };

  const verifyResetOtp = async (identifier, otpCode, portal) => {
    return await authService.verifyResetOtp(identifier, otpCode, portal);
  };

  const resetPassword = async (resetToken, newPassword) => {
    return await authService.resetPassword(resetToken, newPassword);
  };

  // Verify OTP (portal: 'admin' | undefined/customer)
  const verifyOtp = async (identifier, otpCode, portal) => {
    const response = await authService.verifyOtp(identifier, otpCode, portal);

    // Check for session conflict returned by backend
    if (response.data?.sessionConflict || response.sessionConflict) {
      const ticket = response.data?.conflictTicket || response.conflictTicket;
      setSessionConflict(true);
      setConflictTicket(ticket);
      return { sessionConflict: true, conflictTicket: ticket };
    }

    if (response.success && response.data?.accessToken) {
      setSessionConflict(false);
      setConflictTicket(null);
      await handleAuthSuccess(response.data, portal);
    }

    return response;
  };

  // Force login on session conflict
  const forceLogin = async (ticket, portal) => {
    const activeTicket = ticket || conflictTicket;
    if (!activeTicket) {
      throw new Error('Conflict ticket is missing for force login');
    }

    const response = await authService.forceLogin(activeTicket);

    if (response.success && response.data?.accessToken) {
      setSessionConflict(false);
      setConflictTicket(null);
      await handleAuthSuccess(response.data, portal);
    }

    return response;
  };

  // Clear session conflict state
  const clearConflictState = () => {
    setSessionConflict(false);
    setConflictTicket(null);
  };

  // Logout (supports portal: 'admin' vs customer default)
  const logout = async (portal) => {
    if (portal !== 'admin') setRegistrationNotice(null);
    try {
      if (portal === 'admin' && !adminAccessToken) return;
      await pushService.unregisterToken(undefined, portal || 'customer').catch(() => {});
      await authService.logout(portal);
    } catch (err) {
      console.warn('Logout API error:', err);
    } finally {
      if (portal === 'admin') {
        adminLocation.stop();
        setAdminUser(null);
        setAdminAccessTokenState(null);
        setAccessToken(null, 'admin');
        clearStoredRefreshToken('admin');
        clearStoredUser('admin');
      } else {
        setUser(null);
        setAccessTokenState(null);
        setAccessToken(null, 'customer');
        clearStoredRefreshToken('customer');
        clearStoredUser('customer');
        setCustomerSessionExpiresAt(null);
      }
      setSessionConflict(false);
      setConflictTicket(null);
    }
  };

  const adminLogout = () => logout('admin');

  const refreshUser = useCallback(async () => {
    if (!accessToken) return null;
    const response = await authService.getMe(accessToken, 'customer');
    const fresh = response.data?.user || response.data;
    if (fresh?.role) {
      setUser(current => ({ ...current, ...fresh }));
      setStoredUser({ ...getStoredUser('customer'), ...fresh }, 'customer');
      if (fresh.role === ROLES.DEALER) {
        setCustomerSessionExpiresAt(null); setStoredCustomerSessionExpiry(null);
      }
    }
    return fresh;
  }, [accessToken]);
  useEffect(() => {
    if (!accessToken) return undefined;
    const refresh = () => { refreshUser().catch(() => {}); };
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [accessToken, refreshUser]);

  // Update Profile
  const updateUserProfile = async (profileData, portal = 'customer') => {
    const isAdminSession = portal === 'admin';
    const requestToken = isAdminSession ? adminAccessToken : accessToken;
    const requestPortal = isAdminSession ? 'admin' : 'customer';
    const response = await authService.updateProfile(profileData, requestToken, requestPortal);
    if (response.success && response.data?.user) {
      const updated = response.data.user;
      const isAdminUpdate = updated.role === ROLES.ADMIN;
      const activeToken = isAdminUpdate ? adminAccessToken : accessToken;
      let freshUser = updated;

      // Read the saved record back through the authenticated API so the UI
      // uses the database result rather than retaining submitted form state.
      if (activeToken) {
        try {
          const refreshed = await authService.getMe(activeToken, isAdminUpdate ? 'admin' : 'customer');
          freshUser = refreshed.data?.user || refreshed.data || updated;
        } catch (err) {
          console.warn('Profile saved, but refreshing the latest profile failed:', err);
        }
      }

      if (isAdminUpdate) {
        setAdminUser((prev) => ({ ...prev, ...freshUser }));
        setStoredUser(freshUser, 'admin');
      } else {
        setUser((prev) => ({ ...prev, ...freshUser }));
        setStoredUser(freshUser, 'customer');
      }
      response.data.user = freshUser;
    }
    return response;
  };

  // Store the verified address from the server without requiring another login.
  const verifyCustomerEmail = async (email, otp) => {
    const response = await authService.verifyCustomerEmailOtp(email, otp);
    if (response.success && response.data?.user) {
      const updated = { ...user, ...response.data.user };
      setUser(updated);
      setStoredUser(updated, 'customer');
    }
    return response;
  };

  // Computed authentication flags:
  // isAuthenticated is TRUE ONLY for Customers/Dealers on the storefront.
  // isAdminAuthenticated is TRUE ONLY for Administrators in the Admin panel.
  const isAuthenticated = Boolean(user && (user.role === ROLES.CUSTOMER || user.role === ROLES.DEALER || user.role === ROLES.INSTALLER));
  const isAdminAuthenticated = Boolean(adminUser && adminUser.role === ROLES.ADMIN);

  const value = {
    // Customer / Dealer
    user,
    accessToken,
    isAuthenticated,

    // Admin
    adminUser,
    adminAccessToken,
    isAdminAuthenticated,

    isLoading,
    sessionConflict,
    conflictTicket,
    signup,
    registrationNotice,
    dismissRegistrationNotice,
    verifySignupOtp,
    googleLogin,
    sendOtp,
    verifyOtp,
    verifyCustomerEmail,
    verifyResetOtp,
    resetPassword,
    forceLogin,
    logout,
    adminLogout,
    clearConflictState,
    refreshUser,
    updateUserProfile,
    updateProfile: updateUserProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
