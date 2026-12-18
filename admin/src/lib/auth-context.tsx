'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, clearStoredTokens, setStoredTokens } from './api';

export interface SiteRef {
  id: string;
  code: string;
  name: string;
  city?: string;
}

export interface SessionUser {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string;
  designation?: string;
  roleCode: string;
  roleName: string;
  permissions: string[];
  sites: SiteRef[];
}

interface AuthContextValue {
  user: SessionUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  hasPermission: (perm: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const loadSession = useCallback(async () => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('re_access_token') : null;
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const me = await apiFetch<SessionUser>('/auth/me');
      setUser(me);
    } catch {
      clearStoredTokens();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  const login = async (email: string, password: string) => {
    const res = await apiFetch<{ accessToken: string; refreshToken: string; user: SessionUser }>(
      '/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      },
      false,
    );
    setStoredTokens(res.accessToken, res.refreshToken);
    setUser(res.user);
    if (res.user.roleCode === 'SALES_EXECUTIVE') {
      router.push('/employee-panel');
    } else if (res.user.roleCode === 'CONTRACTOR') {
      router.push('/construction');
    } else {
      router.push('/dashboard');
    }
  };

  const logout = async () => {
    const refreshToken =
      typeof window !== 'undefined' ? localStorage.getItem('re_refresh_token') : undefined;
    try {
      await apiFetch('/auth/logout', {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      });
    } catch {
      // ignore logout error
    }
    clearStoredTokens();
    setUser(null);
    router.push('/login');
  };

  const hasPermission = (perm: string) => {
    if (!user) return false;
    if (user.roleCode === 'HEAD_OFFICE') return true;
    return user.permissions.includes(perm);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, hasPermission }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
