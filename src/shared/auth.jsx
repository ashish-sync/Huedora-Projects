import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, clearLocalAuthSession, loadStoredToken, refreshAccessToken, SESSION_EXPIRED_EVENT, setAccessToken } from './api.js';
import { beginInsightSession, clearInsightSession } from './pickHealthcareInsight.js';
import { exitAppFullscreen } from './fullscreen.js';
import { isBootSequenceEnabled, loginExperience } from './loginExperienceConfig.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [bootSessionActive, setBootSessionActive] = useState(false);

  const refreshMe = useCallback(async () => {
    loadStoredToken();
    try {
      // No access token (e.g. after browser restart) — restore via httpOnly refresh cookie.
      if (!loadStoredToken()) {
        try {
          await refreshAccessToken();
        } catch {
          setAccessToken(null);
          setUser(null);
          return;
        }
      }
      // api() also refreshes via cookie on 401, then retries.
      const { data } = await api('/auth/me');
      setUser(data);
    } catch {
      setAccessToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const onExpired = () => {
      setUser(null);
      setBootSessionActive(false);
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, []);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  const login = useCallback(async (email, password) => {
    const { data } = await api('/auth/login', { method: 'POST', body: { email, password } });
    setAccessToken(data.accessToken);
    const me = data.user || (await api('/auth/me')).data;
    setUser(me);
    if (loginExperience.healthcareInsights) {
      beginInsightSession();
    }
    if (isBootSequenceEnabled()) {
      setBootSessionActive(true);
    }
    return me;
  }, []);

  const completeLoginBoot = useCallback(() => {
    setBootSessionActive(false);
  }, []);

  const logout = useCallback(async () => {
    // Snapshot bearer before local clear so the server can revoke even when the
    // httpOnly refresh cookie is missing from the request (cross-site / path drift).
    const tokenSnapshot = loadStoredToken();
    // Invalidate in-flight /auth/refresh and latch this tab so a reload cannot
    // silently restore the session from a lingering refresh cookie.
    clearLocalAuthSession();
    setUser(null);
    setBootSessionActive(false);
    clearInsightSession();
    exitAppFullscreen();

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeout = controller
      ? window.setTimeout(() => controller.abort(), 8000)
      : null;
    try {
      await api('/auth/logout', {
        method: 'POST',
        body: {},
        headers: tokenSnapshot ? { Authorization: `Bearer ${tokenSnapshot}` } : undefined,
        keepalive: true,
        ...(controller ? { signal: controller.signal } : {}),
      });
    } catch {
      /* ignore network / abort — local session is already cleared + latched */
    } finally {
      if (timeout) window.clearTimeout(timeout);
      clearLocalAuthSession();
    }
  }, []);

  const can = useCallback((permission) => {
    if (!user?.permissions) return false;
    // Not a permission anyone is given: true while people report to this user.
    if (permission === 'team:manage') return Boolean(user.managesTeam);
    return user.permissions.includes('*') || user.permissions.includes(permission);
  }, [user]);

  const isSuperAdmin = useCallback(() => {
    const role = String(user?.systemRole || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ');
    return role === 'super admin';
  }, [user]);

  const isTeamLeader = useCallback(() => {
    if (isSuperAdmin()) return false;
    const designation = String(user?.designation || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ');
    return designation === 'team leader';
  }, [user, isSuperAdmin]);

  const isAdmin = useCallback(() => can('*'), [can]);
  /** Destructive delete across modules: platform System Role Super Admin only (not Admin / User). */
  const canDelete = useCallback(() => isSuperAdmin(), [isSuperAdmin]);

  const value = useMemo(
    () => ({
      user,
      loading,
      login,
      logout,
      can,
      isAdmin,
      isSuperAdmin,
      isTeamLeader,
      canDelete,
      refreshMe,
      bootSessionActive,
      completeLoginBoot,
    }),
    [user, loading, login, logout, can, isAdmin, isSuperAdmin, isTeamLeader, canDelete, refreshMe, bootSessionActive, completeLoginBoot]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
