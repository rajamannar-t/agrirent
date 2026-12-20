import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { api, setAuthToken } from '../lib/api';
import type { DistrictName, PublicUser, UserRole } from '../shared/types';

interface RegisterPayload {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  role: Exclude<UserRole, 'ADMIN'>;
  district: DistrictName;
  village: string;
}

interface AuthContextValue {
  user: PublicUser | null;
  token: string | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<PublicUser>;
  register: (payload: RegisterPayload) => Promise<PublicUser>;
  claimAdmin: (fullName: string, email: string, password: string) => Promise<PublicUser>;
  logout: () => void;
  getDashboardPath: (role?: UserRole) => string;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function dashboardPathForRole(role?: UserRole): string {
  switch (role) {
    case 'FARMER':
      return '/dashboard/farmer';
    case 'MACHINERY_OWNER':
      return '/dashboard/owner';
    case 'VEHICLE_OWNER':
      return '/dashboard/vehicle';
    case 'ADMIN':
      return '/dashboard/admin';
    default:
      return '/login';
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [token, setToken] = useState<string | null>(null);

  const applySession = useCallback((nextToken: string, nextUser: PublicUser) => {
    setAuthToken(nextToken);
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const { data } = await api.post<{ token: string; user: PublicUser }>('/auth/login', {
        email,
        password,
      });
      applySession(data.token, data.user);
      return data.user;
    },
    [applySession],
  );

  const register = useCallback(
    async (payload: RegisterPayload) => {
      const { data } = await api.post<{ token: string; user: PublicUser }>('/auth/register', payload);
      applySession(data.token, data.user);
      return data.user;
    },
    [applySession],
  );

  const claimAdmin = useCallback(
    async (fullName: string, email: string, password: string) => {
      const { data } = await api.post<{ token: string; user: PublicUser }>('/auth/admin-claim', {
        fullName,
        email,
        password,
      });
      applySession(data.token, data.user);
      return data.user;
    },
    [applySession],
  );

  const logout = useCallback(() => {
    setAuthToken(null);
    setToken(null);
    setUser(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(user && token),
      login,
      register,
      claimAdmin,
      logout,
      getDashboardPath: dashboardPathForRole,
    }),
    [user, token, login, register, claimAdmin, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
